/**
 * LT #394 — keeps a worksheet register's rows in step with the portal's matters
 * and clients. The rules are pure, in matterSheet.service.js; this file only
 * reads and writes. The GST Return Filing register keeps its own sync (#279).
 *
 * WHEN. "Due on read", like the GST sheet: opening a sheet (its first page) runs
 * the sync for its register, at most every 15 seconds, under a lock. Every run
 * re-derives ALL the register's matters (a firm has tens or hundreds per
 * register, so this is cheap) — which is what brings in matters and clients
 * that existed before this, and any change to a client's profile or a matter,
 * without a trigger in the matter or client code. Only changed cells are written.
 *
 * ROWS. A matter's row is the one linked to it (`sourceMatterId`). Failing that,
 * a typed or uploaded row with the same record key (GSTIN, CIN …) that no matter
 * owns is adopted; failing that, a row is created. A key another row already
 * holds is left off (the row is still created), so nothing is ever overwritten.
 * Matter → sheet only: nothing here writes to a matter or a client.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '../config/firebase.js';
import { logger } from '../config/logger.js';
import { BOOKS, SHEETS } from '../config/worksheetDefinitions.js';
import { bookFields, resolveSheet, sheetRecordKey } from './worksheetEngine.service.js';
import { gstReturnServiceKeys } from './gstMatterTags.service.js';
import { carriedEdit, carryForwardValues, carrySourceRows, deriveMatterRow, latestEarlierRow, derivedFieldsOf, mergeMatterRow, sheetForMatter } from './matterSheet.service.js';
import { familyOfTask, recurringFamilies } from './recurringFamilies.service.js';
import { periodObjectOf, periodRank } from './gstReturnSheet.service.js';
import { sealSecret, secretFieldsOf, secretWrites } from './worksheetSecrets.service.js';

const RECORDS = 'worksheetRecords';
const MAX_MATTERS = 1000;
const LOCK_MS = 2 * 60 * 1000;
const RECENCY_MS = 15 * 1000;
const ACTOR = 'system:matter-sheet';

const chunks = (list, n) => {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
};

/** Whether a register is filled from matters by this sync (has a linked service, and is not the GST return register). */
export function syncsFromMatters(bookKey, config = {}) {
  const book = BOOKS[bookKey];
  if (!book || book.sync) return false;
  return Object.values(SHEETS).some((s) => s.book === bookKey && (resolveSheet(s.key, config)?.linkedServices ?? []).length);
}

/**
 * Bring a register's rows up to date with its matters. Never throws for one
 * bad matter; returns { scanned, created, updated } or { skipped }.
 */
export async function syncBookFromMatters({ bookKey, config = {}, force = false, now = Date.now() }) {
  if (!syncsFromMatters(bookKey, config)) return { skipped: 'not_synced' };
  const db = getDb();
  const gstReturnKeys = new Set(await gstReturnServiceKeys().catch(() => []));
  const sheets = Object.values(SHEETS).filter((s) => s.book === bookKey)
    .map((s) => ({ key: s.key, linkedServices: (resolveSheet(s.key, config)?.linkedServices ?? []).filter((k) => !gstReturnKeys.has(k)) }));
  const linked = [...new Set(sheets.flatMap((s) => s.linkedServices))].sort().slice(0, 30);
  if (!linked.length) return { skipped: 'no_services' };
  const fields = bookFields(bookKey, config);
  // LT #398: columns the matters' tasks fill (the sheets' "Filled from" settings).
  const filledFrom = Object.assign({}, ...Object.values(SHEETS).filter((s) => s.book === bookKey)
    .map((s) => resolveSheet(s.key, config)?.filledFrom ?? {}));
  const keys = derivedFieldsOf(fields, filledFrom);
  const hasPeriod = fields.some((f) => f.key === 'period');

  const stateRef = db.collection('system').doc(`worksheetSync_${bookKey}`);
  const claim = await db.runTransaction(async (tx) => {
    const snap = await tx.get(stateRef);
    const d = snap.exists ? snap.data() : {};
    if (d.lockedAtMs && now - d.lockedAtMs < LOCK_MS) return 'locked';
    if (!force && d.lastRunAtMs && now - d.lastRunAtMs < RECENCY_MS) return 'recent';
    tx.set(stateRef, { lockedAtMs: now }, { merge: true });
    return 'ok';
  });
  if (claim !== 'ok') return { skipped: claim };

  const totals = { scanned: 0, created: 0, updated: 0 };
  try {
    const snap = await db.collection('tasks').where('serviceKey', 'in', linked).limit(MAX_MATTERS).get();
    const tasks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    totals.scanned = tasks.length;
    if (!tasks.length) return totals;

    const clients = new Map();
    for (const part of chunks([...new Set(tasks.map((t) => t.clientUid).filter(Boolean))], 100)) {
      const snaps = await db.getAll(...part.map((uid) => db.collection('users').doc(uid)));
      for (const s of snaps) if (s.exists) clients.set(s.id, s.data());
    }
    const linkedRows = new Map();
    for (const part of chunks(tasks.map((t) => t.id), 30)) {
      const rs = await db.collection(RECORDS).where('book', '==', bookKey).where('sourceMatterId', 'in', part).get();
      for (const d of rs.docs) if (!linkedRows.has(d.data().sourceMatterId)) linkedRows.set(d.data().sourceMatterId, d);
    }

    // LT #398: a recurring matter's period (in a register with a Return Period).
    const families = hasPeriod ? await recurringFamilies() : [];
    const needSteps = Object.keys(filledFrom).length > 0;
    const plans = [];
    for (const task of tasks) {
      const sheetDef = sheetForMatter(sheets, task.serviceKey);
      if (!sheetDef) continue;
      const sheet = resolveSheet(sheetDef.key, config);
      const client = clients.get(task.clientUid) ?? null;
      const family = hasPeriod ? familyOfTask(task, families) : null;
      const period = family ? periodObjectOf(task, family.frequencyOf(task, client)) : null;
      const steps = needSteps ? (await db.collection('tasks').doc(task.id).collection('steps').get()).docs.map((d) => d.data()) : [];
      const next = deriveMatterRow({ fields, task, client, period, steps, filledFrom });
      plans.push({ task, sheet, next, row: linkedRows.get(task.id) ?? null });
    }

    // Adopt a typed / uploaded row with the same record key that no matter owns.
    const unlinkedKeys = plans.filter((p) => !p.row).map((p) => sheetRecordKey(p.sheet, p.next)).filter(Boolean);
    const byKey = new Map();
    for (const part of chunks([...new Set(unlinkedKeys)], 30)) {
      const rs = await db.collection(RECORDS).where('book', '==', bookKey).where('recordKey', 'in', part).get();
      for (const d of rs.docs) byKey.set(d.data().recordKey, [...(byKey.get(d.data().recordKey) ?? []), d]);
    }
    const adopted = new Set();
    for (const p of plans.filter((x) => !x.row)) {
      const key = sheetRecordKey(p.sheet, p.next);
      const free = (byKey.get(key) ?? []).find((d) => !d.data().sourceMatterId && !adopted.has(d.id));
      if (free) { p.row = free; adopted.add(free.id); }
    }

    // Merge; a record key another row holds is left off this one.
    const carries = fields.some((f) => f.carryForward);
    for (const p of plans) {
      const d = p.row?.data();
      p.merge = mergeMatterRow({ values: d?.values ?? {}, derived: d?.derived }, p.next, keys);
      // LT #398: a new period's row starts with the client's details (columns
      // marked carryForward: TAN, user id, passwords …) from its latest earlier
      // row — before its key is made, since the TAN is part of it.
      if (carries && !p.row && p.task.clientUid) {
        const prev = await db.collection(RECORDS).where('book', '==', bookKey).where('sourceClientUid', '==', p.task.clientUid).get();
        // LT #398 (12 Dec): the TAN did not carry when the client's earlier
        // quarters were typed or uploaded (no `sourceClientUid`), so also look
        // for unlinked rows with the client's TAN or company name.
        const unlinked = [];
        for (const [col, value] of [['tan', p.next.tan], ['company_name', p.next.company_name]]) {
          if (!value || !fields.some((f) => f.key === col)) continue;
          const rs = await db.collection(RECORDS).where('book', '==', bookKey).where(`values.${col}`, '==', value).get();
          unlinked.push(...rs.docs.map((x) => ({ id: x.id, ...x.data() })));
        }
        const rows = carrySourceRows({ own: prev.docs.map((x) => ({ id: x.id, ...x.data() })), unlinked, clientUid: p.task.clientUid });
        const latest = latestEarlierRow(rows, p.merge.values.period);
        if (latest) Object.assign(p.merge.values, carryForwardValues(fields, latest.values, p.merge.values));
        // A sealed password (TDS, LT #398) is copied as it is stored.
        const carriedSecrets = Object.fromEntries(secretFieldsOf(bookKey)
          .filter((f) => fields.find((fd) => fd.key === f)?.carryForward && latest?.secrets?.[f])
          .map((f) => [f, latest.secrets[f]]));
        if (Object.keys(carriedSecrets).length) p.secrets = carriedSecrets;
      }
      p.key = sheetRecordKey(p.sheet, p.merge.values);
    }
    const holders = new Map();
    for (const part of chunks([...new Set(plans.map((p) => p.key).filter(Boolean))], 30)) {
      const rs = await db.collection(RECORDS).where('book', '==', bookKey).where('recordKey', 'in', part).get();
      for (const d of rs.docs) holders.set(d.data().recordKey, [...(holders.get(d.data().recordKey) ?? []), d]);
    }
    const claimed = new Set();
    for (const p of plans) {
      if (!p.key) continue;
      // LT #398 (12 Dec): a key known only after the carry (the TAN came from
      // an earlier quarter) may name a typed / uploaded row for this period —
      // adopt it rather than create a second row without a key.
      const free = !p.row && !claimed.has(p.key) && (holders.get(p.key) ?? []).find((d) => !d.data().sourceMatterId && !adopted.has(d.id));
      if (free) {
        p.row = free;
        adopted.add(free.id);
        delete p.secrets;
        p.merge = mergeMatterRow({ values: free.data().values ?? {}, derived: free.data().derived }, p.next, keys);
        claimed.add(p.key);
        continue;
      }
      const others = (holders.get(p.key) ?? []).map((d) => d.id).filter((id) => id !== p.row?.id);
      if (others.length || claimed.has(p.key)) p.key = p.row?.data()?.recordKey ?? null; else claimed.add(p.key);
    }

    const nowIso = new Date().toISOString();
    let batch = db.batch();
    let ops = 0;
    for (const p of plans) {
      if (!p.row) {
        // A password still in plain `values` (copied from an older row) is sealed on the way in.
        const sealed = secretWrites(bookKey, { values: Object.fromEntries(Object.entries(p.merge.values).filter(([, v]) => v != null)) });
        const values = sealed.values;
        const secrets = { ...(p.secrets ?? {}), ...sealed.secrets };
        batch.set(db.collection(RECORDS).doc(), {
          module: BOOKS[bookKey].module, book: bookKey, sheets: [p.sheet.key], values, derived: p.merge.derived,
          ...(Object.keys(secrets).length ? { secrets } : {}),
          recordKey: p.key ?? null, sourceMatterId: p.task.id, sourceClientUid: p.task.clientUid ?? null,
          images: {}, reminderDue: null, remindersSent: {},
          createdAt: p.task.createdAt ?? nowIso, createdBy: ACTOR, updatedAt: nowIso, updatedBy: ACTOR, source: 'matter',
        });
        totals.created += 1;
      } else {
        const d = p.row.data();
        const relinked = d.sourceMatterId !== p.task.id;
        if (!p.merge.changed && !relinked && (d.recordKey ?? null) === (p.key ?? null) && (d.sourceClientUid || !p.task.clientUid)) continue;
        const update = { derived: p.merge.derived, recordKey: p.key ?? null, sourceMatterId: p.task.id, updatedAt: nowIso, updatedBy: ACTOR };
        if (!d.sourceClientUid && p.task.clientUid) update.sourceClientUid = p.task.clientUid;
        // An adopted row keeps the sheets it is in; a new link adds the matter's sheet.
        if (!(d.sheets ?? []).includes(p.sheet.key)) update.sheets = FieldValue.arrayUnion(p.sheet.key);
        for (const [k, v] of Object.entries(p.merge.set)) update[`values.${k}`] = v == null ? FieldValue.delete() : v;
        batch.update(p.row.ref, update);
        totals.updated += 1;
      }
      ops += 1;
      if (ops >= 400) { await batch.commit(); batch = db.batch(); ops = 0; }
    }
    if (ops) await batch.commit();
    if (totals.created || totals.updated) logger.info({ book: bookKey, ...totals }, 'LT #394 register synced from matters');
    return totals;
  } finally {
    await stateRef.set({ lockedAtMs: null, lastRunAtMs: Date.now() }, { merge: true });
  }
}

/**
 * LT #398 (9 Dec) — an edit to a client's details (TDS user id, passwords …,
 * the columns marked `carryForward`) on one period's row is carried to the
 * client's rows for LATER periods, as the GST sheet does (#387). A value
 * cleared is cleared there too. The client is the row's `sourceClientUid`,
 * else its TAN. Returns the number of rows updated; never throws.
 */
export async function carryForwardSheetEdit(db, bookKey, fields, recordId, patch, { secrets = {}, cleared = [] } = {}) {
  try {
    const book = BOOKS[bookKey];
    if (!book) return 0;
    const changed = carriedEdit(fields, book.recordKey, patch);
    // Passwords (secret columns, split out before `patch`): a new one is sealed
    // for each later row; one cleared is removed there too.
    const carriesSecret = (f) => fields.find((fd) => fd.key === f)?.carryForward;
    const secretChanges = {
      ...Object.fromEntries(Object.entries(secrets).filter(([f]) => carriesSecret(f)).map(([f, v]) => [f, v])),
      ...Object.fromEntries(cleared.filter(carriesSecret).map((f) => [f, null])),
    };
    if (!Object.keys(changed).length && !Object.keys(secretChanges).length) return 0;
    const snap = await db.collection(RECORDS).doc(recordId).get();
    if (!snap.exists) return 0;
    const row = snap.data();
    const rank = periodRank(row.values?.period);
    if (rank == null) return 0;
    let q = db.collection(RECORDS).where('book', '==', bookKey);
    if (row.sourceClientUid) q = q.where('sourceClientUid', '==', row.sourceClientUid);
    else if (row.values?.tan) q = q.where('values.tan', '==', row.values.tan);
    else return 0;
    const later = (await q.get()).docs.filter((d) => d.id !== recordId && (periodRank(d.data().values?.period) ?? -1) > rank);
    if (!later.length) return 0;
    const now = new Date().toISOString();
    const batch = db.batch();
    for (const d of later) {
      const update = { updatedAt: now, updatedBy: 'system:sheet-carry-forward' };
      for (const [f, v] of Object.entries(changed)) update[`values.${f}`] = v == null ? FieldValue.delete() : v;
      for (const [f, v] of Object.entries(secretChanges)) {
        update[`secrets.${f}`] = v == null ? FieldValue.delete() : sealSecret(v);
        update[`values.${f}`] = FieldValue.delete();
      }
      batch.update(d.ref, update);
    }
    await batch.commit();
    logger.info({ book: bookKey, recordId, rows: later.length, fields: Object.keys(changed), passwords: Object.keys(secretChanges) }, 'LT #398 carried client details to later periods');
    return later.length;
  } catch (err) {
    logger.warn({ err, recordId }, 'LT #398 could not carry client details to later periods');
    return 0;
  }
}
