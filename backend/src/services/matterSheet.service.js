/**
 * LT #394 — worksheets fill themselves from the portal's matters and clients.
 * Pure rules (no Firestore); the sync that reads and writes is matterSheetSync.service.js.
 *
 * WHICH ROWS. Each matter of a service linked to a worksheet (other than the GST
 * Return Filing sheet, which has its own sync, #279) gets ONE row in the first
 * sheet of its register that links the service — a Trademark Application
 * matter lands in TM Master only (owner, 4 Dec); staff add the record to the
 * other trademark sheets with "Appears in". GST return matters never fill the
 * GST Registration sheet (they would add a row a month).
 *
 * WHICH CELLS. Only what the portal actually holds, and only where the register
 * has that column: client and company names, PAN, GSTIN, state, address, mobile,
 * email, the client's constitution / entity type (as one of the column's own
 * choices), the matter's status (likewise), and the Matter link. Columns only
 * the work produces (application no., SRN, CIN, filing dates …) stay for people.
 *
 * LAST CHANGE WINS, as on the GST sheet: a cell is written only when the
 * PORTAL's value changes (`derived` remembers what it last said), so a person's
 * correction stays until the client or matter changes, and a change there shows.
 */

import { filedOnDateOf, periodRank } from './gstReturnSheet.service.js';

const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim()) || null;

/** The client's entity type (client profile) → the label candidates a column may use, best first. */
const ENTITY_LABELS = {
  pvt_ltd: ['Private Limited', 'Company'],
  public: ['Public Limited', 'Company'],
  llp: ['LLP'],
  proprietorship: ['Proprietorship'],
  partnership: ['Partnership'],
  trust: ['Trust', 'Society / Trust'],
  society: ['Society', 'Society / Trust'],
  individual: ['Individual', 'Proprietorship'],
};

/** The matter's status → the status-column choices that may say it, best first. */
const STATUS_LABELS = {
  pending_admin_approval: ['Pending', 'Applied', 'Awaiting approval'],
  pending: ['In progress', 'Applied', 'Pending'],
  active: ['In progress', 'Applied', 'Under review', 'Pending'],
  completed: ['Registered', 'Filed', 'Approved', 'Active', 'Completed'],
  cancelled: ['Cancelled'],
  rejected: ['Rejected'],
};
const STATUS_TEXT = {
  pending_admin_approval: 'Awaiting approval', pending: 'In progress', active: 'In progress',
  completed: 'Completed', cancelled: 'Stopped', rejected: 'Rejected', archived: 'Archived',
};

/** A value for a select column: the first candidate the column offers, else null. A free-text column takes the first. */
function pick(field, candidates) {
  if (!candidates?.length) return null;
  if (field.type !== 'select') return candidates[0];
  const opts = field.options ?? [];
  return candidates.find((c) => opts.includes(c)) ?? null;
}

/** Where each column's value comes from (column key → (ctx) → value). Missing keys stay for people. */
const SOURCES = {
  client: ({ clientName }) => clientName,
  client_name: ({ clientName }) => clientName,
  company_name: ({ company }) => company,
  legal_name: ({ company }) => company,
  fbo_name: ({ company }) => company,
  proprietor_name: ({ company, clientName }) => company || clientName,
  trade_name: ({ client }) => str(client?.businessName),
  pan: ({ client }) => str(client?.panNumber),
  gstin: ({ client }) => str(client?.gstNumber),
  // LT #398 (12 Dec): the TAN is the client's (profile), so every quarter's row
  // has it — the TDS Sheet's key is TAN + Return Period.
  tan: ({ client }) => str(client?.tanNumber),
  // LT #446 (12 Dec): the client's EPF / ESI numbers (profile).
  epf_no: ({ client }) => str(client?.epfNumber),
  esi_no: ({ client }) => str(client?.esiNumber),
  state: ({ client }) => str(client?.state),
  registered_office: ({ client }) => str(client?.address),
  premises_address: ({ client }) => str(client?.address),
  mobile_no: ({ client }) => str(client?.phone) || str(client?.mobile),
  email_id: ({ client }) => str(client?.email),
  entity_type: ({ client, field }) => pick(field, ENTITY_LABELS[client?.entityType]),
  constitution: ({ client, field }) => pick(field, ENTITY_LABELS[client?.entityType]),
  organisation_type: ({ client, field }) => pick(field, ENTITY_LABELS[client?.entityType]),
  status: ({ task, field }) => (field.type === 'select'
    ? pick(field, STATUS_LABELS[task.status])
    : STATUS_TEXT[task.status] ?? str(task.status)),
  matter: ({ task }) => task.id ?? null,
  // LT #398: a recurring matter's period ("Q2 2026-27"), in a register with one row per period.
  period: ({ period }) => period?.title ?? null,
};

/**
 * LT #398 — a column filled from one of the matter's tasks (the sheet's
 * "Filled from" setting): `step_done` → Yes / No as the task is completed or
 * not; `step_filing_date` → the filing date saved on the task.
 */
function fromStep(rule, field, steps) {
  const step = (steps ?? []).find((x) => x.stepNumber === rule?.step);
  if (!step) return null;
  if (rule.kind === 'step_filing_date') return filedOnDateOf(step);
  // LT #446: a status column says it in its own words (Filed / Pending), a Yes / No column as before.
  if (rule.kind === 'step_done') return pick(field, step.status === 'completed' ? ['Yes', 'Filed', 'Completed', 'Done'] : ['No', 'Pending']);
  // Story 48.9: a value staff recorded on the task (a PR number, a filing date).
  if (rule.kind === 'step_value') return step.recordedValues?.[rule.field] ?? null;
  return null;
}

/** The columns of a register the portal fills (those it has a source for). */
export function derivedFieldsOf(fields, filledFrom = {}) {
  return (fields ?? []).filter((f) => (SOURCES[f.key] || filledFrom?.[f.key]) && !f.secret && f.type !== 'image' && f.type !== 'computed').map((f) => f.key);
}

/**
 * The values the portal holds for one matter's row in a register.
 *   fields: the register's columns; task: the matter (with id); client: the client's user doc or null
 * → { key: value | null } for every derived column.
 */
export function deriveMatterRow({ fields, task, client, period = null, steps = [], filledFrom = {} }) {
  const clientName = str(task?.clientName) || str(client?.name) || str(client?.fullName);
  const company = str(task?.organisation) || str(client?.organisation) || str(client?.businessName);
  const out = {};
  for (const field of fields ?? []) {
    if (!derivedFieldsOf([field], filledFrom).length) continue;
    const rule = filledFrom?.[field.key];
    const v = rule ? fromStep(rule, field, steps) : SOURCES[field.key]({ task, client, clientName, company, field, period });
    out[field.key] = v == null || v === '' ? null : v;
  }
  return out;
}

/**
 * LT #398 — a new period's row starts with the client's details from its
 * previous period's row: the columns marked `carryForward` (TAN, user id,
 * passwords, who it is assigned to …) that the new row has no value for.
 * Returns the values to add.
 */
export function carryForwardValues(fields, previous, next) {
  const out = {};
  for (const f of fields ?? []) {
    if (!f.carryForward) continue;
    const v = previous?.[f.key];
    if (v != null && v !== '' && (next?.[f.key] == null || next[f.key] === '')) out[f.key] = v;
  }
  return out;
}

/**
 * LT #398 (9 Dec) — the row a NEW period's row copies the client's details
 * from: the client's row for the latest period BEFORE `period` (a back period
 * opened late must not copy from a later quarter). When periods cannot be
 * ordered, the most recently created row, as before. Pure.
 */
export function latestEarlierRow(rows, period) {
  const rank = periodRank(period);
  if (rank != null) {
    const earlier = (rows ?? [])
      .map((r) => ({ r, k: periodRank(r?.values?.period) }))
      .filter((x) => x.k != null && x.k < rank)
      .sort((a, b) => b.k - a.k);
    if (earlier.length) return earlier[0].r;
    if ((rows ?? []).some((r) => periodRank(r?.values?.period) != null)) return null;
  }
  return [...(rows ?? [])].sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0] ?? null;
}

/**
 * LT #398 (12 Dec) — the rows a new period's row may copy the client's details
 * from: the client's own rows, plus rows NOT linked to any client (typed or
 * uploaded from Excel) that have the client's TAN or company name — the firm's
 * register predates the portal, so its earlier quarters are mostly unlinked.
 * A row linked to ANOTHER client is never used. Pure; de-duplicated by `id`.
 */
export function carrySourceRows({ own = [], unlinked = [], clientUid }) {
  const seen = new Set();
  const out = [];
  for (const r of [...own, ...unlinked]) {
    if (!r || seen.has(r.id)) continue;
    if (r.sourceClientUid && r.sourceClientUid !== clientUid) continue;
    seen.add(r.id);
    out.push(r);
  }
  return out;
}

/**
 * LT #398 (9 Dec) — the columns of an edit to carry to the client's rows for
 * later periods: those marked `carryForward`, except the row's key (TAN,
 * Return Period), which says WHICH row it is. → { key: value | null }. Pure.
 */
export function carriedEdit(fields, recordKey, patch) {
  const keys = new Set(recordKey ?? []);
  const out = {};
  for (const f of fields ?? []) {
    if (f.carryForward && !keys.has(f.key) && Object.hasOwn(patch ?? {}, f.key)) {
      const v = patch[f.key];
      out[f.key] = v == null || v === '' ? null : v;
    }
  }
  return out;
}

/**
 * The sheet a matter's row belongs in: the first of the register's sheets (in
 * definition order) whose linked services include the matter's service.
 * `sheets` = [{ key, linkedServices }]. Null when none links it.
 */
export function sheetForMatter(sheets, serviceKey) {
  return (sheets ?? []).find((s) => (s.linkedServices ?? []).includes(serviceKey)) ?? null;
}

/**
 * Last change wins (generic form of the GST sheet's rule): which cells to write.
 *   row: { values, derived } as stored (derived undefined on a new or adopted row)
 *   next: the portal's values now; keys: the derived columns
 * → { set: {key: value|null}, values, derived, changed }
 */
export function mergeMatterRow({ values = {}, derived } = {}, next, keys) {
  const before = derived ?? {};
  const set = {};
  const nextDerived = {};
  for (const k of keys) {
    const now = next[k] ?? null;
    nextDerived[k] = now;
    const was = Object.hasOwn(before, k) ? before[k] ?? null : null;
    // First sync of a row: the portal fills what it knows, but never blanks a cell a person filled.
    if (now !== was && !(now == null && !derived)) set[k] = now;
  }
  const merged = { ...values };
  for (const [k, v] of Object.entries(set)) {
    if (v == null) delete merged[k]; else merged[k] = v;
  }
  const changed = Object.keys(set).some((k) => (values[k] ?? null) !== (set[k] ?? null))
    || keys.some((k) => (before[k] ?? null) !== nextDerived[k]) || !derived;
  return { set, values: merged, derived: nextDerived, changed };
}
