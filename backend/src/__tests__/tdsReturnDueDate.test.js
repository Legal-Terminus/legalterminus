/** LT #398 — quarterly TDS returns: last day of the month after the quarter; Q4 on 31 May. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveStatutoryDate, validateCalendarEntry } from '../../../shared/workflows/statutoryCalendar.js';

test('TDS return due dates: 31 Jul, 31 Oct, 31 Jan, and 31 May for Q4', () => {
  assert.equal(resolveStatutoryDate('tds_return_q', { month: '2026-06' }), '2026-07-31');
  assert.equal(resolveStatutoryDate('tds_return_q', { month: '2026-09' }), '2026-10-31');
  assert.equal(resolveStatutoryDate('tds_return_q', { month: '2026-12' }), '2027-01-31');
  assert.equal(resolveStatutoryDate('tds_return_q', { month: '2027-03' }), '2027-05-31');
});

test('a firm can extend one quarter (a dated override) without changing the rule', () => {
  const overrides = { tds_return_q: { periods: { '2026-09': { kind: 'fixed_date', date: '2026-11-15' } } } };
  assert.equal(resolveStatutoryDate('tds_return_q', { month: '2026-09', overrides, periodKey: '2026-09' }), '2026-11-15');
  assert.equal(resolveStatutoryDate('tds_return_q', { month: '2026-12', overrides, periodKey: '2026-12' }), '2027-01-31');
});

test('month_end_after is validated', () => {
  assert.equal(validateCalendarEntry({ kind: 'month_end_after', monthsAfter: 1 }), null);
  assert.match(validateCalendarEntry({ kind: 'month_end_after', monthsAfter: 13 }), /0 to 12/);
  assert.match(validateCalendarEntry({ kind: 'month_end_after', monthsAfter: 1, monthsAfterFor: { 3: 2 } }), /01–12/);
});
