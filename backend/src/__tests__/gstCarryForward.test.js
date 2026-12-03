/** LT #387 — GST User ID, password and constitution carried to later periods. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { periodRank, carryForwardFor, laterRows } from '../services/gstReturnSheet.service.js';
import { splitSecretValues } from '../services/worksheetSecrets.service.js';

test('periods order months and quarters together, by their last month', () => {
  assert.ok(periodRank('September 2026') < periodRank('October 2026'));
  assert.ok(periodRank('December 2026') < periodRank('January 2027'));
  assert.equal(periodRank('Q2 2026-27'), periodRank('September 2026'));
  assert.equal(periodRank('Q3 2026-27'), periodRank('December 2026'));
  assert.equal(periodRank('Q4 2026-27'), periodRank('March 2027'));
  assert.equal(periodRank('Q1 2026-27'), periodRank('June 2026'));
  assert.equal(periodRank(''), null);
  assert.equal(periodRank('Sometime'), null);
});

const rows = [
  { values: { period: 'August 2026', gst_user_id: 'old-id', constitution: 'Partnership' }, secrets: { gst_password: { v: 0, plain: 'old' } } },
  { values: { period: 'October 2026', gst_user_id: 'acme_gst' } },
  { values: { period: 'September 2026', constitution: 'LLP' }, secrets: { gst_password: { v: 0, plain: 'S3cret!' } } },
  { values: { period: 'December 2026', gst_user_id: 'future-id' } },
];

test('a new row takes each detail from the latest EARLIER row that has it', () => {
  const c = carryForwardFor(periodRank('November 2026'), rows);
  assert.deepEqual(c.values, { gst_user_id: 'acme_gst', constitution: 'LLP' });
  assert.equal(c.secretFrom.secrets.gst_password.plain, 'S3cret!');
});

test('a new row for the earliest period takes nothing; a later row never feeds an earlier one', () => {
  const c = carryForwardFor(periodRank('July 2026'), rows);
  assert.deepEqual(c.values, {});
  assert.equal(c.secretFrom, null);
});

test('a pre-#279 password kept in values is carried too', () => {
  const c = carryForwardFor(periodRank('November 2026'), [{ values: { period: 'October 2026', gst_password: 'legacy' } }]);
  assert.equal(c.secretFrom.values.gst_password, 'legacy');
});

test('an edit reaches the rows of LATER periods only', () => {
  const later = laterRows(periodRank('September 2026'), rows.map((r) => ({ data: r })));
  assert.deepEqual(later.map((x) => x.data.values.period), ['October 2026', 'December 2026']);
  assert.deepEqual(laterRows(null, rows), []);
});

test('a password sent blank asks for removal; an untouched (absent) one does not', () => {
  assert.deepEqual(splitSecretValues('gst_return', { gst_password: '' }).cleared, ['gst_password']);
  assert.deepEqual(splitSecretValues('gst_return', { gst_password: '   ' }).cleared, ['gst_password']);
  assert.deepEqual(splitSecretValues('gst_return', { gst_user_id: 'x' }).cleared, []);
  const typed = splitSecretValues('gst_return', { gst_password: 'new-pass' });
  assert.deepEqual(typed.cleared, []);
  assert.equal(typed.secrets.gst_password, 'new-pass');
});
