import { getDb } from '../config/firebase.js';
import { logger } from '../config/logger.js';
import { sendNotificationEmail } from '../services/emailService.js';
import { noteReads } from '../middleware/readMeter.middleware.js';

const COLLECTION = 'notifications';

const toMillis = (ts) =>
  ts?.toMillis?.() ?? (ts ? new Date(ts).getTime() : 0) ?? 0;

const toISO = (ts) => {
  const ms = toMillis(ts);
  return ms ? new Date(ms).toISOString() : null;
};

const NOTIFICATION_TYPES = ['info', 'warning', 'success', 'error'];

/** Shape returned to the Portal — mirrors Portal/src/types/notification.ts. */
const serialize = (doc) => {
  const d = doc.data();
  return {
    id: doc.id,
    recipientUid: d.recipientUid,
    type: NOTIFICATION_TYPES.includes(d.type) ? d.type : 'info',
    title: d.title ?? '',
    message: d.message ?? '',
    read: d.read === true,
    taskId: d.taskId ?? undefined,
    stepNumber: d.stepNumber ?? undefined,
    createdAt: toISO(d.createdAt),
  };
};

// How long a READ notification survives before it's pruned on next bell-open.
const READ_NOTIFICATION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// #431: the bell shows at most this many; older ones are pruned once read.
export const NOTIFICATION_LIST_LIMIT = 50;
/** Firestore FAILED_PRECONDITION: the query's composite index is missing or still building. */
export const isMissingIndex = (e) => e?.code === 9 || e?.code === 'failed-precondition';
const PRUNE_BATCH = 200;

// GET /api/notifications — the current user's newest notifications.
// #431: this used to read EVERY notification the user had, and the bell asked for
// it every 30 s on every page. It now reads the newest 50, and only when the
// list is opened; the bell polls GET /unread-count instead.
export const listNotifications = async (req, res) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ message: 'Unauthorized' });

    // #431: `?since=<ISO time>` returns only newer ones (the bell's count moved).
    const sinceRaw = req.query?.since;
    const sinceMs = sinceRaw === undefined || sinceRaw === '' ? null : Date.parse(String(sinceRaw));
    if (sinceMs !== null && (Number.isNaN(sinceMs) || String(sinceRaw).length > 40)) {
      return res.status(400).json({ message: 'The "since" time is not valid.' });
    }

    const db = getDb();
    // Composite index (recipientUid, createdAt desc): firestore.indexes.json.
    let docs;
    try {
      let q = db.collection(COLLECTION).where('recipientUid', '==', uid);
      if (sinceMs !== null) q = q.where('createdAt', '>=', new Date(sinceMs)); // inclusive; the Portal drops repeats by id
      docs = (await q
        .orderBy('createdAt', 'desc')
        .limit(NOTIFICATION_LIST_LIMIT)
        .get()).docs;
    } catch (e) {
      // A release deploys the API before the indexes finish building: until then,
      // read the old way rather than break the bell.
      if (!isMissingIndex(e)) throw e;
      logger.warn('[notifications] index not ready; reading unbounded');
      docs = (await db.collection(COLLECTION).where('recipientUid', '==', uid).get()).docs
        .filter((d) => sinceMs === null || toMillis(d.data().createdAt) >= sinceMs);
    }
    noteReads(req, Math.max(1, docs.length));
    const items = docs
      .map(serialize)
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      .slice(0, NOTIFICATION_LIST_LIMIT);

    res.status(200).json(items);
    if (sinceMs !== null) return; // prune runs on full reads only

    // Opportunistic cleanup (no cron): AFTER responding, fire-and-forget delete
    // this user's READ notifications older than the TTL. Read = the user already
    // saw/dismissed it; the age floor keeps anything recent. Cleanup happens
    // exactly when the user looks, driven by their own activity. #431: its own
    // bounded query, so the list above no longer has to read everything.
    (async () => {
      try {
        const cutoff = new Date(Date.now() - READ_NOTIFICATION_TTL_MS);
        // Composite index (recipientUid, read, createdAt): firestore.indexes.json.
        const stale = await db.collection(COLLECTION)
          .where('recipientUid', '==', uid)
          .where('read', '==', true)
          .where('createdAt', '<', cutoff)
          .limit(PRUNE_BATCH)
          .get();
        if (stale.empty) return;
        const batch = db.batch();
        stale.docs.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();
        logger.info({ uid, pruned: stale.size }, '[notifications] pruned stale read notifications');
      } catch (e) {
        logger.warn({ err: e?.message }, '[notifications] prune-on-open failed (non-fatal)');
      }
    })();
  } catch (error) {
    logger.error({ err: error }, 'Error listing notifications:');
    res.status(500).json({ message: 'Internal server error' });
  }
};

// GET /api/notifications/unread-count — { count } of the user's unread notifications.
// #431: a count() aggregate costs 1 read per 1,000 entries, so the bell can poll it.
export const unreadCount = async (req, res) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ message: 'Unauthorized' });
    const unread = getDb().collection(COLLECTION)
      .where('recipientUid', '==', uid)
      .where('read', '==', false);
    let count;
    try {
      count = (await unread.count().get()).data().count;
    } catch (e) {
      if (!isMissingIndex(e)) throw e; // see listNotifications
      count = (await unread.get()).size;
    }
    noteReads(req, 1);
    res.status(200).json({ count });
  } catch (error) {
    logger.error({ err: error }, 'Error counting unread notifications:');
    res.status(500).json({ message: 'Internal server error' });
  }
};

// PATCH /api/notifications/:id/read — mark one as read (owner only).
export const markRead = async (req, res) => {
  try {
    const uid = req.user?.uid;
    const { id } = req.params;
    const db = getDb();
    const ref = db.collection(COLLECTION).doc(id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ message: 'Notification not found' });
    if (snap.data().recipientUid !== uid) return res.status(403).json({ message: 'Forbidden' });

    await ref.set({ read: true, readAt: new Date() }, { merge: true });
    res.status(200).json({ id, read: true });
  } catch (error) {
    logger.error({ err: error }, 'Error marking notification read:');
    res.status(500).json({ message: 'Internal server error' });
  }
};

// PATCH /api/notifications/read-all — mark all of the user's unread as read.
export const markAllRead = async (req, res) => {
  try {
    const uid = req.user?.uid;
    const db = getDb();
    // #431: read only the unread ones (createNotification always writes read: false).
    const snap = await db.collection(COLLECTION)
      .where('recipientUid', '==', uid)
      .where('read', '==', false)
      .get();
    const unread = snap.docs;

    if (unread.length > 0) {
      const batch = db.batch();
      const now = new Date();
      unread.forEach((doc) => batch.set(doc.ref, { read: true, readAt: now }, { merge: true }));
      await batch.commit();
    }
    res.status(200).json({ updated: unread.length });
  } catch (error) {
    logger.error({ err: error }, 'Error marking all notifications read:');
    res.status(500).json({ message: 'Internal server error' });
  }
};

/**
 * Reusable helper for other backend code (task transitions, document review,
 * payment events) to emit an in-app notification. Fire-and-forget friendly.
 */
// #310: `emailAppendix` ({ heading, body }) adds a section to the EMAIL only —
// the "Explore more services" block on the client's completion email. The
// in-app notification never carries it.
export const createNotification = async ({ recipientUid, type = 'info', title, message, taskId, stepNumber, email = true, emailAppendix }) => {
  if (!recipientUid || !title) {
    throw new Error('createNotification requires recipientUid and title');
  }
  const db = getDb();
  const ref = await db.collection(COLLECTION).add({
    recipientUid,
    type: NOTIFICATION_TYPES.includes(type) ? type : 'info',
    title,
    message: message ?? '',
    taskId: taskId ?? null,
    // Optional step linkage so step/matter completion can resolve related alerts.
    stepNumber: typeof stepNumber === 'number' ? stepNumber : null,
    read: false,
    createdAt: new Date(),
  });

  // #129: some notifications should NOT be emailed (e.g. a document APPROVAL is
  // in-app only — the client doesn't need an inbox message for good news; email is
  // reserved for actions that need them, like "re-submit required"). Default true
  // so all existing callers keep mirroring to email.
  if (email === false) return ref.id;

  // E07-S02: mirror every in-app notification to EMAIL (Gmail SMTP). Fire-and-
  // forget — resolve the recipient's email and send without blocking or throwing.
  // No-op when email transport isn't configured (see emailService).
  (async () => {
    try {
      const u = await db.collection('users').doc(recipientUid).get();
      const to = u.exists ? (u.data().email || u.data().emailIds?.[0]) : null;
      // #98: resolve the matter's serviceName so the email gets a stable,
      // matter-scoped subject (Gmail threads all of a matter's emails together).
      // #104: also resolve the client's ORGANISATION so the subject can name the
      // specific org (a client may have several orgs each with active services).
      let serviceName;
      let organisation;
      let cc;
      if (to && taskId) {
        try {
          const t = await db.collection('tasks').doc(taskId).get();
          if (t.exists) {
            const td = t.data();
            serviceName = td.serviceName || td.workflowType || undefined;
            // #104: use the MATTER's organisation (entered at creation). Fall back
            // to the client profile only for older matters created before the field.
            organisation = td.organisation || undefined;
            if (!organisation && td.clientUid) {
              const c = await db.collection('users').doc(td.clientUid).get();
              if (c.exists) organisation = c.data().organisation || undefined;
            }
            // #149: the matter's additional recipients ride along as CC — but
            // ONLY on the client's own copy. Staff notifications are internal and
            // must not be broadcast to the client's extra addresses.
            if (td.clientUid && recipientUid === td.clientUid) {
              cc = Array.isArray(td.ccEmails) && td.ccEmails.length ? td.ccEmails : undefined;
            }
          }
        } catch { /* best-effort — fall back to the event title subject */ }
      }
      if (to) await sendNotificationEmail({ to, cc, title, message: message ?? '', taskId, serviceName, organisation, appendix: emailAppendix || undefined });
    } catch (err) {
      logger.warn({ err: err?.message }, '[email] notification email dispatch failed (non-fatal)');
    }
  })();

  return ref.id;
};

/**
 * Resolve (mark read) ACTIVE notifications tied to a matter — used when a matter
 * completes or a notified step is done, so stale "action needed" alerts clear from
 * everyone's unread list. Non-destructive (history is kept). Matching options:
 *   - `stepNumber`   — resolve only notifications for THAT exact step;
 *   - `stepNumberIn` (#140) — resolve notifications for every step in this list.
 *     Step identity numbers are NOT flow-ordered (authored order is), so callers
 *     pass the exact set of vacated steps instead of a numeric range;
 *   - `stepNumberLte` (#100, legacy) — resolve notifications for EVERY step ≤ this
 *     number (kept for callers without a definition to order by);
 *   - neither        — resolve ALL of the matter's active notifications.
 * Fire-and-forget; never throws to the caller.
 */
export const resolveNotificationsForTask = async (taskId, { stepNumber, stepNumberLte, stepNumberIn } = {}) => {
  if (!taskId) return 0;
  try {
    const db = getDb();
    const snap = await db.collection(COLLECTION).where('taskId', '==', taskId).get();
    const inSet = Array.isArray(stepNumberIn) ? new Set(stepNumberIn) : null;
    const match = snap.docs.filter((doc) => {
      const d = doc.data();
      if (d.read === true) return false;
      if (inSet) return typeof d.stepNumber === 'number' && inSet.has(d.stepNumber);
      if (typeof stepNumberLte === 'number') {
        return typeof d.stepNumber === 'number' && d.stepNumber <= stepNumberLte;
      }
      if (typeof stepNumber === 'number') return d.stepNumber === stepNumber;
      return true;
    });
    if (match.length === 0) return 0;
    // A stale step-alert (its step is done / vacated) has no value once resolved,
    // so DELETE it rather than just marking it read — keeps the bell and the
    // notifications collection from accumulating dead "action needed / step ready"
    // entries. (User-facing history that matters — completion/approval — is created
    // as its own notification and is NOT resolved here.)
    const batch = db.batch();
    match.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    return match.length;
  } catch (err) {
    logger.warn({ err: err?.message }, 'resolveNotificationsForTask failed');
    return 0;
  }
};
