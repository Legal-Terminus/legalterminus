/**
 * LT #383 / #385 / #386 — how GST return matters repeat. One schedule only.
 *
 * ONE SCHEDULE. A client's GST return matters repeat from the CLIENT's setting
 * "GST return filing: Monthly / Quarterly" (`gstReturnFrequency`, #219): on the
 * 1st after each period a matter is opened for it, tagged with its period, with
 * the period's statutory due dates, and the client is emailed for the data.
 * Until December 2026 a GST matter created with "Repeats: Monthly" ALSO armed
 * the general recurring-matter schedule (#167), which copies the matter on the
 * same day each month: with both on, every client got two matters a month.
 * Now "Repeats" on a GST return matter switches the client's GST setting on
 * instead, and the #167 sweep never copies a GST return matter.
 *
 * #383 — only the FIRST GST return matter of a client needs admin approval (a
 * no-payment matter does, #51). A matter the GST schedule opens for a client who
 * already has an approved GST return matter is opened already approved.
 *
 * #385 — back periods: staff may start a client's GST return matters from an
 * earlier month or quarter; one matter is created for each period from there
 * up to the period being filed now, none skipped and none twice.
 *
 * #386 — "Stop auto-creation" on a GST return matter switches the client's
 * setting off. Matters already created are not touched.
 */
import { getDb } from '../config/firebase.js';
import { GST_FREQUENCIES, duePeriod, periodOptions } from '../../../shared/workflows/gstReturns.js';

export const GST_RUNS = 'gstReturnRuns';

/** Statuses of a GST matter that was never approved (still waiting, or refused). */
const NOT_APPROVED = ['pending_admin_approval', 'rejected'];

/**
 * Whether one of the client's matters counts as an APPROVED GST return matter.
 * Pure. `keys` are the services the GST Return Filing sheet links.
 */
export function isApprovedGstMatter(task, keys) {
  if (!task || task.deletedAt) return false;
  const isGst = !!task.filingPeriod?.title || keys.includes(task.serviceKey);
  return isGst && !NOT_APPROVED.includes(task.status);
}

/** #383: does this client already have an approved GST return matter? */
export async function clientHasApprovedGstMatter(clientUid, keys, db = getDb()) {
  if (!clientUid || !keys?.length) return false;
  const snap = await db.collection('tasks').where('clientUid', '==', clientUid).get();
  return snap.docs.some((d) => isApprovedGstMatter(d.data(), keys));
}

/**
 * Switch a client's GST schedule on (`frequency` 'monthly' / 'quarterly') or off
 * (null). Switching it on (or changing it) restarts it from today, so it never
 * opens a back-dated period; switching it on at the same frequency changes
 * nothing. Returns true when the setting changed.
 */
export async function setClientGstFrequency(clientUid, frequency, db = getDb()) {
  const ref = db.collection('users').doc(clientUid);
  const snap = await ref.get();
  if (!snap.exists) return false;
  const current = snap.data().gstReturnFrequency ?? null;
  const next = GST_FREQUENCIES.includes(frequency) ? frequency : null;
  if (current === next) return false;
  await ref.set({
    gstReturnFrequency: next,
    gstReturnFrequencySetAt: next ? new Date().toISOString() : null,
    updatedAt: new Date().toISOString(),
  }, { merge: true });
  return true;
}

/**
 * #385: the periods from `startKey` up to the period being filed now (the one
 * that has just ended on `today`, India), OLDEST FIRST. `startKey` is a period
 * key ('2026-07' monthly, '2026-27-Q1' quarterly) from the choices
 * `periodOptions` offers (24 months / 8 quarters back). Returns null when the
 * key is not one of them. Pure.
 */
export function backPeriods(frequency, startKey, today) {
  const options = periodOptions(frequency, today); // newest first
  const idx = options.findIndex((o) => o.key === startKey);
  if (idx < 0) return null;
  // periodOptions gives { key, title, label }; duePeriod gives the full period
  // (with `month`, which the statutory due dates are computed from).
  const full = [];
  const m = String(today).match(/^(\d{4})-(\d{2})/);
  let y = Number(m[1]);
  let mo = Number(m[2]);
  const step = frequency === 'quarterly' ? 3 : 1;
  for (let i = 0; i <= idx; i += 1) {
    full.push(duePeriod(frequency, `${y}-${String(mo).padStart(2, '0')}-01`));
    mo -= step;
    while (mo < 1) { mo += 12; y -= 1; }
  }
  return full.reverse();
}

/** The claim the GST schedule uses to open a period once (`gstReturnRuns/{client}__{period}`). */
export const runId = (clientUid, periodKey) => `${clientUid}__${periodKey}`;

/**
 * Record that a period's matter exists, so the GST schedule never opens it
 * again. create(): if the period is already claimed, returns false.
 */
export async function claimGstRun(clientUid, period, taskId, db = getDb(), { replace = false, id = null, family = null } = {}) {
  // `id` / `family`: another recurring service's period record (LT #398–#402);
  // GST passes neither and keeps `{client}__{period}`.
  const ref = db.collection(GST_RUNS).doc(id ?? runId(clientUid, period.key));
  const data = {
    clientUid, periodKey: period.key, frequency: period.frequency,
    ...(family ? { family } : {}),
    state: 'opened', taskId, source: 'back_period', createdAt: new Date().toISOString(),
  };
  try {
    // `replace`: the existing record's matter no longer exists (deleted).
    if (replace) await ref.set(data); else await ref.create(data);
    return true;
  } catch (err) {
    if (err?.code === 6 || /already exists/i.test(err?.message ?? '')) return false;
    throw err;
  }
}
