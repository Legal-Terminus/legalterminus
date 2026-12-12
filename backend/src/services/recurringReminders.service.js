/**
 * LT #403 (and #398–#402) — remind a client whose data for a recurring matter
 * has not come. Every recurring service, GST included, the same way:
 *
 *   WHEN   once a day, from the service's reminder day (e.g. the 5th) of the
 *          month the matter was opened. A quarterly matter opens on the 1st
 *          after its quarter (Q1 on 1 July), so its reminder goes on 5 July.
 *          OR (LT #403, 12 Dec) a number of days after the matter opened
 *          (opened 1 July + 5 days → 6 July), for any period, up to
 *          CATCH_UP_DAYS late.
 *   WHICH  the service's matters for the period being filed this month that are
 *          still on their first task and have no document from the client.
 *   ONCE   per matter: `recurringReminders/{taskId}` is created before the
 *          email (create() fails if it exists), so two instances or two runs
 *          never send it twice.
 *   WHAT   the service's reminder email (Settings → Email templates), threaded
 *          with the matter, and "Reminder sent" in the matter's history.
 *
 * "Due on read" like the period sweep: API traffic runs it in the background
 * at most once an hour per instance after 09:00 India time, under a lock;
 * /api/internal/run-recurring-reminders runs it on demand.
 */
import { getDb } from '../config/firebase.js';
import { logger } from '../config/logger.js';
import { renderTemplate } from './emailTemplates.service.js';
import { sendTemplatedEmail } from './emailService.js';
import { getCompiledById } from './workflowDefinitions.service.js';
import { recurringFamilies } from './recurringFamilies.service.js';
import { periodObjectOf, withAuthoredOrder } from './gstReturnSheet.service.js';
import { duePeriod, indiaDate } from '../../../shared/workflows/gstReturns.js';
import { sweepWindowOpen } from './gstReturns.service.js';

export const REMINDERS = 'recurringReminders';
const LOCK_MS = 10 * 60 * 1000;
const RECENCY_MS = 6 * 60 * 60 * 1000;
// LT #403 (12 Dec): how late a days-after reminder may still go (a missed sweep).
export const CATCH_UP_DAYS = 7;
// Open matters: not started yet ('pending' — every auto-approved one), in progress, or awaiting approval.
const OPEN = ['pending', 'active', 'pending_admin_approval'];

/** The matter's first task: the first of its tasks in the service's order that is not a payment gate. */
export function firstTaskNumber(steps, definitionSteps) {
  const ordered = withAuthoredOrder(steps ?? [], definitionSteps);
  const byFlow = [...ordered].sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || (a.stepNumber ?? 0) - (b.stepNumber ?? 0));
  const typeOf = new Map((definitionSteps ?? []).map((s) => [s.stepNumber, s.type]));
  return byFlow.find((s) => typeOf.get(s.stepNumber) !== 'payment_gate')?.stepNumber ?? null;
}

/** 'YYYY-MM-DD' + n days. Pure. */
export function addDays(ymd, n) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The India date a matter opened (ISO string or Firestore Timestamp), else null. */
function openedOn(task) {
  const c = task?.createdAt;
  const d = typeof c?.toDate === 'function' ? c.toDate() : c ? new Date(c) : null;
  return d && !Number.isNaN(d.getTime()) ? indiaDate(d) : null;
}

/** LT #403 (12 Dec): the day a matter's reminder is due under "N days after it opens", else null. Pure. */
export function reminderDueDate(task, afterDays) {
  const opened = openedOn(task);
  return opened && afterDays ? addDays(opened, afterDays) : null;
}

/**
 * Pure: does this matter get its reminder today?
 *   task        the matter; family its recurring service; frequency its frequency
 *   today       'YYYY-MM-DD' (India); firstTask the matter's first task number
 *   clientSent  whether the client has uploaded any document to it
 */
export function needsReminder({ task, family, frequency, today, firstTask, clientSent }) {
  if (!family?.reminderDay && !family?.reminderAfterDays) return false;
  if (!OPEN.includes(task?.status) || task.deletedAt) return false;
  if (family.reminderAfterDays) {
    // LT #403 (12 Dec): N days after the matter opened, whatever period it is
    // for (a back period opened today is reminded N days from today). A matter
    // more than CATCH_UP_DAYS past its date is left alone, so switching this on
    // never emails every old matter at once.
    const due = reminderDueDate(task, family.reminderAfterDays);
    if (!due || today < due || today > addDays(due, CATCH_UP_DAYS)) return false;
  } else {
    if (Number(String(today).slice(8, 10)) < family.reminderDay) return false;
    const due = duePeriod(frequency, today);
    const period = periodObjectOf(task, frequency);
    if (!due || !period || period.key !== due.key) return false; // only the period being filed this month
  }
  if (firstTask == null || task.currentStepNumber !== firstTask) return false;
  return !clientSent;
}

async function clientHasSent(db, taskId, clientUid) {
  const snap = await db.collection('tasks').doc(taskId).collection('documents').get();
  return snap.docs.some((d) => {
    const x = d.data();
    return x.uploaderRole === 'client' || (clientUid && x.uploadedBy === clientUid);
  });
}

/** Send one matter's reminder (claimed once). Returns { sent } or { skipped }. */
async function remind(db, task, family, client, period, now) {
  const claim = db.collection(REMINDERS).doc(task.id);
  try {
    await claim.create({ taskId: task.id, clientUid: task.clientUid, family: family.id, periodKey: period.key, at: now.toISOString() });
  } catch (err) {
    if (err?.code === 6 || /already exists/i.test(err?.message ?? '')) return { skipped: 'already_reminded' };
    throw err;
  }
  const to = client.email || (Array.isArray(client.emailIds) ? client.emailIds[0] : null);
  const forName = { ...client, organisation: task.organisation || client.organisation || '' };
  const key = family.reminderTemplateKey(period.frequency);
  const rendered = to && key ? await renderTemplate(key, await family.emailVars(forName, period)) : null;
  if (!rendered) {
    await claim.delete().catch(() => {});
    return { skipped: to ? 'no_template' : 'no_email' };
  }
  const cc = [...new Set([...(Array.isArray(client.emailIds) ? client.emailIds : []), ...(task.ccEmails ?? [])])].filter((e) => e && e !== to);
  const sent = await sendTemplatedEmail({
    to, cc, subject: rendered.subject, body: rendered.body,
    taskId: task.id, serviceName: task.serviceName, organisation: forName.organisation || undefined, keepSubject: true,
  });
  const at = new Date().toISOString();
  await db.collection('tasks').doc(task.id).collection('events').add({
    type: 'REMINDER_SENT', fromStep: task.currentStepNumber ?? null, toStep: task.currentStepNumber ?? null,
    comment: sent
      ? `Automatic reminder sent to the client: the data for ${period.title} has not come yet.`
      : `Automatic reminder for ${period.title} could not be emailed to the client — contact them.`,
    template: key, automatic: true, byUid: null, byRole: 'system', at,
  });
  await db.collection('tasks').doc(task.id).update({ periodReminderSentAt: at });
  await claim.update({ emailSent: sent });
  return { sent };
}

/** Remind every recurring matter whose data has not come (see top). `force` skips the recency check, never the lock. */
export async function runRecurringReminderSweep({ force = false, now = new Date(), onlyClientUid = null } = {}) {
  const db = getDb();
  const lockRef = db.collection('system').doc('recurringReminderSweep');
  const nowMs = now.getTime();
  const claimed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(lockRef);
    const d = snap.exists ? snap.data() : {};
    if (d.lockedAtMs && nowMs - d.lockedAtMs < LOCK_MS) return 'locked';
    if (!force && d.lastRunAtMs && nowMs - d.lastRunAtMs < RECENCY_MS) return 'recent';
    tx.set(lockRef, { lockedAtMs: nowMs }, { merge: true });
    return 'ok';
  });
  if (claimed !== 'ok') return { reminded: [], skipped: claimed };

  const reminded = [];
  try {
    const today = indiaDate(now);
    for (const family of await recurringFamilies()) {
      if (family.active === false || (!family.reminderDay && !family.reminderAfterDays)) continue;
      if (family.reminderDay && Number(today.slice(8, 10)) < family.reminderDay) continue;
      for (let i = 0; i < family.serviceKeys.length; i += 30) {
        const snap = await db.collection('tasks').where('serviceKey', 'in', family.serviceKeys.slice(i, i + 30)).get();
        for (const doc of snap.docs) {
          const task = { id: doc.id, ...doc.data() };
          if (!OPEN.includes(task.status) || task.periodReminderSentAt || !family.isMatter(task)) continue;
          if (onlyClientUid && task.clientUid !== onlyClientUid) continue;
          try {
            const clientSnap = await db.collection('users').doc(task.clientUid).get();
            if (!clientSnap.exists) continue;
            const client = clientSnap.data();
            const frequency = family.frequencyOf(task, client);
            const steps = (await doc.ref.collection('steps').get()).docs.map((d) => d.data());
            const compiled = await getCompiledById(task.workflowDefinitionId).catch(() => null);
            const firstTask = firstTaskNumber(steps, compiled?.definition?.steps);
            const clientSent = await clientHasSent(db, task.id, task.clientUid);
            if (!needsReminder({ task, family, frequency, today, firstTask, clientSent })) continue;
            const r = await remind(db, task, family, client, periodObjectOf(task, frequency), now);
            if (r.sent !== undefined) reminded.push({ taskId: task.id, clientUid: task.clientUid, family: family.id, emailSent: r.sent });
          } catch (err) {
            logger.error({ err, taskId: task.id, family: family.id }, 'LT #403 reminder failed for a matter');
          }
        }
      }
    }
    if (reminded.length) logger.info({ count: reminded.length }, 'LT #403 recurring reminders sent');
  } finally {
    await lockRef.set({ lockedAtMs: null, lastRunAtMs: Date.now(), lastRemindedCount: reminded.length }, { merge: true });
  }
  return { reminded };
}

let _lastCheckMs = 0;
/** Express middleware: run the reminders in the background, at most hourly per instance, from 09:00 India time. */
export function recurringReminderTrigger(req, res, next) {
  const t = Date.now();
  if (t - _lastCheckMs > 60 * 60 * 1000 && sweepWindowOpen(new Date(t))) {
    _lastCheckMs = t;
    setImmediate(() => {
      runRecurringReminderSweep().catch((err) => logger.warn({ err: err?.message }, 'LT #403 background reminder sweep failed'));
    });
  }
  next();
}
