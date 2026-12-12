/**
 * LT #398 — registers with one row per period (the TDS Sheet): the period, the
 * columns filled from the matter's tasks, the client's details carried
 * forward, and a typed / uploaded row without a period.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { carryForwardValues, deriveMatterRow, derivedFieldsOf } from '../services/matterSheet.service.js';
import { applyColumnEdit, bookFields, resolveSheet, sheetRecordKey, withDefaultPeriod } from '../services/worksheetEngine.service.js';

const fields = bookFields('tds');
const filledFrom = {
  tds_data_received: { kind: 'step_done', step: 2 },
  excel_prepared: { kind: 'step_done', step: 3 },
  salary_filing_date: { kind: 'step_filing_date', step: 5 },
};
const steps = [
  { stepNumber: 2, status: 'completed' },
  { stepNumber: 3, status: 'active' },
  { stepNumber: 5, status: 'active', filingDate: { date: '2026-10-28' } },
];

test('a TDS matter\'s row: its quarter, and the columns its tasks fill', () => {
  const row = deriveMatterRow({
    fields, task: { id: 't1', organisation: 'ABC LTD' }, client: { name: 'Asha' },
    period: { title: 'Q2 2026-27' }, steps, filledFrom,
  });
  assert.equal(row.period, 'Q2 2026-27');
  assert.equal(row.company_name, 'ABC LTD');
  assert.equal(row.tds_data_received, 'Yes');
  assert.equal(row.excel_prepared, 'No');
  assert.equal(row.salary_filing_date, '2026-10-28');
  // Columns nobody filled from a task stay for people.
  assert.equal(Object.hasOwn(row, 'salary_pr_no'), false);
  assert.ok(derivedFieldsOf(fields, filledFrom).includes('excel_prepared'));
  assert.equal(derivedFieldsOf(fields).includes('excel_prepared'), false);
});

test('a new quarter\'s row starts with the client\'s details from the last one — never the quarter\'s work', () => {
  const previous = { tan: 'BBNO00252A', user_id: 'OLIC', traces_password: 'x', assigned_to: 'u-ajay', salary_pr_no: '123456789012345', period: 'Q1 2026-27' };
  const out = carryForwardValues(fields, previous, { company_name: 'ABC LTD', period: 'Q2 2026-27' });
  assert.deepEqual(out, { tan: 'BBNO00252A', user_id: 'OLIC', traces_password: 'x', assigned_to: 'u-ajay' });
  // A value the new row already has is never overwritten.
  assert.deepEqual(carryForwardValues(fields, previous, { tan: 'NEW0000000' }).tan, undefined);
});

test('a row without a Return Period is the quarter being filed now; one key per TAN per quarter', () => {
  const sheet = resolveSheet('tds');
  const v = withDefaultPeriod(sheet, { tan: 'abc' }, new Date('2026-11-15T06:00:00Z'));
  assert.equal(v.period, 'Q2 2026-27');
  assert.equal(sheetRecordKey(sheet, v), 'ABC|Q22026-27');
  assert.equal(withDefaultPeriod(sheet, { tan: 'abc', period: 'Q1 2026-27' }).period, 'Q1 2026-27');
  assert.equal(withDefaultPeriod(resolveSheet('udyam'), { udyam_no: 'U1' }).period, undefined);
});

test('"Filled from" is saved with the columns, and only for columns that can take it', () => {
  const columns = resolveSheet('tds').columns.map((c) => ({ key: c.key, label: c.label }));
  const next = applyColumnEdit('tds', {}, { columns, filledFrom: { ...filledFrom, assigned_to: { kind: 'step_done', step: 1 }, period: { kind: 'step_done', step: 1 } } });
  assert.deepEqual(next.sheets.tds.filledFrom, filledFrom);
  assert.deepEqual(resolveSheet('tds', next).filledFrom, filledFrom);
  assert.throws(() => applyColumnEdit('tds', {}, { columns, filledFrom: { tan: { kind: 'step_filing_date', step: 5 } } }), /not a date column/);
  // Saving columns without it keeps it.
  assert.deepEqual(applyColumnEdit('tds', next, { columns }).sheets.tds.filledFrom, filledFrom);
});
