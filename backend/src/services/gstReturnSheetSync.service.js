/**
 * #279 — keeps the GST Return Filing sheet in step with the GST return matters.
 * The rules (what a matter's row holds, last change wins) are pure, in
 * gstReturnSheet.service.js; this file only reads and writes.
 *
 * WHEN. "Due on read": opening the sheet (its first page) runs the sync before
 * the rows are read, at most every 15 seconds, under a lock — the pattern of
 * the KYC reminders and the GST sweep. No trigger is added to the matter code:
 * every change to a matter (a task completed, approval, stop, reassignment)
 * already moves the matter's `updatedAt`, and that is what is read.
 *
 * BOUNDED. A watermark `(updatedAt, id)` in `system/worksheetSync_<book>` means
 * each run reads only matters of the linked services changed since the last
 * run, in pages of 200, at most 3 pages per run (the next opening continues).
 * Per matter: its steps, plus one batched read of the clients and assignees and
 * of the rows already linked to those matters. Never a scan of `tasks` or of
 * the sheet. Changing the linked services restarts the watermark.
 *
 * ROWS. A matter's row is found by `sourceMatterId` — but only a linked row
 * that is for the matter's own client and return period counts (#294,
 * `pickMatterRow`): a row linked by mistake to another client's or period's
 * matter, or a second row linked to the same matter, has its link RELEASED
 * (its cells are left as they are) instead of being written over. Failing a
 * linked row, a row typed or uploaded by staff for the same GSTIN and period —
 * and client name — (not linked to another matter) is ADOPTED instead of adding
 * a duplicate; failing that, a row is created in Monthly or Quarterly. Cells
 * are written one by one (`values.<field>`), so a person editing another cell
 * of the same row at the same moment is not overwritten. Matter → sheet only:
 * nothing here writes to a matter.
 */
import { FieldPath, FieldValue } from 'firebase-admin/firestore';
import { getDb } from '../config/firebase.js';
import { logger } from '../config/logger.js';
import { BOOKS, SHEETS } from '../config/worksheetDefinitions.js';
import { resolveSheet, sheetRecordKey } from './worksheetEngine.service.js';
import { deriveRow, mergeDerived, withAuthoredOrder, pickMatterRow, rowFitsMatter,
  carryForwardFor, laterRows, periodRank, CARRY_SECRET } from './gstReturnSheet.service.js';
import { openSecret, sealSecret } from './worksheetSecrets.service.js';
import { getCompiledById } from './workflowDefinitions.service.js';
import { manualFilingDatesFrom } from './gstMatterTags.service.js';

const RECORDS = 'worksheetRecords';
const PAGE = 200;
const MAX_PAGES = 3;
const LOCK_MS = 2 * 60 * 1000;
const RECENCY_MS = 15 * 1000;
const ACTOR = 'system:gst-return-sheet';
// 3 (#294, 2026-11-19): filing dates are the saved ones, and wrong matter links are released.
// 4 (#219, 2026-11-19): a matter created with "Repeats: Quarterly" is quarterly — its
// row moves from Monthly to Quarterly and its Return Period becomes the quarter.
const RULES_VERSION = 4;

const chunks = (list, n) => {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
};
const nameOf = (u) => u?.name || u?.fullName || u?.email || null;

/**
 * Bring the book's rows up to date with its matters. Never throws for a single
 * bad matter; returns { scanned, created, updated } or { skipped }.
 */
export async function syncSheetFromMatters({ bookKey, config = {}, force = false, now = Date.now() }) {
  const book = BOOKS[bookKey];
  if (!book?.sync) return { skipped: 'not_synced' };
  const db = getDb();
  const sheets = Object.values(SHEETS).filter((s) => s.book === bookKey).map((s) => ({ def: s, resolved: resolveSheet(s.key, config) }));
  const sheetFor = (frequency) => (sheets.find((s) => s.def.frequency === frequency) ?? sheets[0]).resolved;
  const linked = [...new Set(sheets.flatMap((s) => s.resolved.linkedServices))].sort().slice(0, 30);
  // RULES_VERSION is part of the key: when the derivation rules change (#279 fix of
  // 2026-11-14: GSTR-1 / GSTR-3B dates), the watermark restarts once and every GST
  // matter's row is re-derived, so rows synced under the old rules correct themselves.
  const servicesKey = `${linked.join(',')}#r${RULES_VERSION}`;

  // #294: read before the run is claimed — if it cannot be read, nothing runs
  // (and the watermark is untouched) rather than blanking older filing dates.
  const manualFrom = await manualFilingDatesFrom();
  const stateRef = db.collection('system').doc(`worksheetSync_${bookKey}`);
  const claim = await db.runTransaction(async (tx) => {
    const snap = await tx.get(stateRef);
    const d = snap.exists ? snap.data() : {};
    if (d.lockedAtMs && now - d.lockedAtMs < LOCK_MS) return { skip: 'locked' };
    if (!force && d.lastRunAtMs && now - d.lastRunAtMs < RECENCY_MS && d.servicesKey === servicesKey) return { skip: 'recent' };
    tx.set(stateRef, { lockedAtMs: now }, { merge: true });
    return { cursor: d.servicesKey === servicesKey ? d.cursor ?? null : null };
  });
  if (claim.skip) return { skipped: claim.skip };

  const totals = { scanned: 0, created: 0, updated: 0 };
  let cursor = claim.cursor;
  try {
    if (!linked.length) return totals;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      let q = db.collection('tasks').where('serviceKey', 'in', linked)
        .orderBy('updatedAt').orderBy(FieldPath.documentId()).limit(PAGE);
      if (cursor?.updatedAt && cursor?.id) q = q.startAfter(cursor.updatedAt, cursor.id);
      let snap;
      try {
        snap = await q.get();
      } catch (err) {
        // The (serviceKey, updatedAt) index is deployed with the release. Until
        // it is, re-derive the newest matters through the index the matter
        // picker already uses, so the sheet works, bounded, and say why.
        if (err?.code !== 9 && !/index/i.test(err?.message ?? '')) throw err;
        logger.warn({ book: bookKey }, '#279 tasks (serviceKey, updatedAt) index missing — syncing the newest matters only');
        const recent = await db.collection('tasks').where('serviceKey', 'in', linked).orderBy('createdAt', 'desc').limit(PAGE).get();
        const r = await syncPage(db, bookKey, book, sheetFor, recent.docs, manualFrom);
        totals.scanned += recent.size; totals.created += r.created; totals.updated += r.updated;
        break;
      }
      if (snap.empty) break;
      const r = await syncPage(db, bookKey, book, sheetFor, snap.docs, manualFrom);
      totals.scanned += snap.size;
      totals.created += r.created;
      totals.updated += r.updated;
      const last = snap.docs[snap.docs.length - 1];
      cursor = { updatedAt: last.data().updatedAt, id: last.id };
      await stateRef.set({ cursor, servicesKey }, { merge: true });
      if (snap.size < PAGE) break;
    }
    if (totals.created || totals.updated) logger.info({ book: bookKey, ...totals }, '#279 sheet synced from matters');
    return totals;
  } finally {
    await stateRef.set({ lockedAtMs: null, lastRunAtMs: Date.now(), servicesKey }, { merge: true });
  }
}

/**
 * #219 (found 28 Nov): opening the sheet sends two list requests at once (the
 * Monthly/Quarterly choice, then the period). The first runs the sync; the
 * second found it locked, skipped it, and returned the rows as they were before
 * it — without the new matter's row — and the page kept that answer. A request
 * that finds a run in progress now waits for it (polling the lock, at most
 * `timeoutMs`) before reading, so it sees what the run wrote. Returns true when
 * no run is in progress any more.
 */
export async function waitForSheetSync(bookKey, { timeoutMs = 20_000, everyMs = 300 } = {}) {
  const ref = getDb().collection('system').doc(`worksheetSync_${bookKey}`);
  const until = Date.now() + timeoutMs;
  for (;;) {
    const d = (await ref.get()).data() ?? {};
    // A lock older than LOCK_MS is a run that died: nothing to wait for.
    if (!d.lockedAtMs || Date.now() - d.lockedAtMs >= LOCK_MS) return true;
    if (Date.now() >= until) return false;
    await new Promise((r) => setTimeout(r, everyMs));
  }
}

async function readUsers(db, uids) {
  const out = new Map();
  for (const part of chunks([...new Set(uids.filter(Boolean))], 100)) {
    const snaps = await db.getAll(...part.map((uid) => db.collection('users').doc(uid)));
    for (const s of snaps) if (s.exists) out.set(s.id, s.data());
  }
  return out;
}

async function readSteps(db, taskIds) {
  const out = new Map();
  for (const part of chunks(taskIds, 25)) {
    const snaps = await Promise.all(part.map((id) => db.collection('tasks').doc(id).collection('steps').get()));
    part.forEach((id, i) => out.set(id, snaps[i].docs.map((d) => d.data())));
  }
  return out;
}

/** Records of the book whose `field` is one of `values`, as Map(value → [doc]). */
async function recordsWhereIn(db, bookKey, field, values) {
  const out = new Map();
  for (const part of chunks([...new Set(values.filter(Boolean))], 30)) {
    const snap = await db.collection(RECORDS).where('book', '==', bookKey).where(field, 'in', part).get();
    for (const d of snap.docs) {
      const k = d.data()[field];
      out.set(k, [...(out.get(k) ?? []), d]);
    }
  }
  return out;
}

async function syncPage(db, bookKey, book, sheetFor, docs, manualFrom) {
  const tasks = docs.map((d) => ({ id: d.id, ...d.data() }));
  const clients = await readUsers(db, tasks.map((t) => t.clientUid));
  const steps = await readSteps(db, tasks.map((t) => t.id));
  const assignees = tasks.map((t) => (steps.get(t.id) ?? []).find((s) => s.stepNumber === t.currentStepNumber)?.assignedTo);
  const people = await readUsers(db, assignees.filter((uid) => uid && !clients.has(uid)));
  const names = new Map([...clients, ...people].map(([uid, u]) => [uid, nameOf(u)]));

  const linkedRows = await recordsWhereIn(db, bookKey, 'sourceMatterId', tasks.map((t) => t.id));
  // #279: tasks are matched in the service's authored order (step numbers are identity only).
  const defSteps = new Map();
  await Promise.all([...new Set(tasks.map((t) => t.workflowDefinitionId).filter(Boolean))].map(async (id) => {
    try { defSteps.set(id, (await getCompiledById(id))?.definition?.steps ?? null); } catch { /* step-number order */ }
  }));
  // #294 — the wrong-record fix. This used to take `linkedRows.get(id)[0]`:
  // whichever row Firestore listed first among the rows linked to the matter,
  // including a row a person had linked to it by picking the matter in the
  // Matter cell — another client's or another period's row — whose every cell
  // the first sync then overwrote. Now only a linked row that is for the
  // matter's own client and period is written to; every other link to the
  // matter is released (see `pickMatterRow` / `rowFitsMatter`).
  const releases = [];
  const plans = tasks.map((task) => {
    const ordered = withAuthoredOrder(steps.get(task.id) ?? [], defSteps.get(task.workflowDefinitionId));
    const { frequency, values } = deriveRow({ task, client: clients.get(task.clientUid) ?? null, steps: ordered, names, manualFrom });
    const sheet = sheetFor(frequency);
    const linked = (linkedRows.get(task.id) ?? []).map((doc) => ({ id: doc.id, data: doc.data(), doc }));
    const { keep, release } = pickMatterRow(linked, values);
    for (const r of release) releases.push({ doc: r.doc, taskId: task.id });
    return { task, sheet, next: values, row: keep?.doc ?? null };
  });

  // A row typed or uploaded for the same GSTIN + period (and, #294, the same
  // client name when it has one) is adopted, not duplicated.
  const unlinked = plans.filter((p) => !p.row);
  const byKey = await recordsWhereIn(db, bookKey, 'recordKey', unlinked.map((p) => sheetRecordKey(p.sheet, p.next)));
  const adopted = new Set();
  for (const p of unlinked) {
    const key = sheetRecordKey(p.sheet, p.next);
    const free = (byKey.get(key) ?? []).find((d) => !d.data().sourceMatterId && !adopted.has(d.id) && rowFitsMatter(d.data(), p.next));
    if (free) { p.row = free; adopted.add(free.id); }
  }

  // LT #387: a NEW row starts with the client's GST User ID, password and
  // constitution from their latest earlier row, so they are typed once.
  const fresh = plans.filter((p) => !p.row);
  if (fresh.length) {
    const rowsOf = await clientRows(db, bookKey, {
      clientUids: fresh.map((p) => p.task.clientUid), gstins: fresh.map((p) => p.next.gstin), linked: null,
    });
    for (const p of fresh) {
      const rows = rowsOf(p.task.clientUid, p.next.gstin).map((d) => d.data());
      p.carry = carryForwardFor(periodRank(p.next.period), rows);
    }
  }

  // Merge, then make sure no two rows end up with the same key.
  for (const p of plans) {
    const d = p.row?.data();
    p.merge = mergeDerived({ values: d?.values ?? {}, derived: d?.derived }, p.next);
    p.key = sheetRecordKey(p.sheet, p.merge.values);
  }
  const holders = await recordsWhereIn(db, bookKey, 'recordKey', plans.map((p) => p.key));
  const claimed = new Set();
  for (const p of plans) {
    if (!p.key) continue;
    const others = (holders.get(p.key) ?? []).filter((d) => d.id !== p.row?.id);
    if (others.length || claimed.has(p.key)) p.key = null; else claimed.add(p.key);
  }

  const nowIso = new Date().toISOString();
  let batch = db.batch();
  let ops = 0;
  let created = 0;
  let updated = 0;
  // #294: a released row keeps what it shows; it is just no longer the matter's
  // (its Matter cell is cleared when it pointed at that matter), so the sync
  // never writes to it again and a person can link it to the right matter.
  for (const { doc, taskId } of releases) {
    const d = doc.data();
    const update = { sourceMatterId: FieldValue.delete(), derived: FieldValue.delete(), updatedAt: nowIso, updatedBy: ACTOR };
    if (d.values?.matter === taskId) update['values.matter'] = FieldValue.delete();
    batch.update(doc.ref, update);
    logger.warn({ book: bookKey, recordId: doc.id, taskId }, '#294 released a sheet row wrongly linked to a GST matter');
    updated += 1;
    ops += 1;
    if (ops >= 400) { await batch.commit(); batch = db.batch(); ops = 0; }
  }
  for (const p of plans) {
    if (!p.row) {
      const values = Object.fromEntries(Object.entries({ ...p.merge.values, ...(p.carry?.values ?? {}) }).filter(([, v]) => v != null));
      const from = p.carry?.secretFrom;
      const plain = from ? (openSecret(from.secrets?.[CARRY_SECRET]) ?? (from.values?.[CARRY_SECRET] || null)) : null;
      batch.set(db.collection(RECORDS).doc(), {
        module: book.module, book: bookKey, sheets: [p.sheet.key], values, derived: p.merge.derived, recordKey: p.key,
        ...(plain ? { secrets: { [CARRY_SECRET]: sealSecret(plain) } } : {}),
        sourceMatterId: p.task.id, images: {}, reminderDue: null, remindersSent: {},
        createdAt: p.task.createdAt ?? nowIso, createdBy: ACTOR, updatedAt: nowIso, updatedBy: ACTOR, source: 'matter',
      });
      created += 1;
    } else {
      const d = p.row.data();
      const moved = !(d.sheets ?? []).includes(p.sheet.key) || (d.sheets ?? []).length !== 1;
      const relinked = d.sourceMatterId !== p.task.id;
      if (!p.merge.changed && !moved && !relinked && (d.recordKey ?? null) === p.key) continue;
      const update = { derived: p.merge.derived, recordKey: p.key, sourceMatterId: p.task.id, updatedAt: nowIso, updatedBy: ACTOR };
      if (moved) update.sheets = [p.sheet.key];
      for (const [k, v] of Object.entries(p.merge.set)) update[`values.${k}`] = v == null ? FieldValue.delete() : v;
      batch.update(p.row.ref, update);
      updated += 1;
    }
    ops += 1;
    if (ops >= 400) { await batch.commit(); batch = db.batch(); ops = 0; }
  }
  if (ops) await batch.commit();
  return { created, updated };
}

/**
 * LT #387 — one client's rows of the GST book: the rows linked to any of the
 * client's GST matters, and the rows with the client's GSTIN (typed or
 * uploaded ones). Returns a lookup (clientUid, gstin) → [row doc], de-duplicated.
 */
async function clientRows(db, bookKey, { clientUids, gstins }) {
  const uids = [...new Set(clientUids.filter(Boolean))];
  const matterClient = new Map();
  for (const part of chunks(uids, 30)) {
    const snap = await db.collection('tasks').where('clientUid', 'in', part).get();
    for (const d of snap.docs) matterClient.set(d.id, d.data().clientUid);
  }
  const byMatter = await recordsWhereIn(db, bookKey, 'sourceMatterId', [...matterClient.keys()]);
  const byGstin = await recordsWhereIn(db, bookKey, 'values.gstin', gstins.filter(Boolean));
  const byClient = new Map();
  for (const [matterId, docs] of byMatter) {
    const uid = matterClient.get(matterId);
    byClient.set(uid, [...(byClient.get(uid) ?? []), ...docs]);
  }
  return (clientUid, gstin) => {
    const seen = new Set();
    return [...(byClient.get(clientUid) ?? []), ...(gstin ? byGstin.get(gstin) ?? [] : [])]
      .filter((d) => (seen.has(d.id) ? false : seen.add(d.id)));
  };
}

/**
 * LT #387 — an edit of a row's GST User ID, password or constitution is carried
 * to the same client's rows for LATER periods (earlier ones keep what they
 * had). `changed`: { values: { field: value | null }, secret: plain | '' | undefined }
 * — '' removes the password. Returns how many rows were updated. Never throws.
 */
export async function carryForwardEdit(db, bookKey, recordId, changed) {
  try {
    const fields = Object.keys(changed?.values ?? {});
    if (!fields.length && changed?.secret === undefined) return 0;
    const snap = await db.collection(RECORDS).doc(recordId).get();
    if (!snap.exists) return 0;
    const row = snap.data();
    const rank = periodRank(row.values?.period);
    if (rank == null) return 0;
    let clientUid = null;
    if (row.sourceMatterId) {
      const t = await db.collection('tasks').doc(row.sourceMatterId).get();
      clientUid = t.exists ? t.data().clientUid ?? null : null;
    }
    const gstin = row.values?.gstin || null;
    if (!clientUid && !gstin) return 0;
    const rowsOf = await clientRows(db, bookKey, { clientUids: [clientUid], gstins: [gstin] });
    const later = laterRows(rank, rowsOf(clientUid, gstin).filter((d) => d.id !== recordId).map((d) => ({ doc: d, data: d.data() })))
      .map((x) => x.doc ?? x);
    if (!later.length) return 0;
    const now = new Date().toISOString();
    const batch = db.batch();
    for (const d of later) {
      const update = { updatedAt: now, updatedBy: 'system:gst-carry-forward' };
      for (const f of fields) update[`values.${f}`] = changed.values[f] == null || changed.values[f] === '' ? FieldValue.delete() : changed.values[f];
      if (changed.secret !== undefined) {
        update[`secrets.${CARRY_SECRET}`] = changed.secret === '' ? FieldValue.delete() : sealSecret(changed.secret);
        update[`values.${CARRY_SECRET}`] = FieldValue.delete();
      }
      batch.update(d.ref, update);
    }
    await batch.commit();
    logger.info({ book: bookKey, recordId, rows: later.length, fields, password: changed.secret !== undefined }, 'LT #387 carried GST details to later periods');
    return later.length;
  } catch (err) {
    logger.warn({ err, recordId }, 'LT #387 could not carry GST details to later periods');
    return 0;
  }
}
