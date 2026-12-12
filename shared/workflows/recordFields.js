/**
 * Story 48.9 (LT #398, 12 Dec) — values staff RECORD on a task.
 *
 * A workflow task may name up to six values staff enter while doing it — a
 * date ("Salary filing date") or a short text ("PR No. of salary filing",
 * an ARN, an acknowledgement number). A value marked `required` must be
 * entered before the task can be completed, the way a filing date is.
 *
 *   definition  step.recordFields: [{ key, label, type: 'date' | 'text', required? }]
 *   matter      step doc `recordedValues: { [key]: string }` (staff-only)
 *   worksheet   a column "Filled from" `{ kind: 'step_value', step, field: key }`
 *
 * The definition is read when the matter is read, never copied into the
 * matter, so a field added to a service reaches its open matters at once —
 * the same as a filing-date tag. This file is the contract Portal ↔ backend.
 */

export const RECORD_FIELD_TYPES = ['date', 'text'];
export const MAX_RECORD_FIELDS = 6;
export const MAX_RECORDED_TEXT = 100;
export const RECORD_FIELD_KEY = /^[a-z][a-z0-9_]{0,39}$/;

/** 'YYYY-MM-DD' that is a real calendar date. */
export function isRecordDate(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v ?? ''));
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/** A key from a label: "PR No. of Salary Filing" → "pr_no_of_salary_filing". */
export function recordFieldKey(label) {
  const k = String(label ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
  return /^[a-z]/.test(k) ? k : `f_${k}`.slice(0, 40);
}

/** Errors in one task's `recordFields` (definition save). [] when fine. */
export function validateRecordFields(fields, stepTitle = 'A task') {
  if (fields == null) return [];
  if (!Array.isArray(fields)) return [`${stepTitle}: the values to record must be a list.`];
  const errors = [];
  if (fields.length > MAX_RECORD_FIELDS) errors.push(`${stepTitle}: at most ${MAX_RECORD_FIELDS} values to record.`);
  const seen = new Set();
  for (const f of fields) {
    if (!f || !RECORD_FIELD_KEY.test(String(f.key ?? ''))) { errors.push(`${stepTitle}: a value to record has no valid key.`); continue; }
    if (!String(f.label ?? '').trim()) errors.push(`${stepTitle}: name every value to record.`);
    if (!RECORD_FIELD_TYPES.includes(f.type)) errors.push(`${stepTitle}: "${f.label}" must be a date or a text.`);
    if (seen.has(f.key)) errors.push(`${stepTitle}: two values to record are named "${f.label}".`);
    seen.add(f.key);
  }
  return errors;
}

/** The labels of a task's required values not yet entered on its step doc. */
export function missingRecordedValues(stepDef, stepDoc) {
  const values = stepDoc?.recordedValues ?? {};
  return (stepDef?.recordFields ?? [])
    .filter((f) => f.required && !String(values[f.key] ?? '').trim())
    .map((f) => f.label);
}

/**
 * Check a save of recorded values against the task's fields.
 * `input` = { key: string | null } (null or '' removes the value).
 * → { ok: true, set: { key: value | null } } | { ok: false, message }.
 */
export function checkRecordedValues(stepDef, input) {
  const byKey = new Map((stepDef?.recordFields ?? []).map((f) => [f.key, f]));
  if (!byKey.size) return { ok: false, message: 'This task has no values to record.' };
  // Keyed by the DEFINITION's key (never the request's string), in a
  // prototype-free map, so no request value names a property to write.
  const out = new Map();
  for (const [key, raw] of Object.entries(input ?? {})) {
    const f = byKey.get(key);
    if (!f) return { ok: false, message: 'Unknown value for this task.' };
    const v = raw == null ? '' : String(raw).trim();
    if (!v) { out.set(f.key, null); continue; }
    if (f.type === 'date' && !isRecordDate(v)) return { ok: false, message: `Enter ${f.label} as a valid date.` };
    if (f.type === 'text' && v.length > MAX_RECORDED_TEXT) return { ok: false, message: `${f.label} is too long (at most ${MAX_RECORDED_TEXT} characters).` };
    out.set(f.key, v);
  }
  if (!out.size) return { ok: false, message: 'Nothing to save.' };
  return { ok: true, set: Object.fromEntries(out) };
}

/** The history line for a change: "PR No. of Salary Filing: 1234 (was 1200)". */
export function recordedValuesComment(stepDef, before, set) {
  const labelOf = new Map((stepDef?.recordFields ?? []).map((f) => [f.key, f.label]));
  return Object.entries(set)
    .filter(([k, v]) => (before?.[k] ?? null) !== v)
    .map(([k, v]) => {
      const was = before?.[k];
      if (v == null) return `${labelOf.get(k) ?? k} removed${was ? ` (was ${was})` : ''}`;
      return `${labelOf.get(k) ?? k}: ${v}${was ? ` (was ${was})` : ''}`;
    })
    .join('; ');
}
