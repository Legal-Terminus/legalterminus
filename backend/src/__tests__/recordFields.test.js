/**
 * Story 48.9 (LT #398, 12 Dec) — values staff record on a task: the four
 * fields of "Filing of TDS Return" (salary / non-salary filing date and PR no.).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkRecordedValues, missingRecordedValues, recordFieldKey, recordedValuesComment, validateRecordFields,
} from '../../../shared/workflows/recordFields.js';
import { deriveMatterRow } from '../services/matterSheet.service.js';
import { applyColumnEdit, resolveSheet } from '../services/worksheetEngine.service.js';
import { recordedValuesSchema } from '../schemas/task.schema.js';
import { validateDefinition } from '../../../shared/workflows/definitionSchema.js';

const filing = {
  stepNumber: 5, title: 'Filing of TDS Return',
  recordFields: [
    { key: 'salary_filing_date', label: 'Salary Filing Date', type: 'date', required: true },
    { key: 'non_salary_filing_date', label: 'Non-Salary Filing Date', type: 'date', required: true },
    { key: 'salary_pr_no', label: 'PR No. of Salary Filing', type: 'text', required: true },
    { key: 'non_salary_pr_no', label: 'PR No. of Non-Salary Filing', type: 'text' },
  ],
};

test('keys come from labels; a task\'s fields are checked when the service is saved', () => {
  assert.equal(recordFieldKey('PR No. of Salary Filing'), 'pr_no_of_salary_filing');
  assert.equal(recordFieldKey('24Q date'), 'f_24q_date');
  assert.deepEqual(validateRecordFields(filing.recordFields, 'step 5'), []);
  assert.deepEqual(validateRecordFields(undefined), []);
  const dup = validateRecordFields([{ key: 'a', label: 'A', type: 'date' }, { key: 'a', label: 'A', type: 'text' }], 'step 5');
  assert.match(dup.join(' '), /two values to record/);
  assert.match(validateRecordFields([{ key: 'a', label: 'A', type: 'number' }]).join(' '), /date or a text/);
  assert.match(validateRecordFields(Array.from({ length: 7 }, (_, i) => ({ key: `k${i}`, label: `K${i}`, type: 'text' }))).join(' '), /at most 6/);
});

test('the required values block completion until entered', () => {
  assert.deepEqual(missingRecordedValues(filing, {}), ['Salary Filing Date', 'Non-Salary Filing Date', 'PR No. of Salary Filing']);
  assert.deepEqual(missingRecordedValues(filing, { recordedValues: { salary_filing_date: '2026-07-20', non_salary_filing_date: '2026-07-21', salary_pr_no: ' 1234 ' } }), []);
  assert.deepEqual(missingRecordedValues(filing, { recordedValues: { salary_pr_no: '   ' } }).includes('PR No. of Salary Filing'), true);
  assert.deepEqual(missingRecordedValues({ stepNumber: 1 }, {}), [], 'a task with no fields never blocks');
});

test('a save: known keys only, real dates, short text, blank removes', () => {
  assert.deepEqual(checkRecordedValues(filing, { salary_filing_date: '2026-07-20', salary_pr_no: ' 123456789012345 ', non_salary_pr_no: '' }),
    { ok: true, set: { salary_filing_date: '2026-07-20', salary_pr_no: '123456789012345', non_salary_pr_no: null } });
  assert.equal(checkRecordedValues(filing, { salary_filing_date: '2026-02-30' }).ok, false);
  assert.equal(checkRecordedValues(filing, { other: 'x' }).ok, false);
  assert.equal(checkRecordedValues(filing, { salary_pr_no: 'x'.repeat(101) }).ok, false);
  assert.equal(checkRecordedValues({ stepNumber: 1 }, { a: 'x' }).ok, false);
  assert.equal(checkRecordedValues(filing, {}).ok, false);
});

test('the history line says what changed', () => {
  assert.equal(recordedValuesComment(filing, { salary_pr_no: '1200' }, { salary_pr_no: '1234', salary_filing_date: '2026-07-20' }),
    'PR No. of Salary Filing: 1234 (was 1200); Salary Filing Date: 2026-07-20');
  assert.equal(recordedValuesComment(filing, { salary_pr_no: '1200' }, { salary_pr_no: null }), 'PR No. of Salary Filing removed (was 1200)');
  assert.equal(recordedValuesComment(filing, { salary_pr_no: '1200' }, { salary_pr_no: '1200' }), '', 'no change → no line');
});

test('a worksheet column filled from a recorded value', () => {
  const fields = [{ key: 'salary_pr_no', type: 'text' }, { key: 'salary_filing_date', type: 'date' }];
  const filledFrom = {
    salary_pr_no: { kind: 'step_value', step: 5, field: 'salary_pr_no' },
    salary_filing_date: { kind: 'step_value', step: 5, field: 'salary_filing_date' },
  };
  const steps = [{ stepNumber: 5, recordedValues: { salary_pr_no: '123456789012345', salary_filing_date: '2026-07-20' } }];
  assert.deepEqual(deriveMatterRow({ fields, task: { id: 'm' }, client: null, steps, filledFrom }),
    { salary_pr_no: '123456789012345', salary_filing_date: '2026-07-20' });
  assert.deepEqual(deriveMatterRow({ fields, task: { id: 'm' }, client: null, steps: [{ stepNumber: 5 }], filledFrom }),
    { salary_pr_no: null, salary_filing_date: null });
});

test('Edit columns keeps a step_value rule with its field, drops one without', () => {
  const cols = (cfg) => applyColumnEdit('tds', {}, cfg).sheets.tds;
  const columns = resolveSheet('tds').columns.map((c) => ({ key: c.key, label: c.label }));
  const out = cols({ columns, filledFrom: {
    salary_pr_no: { kind: 'step_value', step: 5, field: 'salary_pr_no' },
    non_salary_pr_no: { kind: 'step_value', step: 5 },
  } });
  assert.deepEqual(out.filledFrom, { salary_pr_no: { kind: 'step_value', step: 5, field: 'salary_pr_no' } });
});

test('the request shape and the workflow definition accept the fields', () => {
  assert.equal(recordedValuesSchema.safeParse({ values: { salary_pr_no: '1', salary_filing_date: null } }).success, true);
  assert.equal(recordedValuesSchema.safeParse({ values: {} }).success, false);
  assert.equal(recordedValuesSchema.safeParse({ values: { 'Bad Key': '1' } }).success, false);
  const def = { id: 'tds', name: 'TDS', initialStep: 5, steps: [{ ...filing, type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 6 }] }, { stepNumber: 6, title: 'Done', type: 'final' }] };
  const errors = validateDefinition(def);
  assert.deepEqual((Array.isArray(errors) ? errors : errors?.errors ?? []).filter((e) => /record/.test(e)), []);
});
