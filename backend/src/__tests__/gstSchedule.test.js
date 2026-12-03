/** LT #383 / #385 / #386 — one GST schedule, back periods, auto-approval. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { backPeriods, isApprovedGstMatter, runId } from '../services/gstSchedule.service.js';

const keys = ['gst-returns', 'gst-returns-quarterly'];

test('#385 monthly: from July to the month being filed now (November, on 3 Dec), oldest first', () => {
  const p = backPeriods('monthly', '2026-07', '2026-12-03');
  assert.deepEqual(p.map((x) => x.key), ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
  assert.deepEqual(p.map((x) => x.title), ['July 2026', 'August 2026', 'September 2026', 'October 2026', 'November 2026']);
  // Each carries the month its statutory due dates are computed from.
  assert.equal(p[0].month, '2026-07');
  assert.equal(p[0].frequency, 'monthly');
});

test('#385 monthly: across a year end, no month skipped', () => {
  const p = backPeriods('monthly', '2025-11', '2026-02-10');
  assert.deepEqual(p.map((x) => x.key), ['2025-11', '2025-12', '2026-01']);
});

test('#385 quarterly: from Q4 2025-26 to the quarter being filed now (Q2 2026-27, on 3 Dec)', () => {
  const p = backPeriods('quarterly', '2025-26-Q4', '2026-12-03');
  assert.deepEqual(p.map((x) => x.key), ['2025-26-Q4', '2026-27-Q1', '2026-27-Q2']);
  assert.deepEqual(p.map((x) => x.month), ['2026-03', '2026-06', '2026-09']);
});

test('#385: the current period alone is one matter; a period not offered is refused', () => {
  assert.deepEqual(backPeriods('monthly', '2026-11', '2026-12-03').map((x) => x.key), ['2026-11']);
  assert.equal(backPeriods('monthly', '2026-12', '2026-12-03'), null); // not ended yet
  assert.equal(backPeriods('monthly', '2020-01', '2026-12-03'), null); // further back than offered
  assert.equal(backPeriods('quarterly', '2026-07', '2026-12-03'), null); // a month for a quarterly client
});

test('#383: an approved GST matter is one that left the approval queue', () => {
  assert.equal(isApprovedGstMatter({ serviceKey: 'gst-returns', status: 'active' }, keys), true);
  assert.equal(isApprovedGstMatter({ serviceKey: 'gst-returns', status: 'completed' }, keys), true);
  assert.equal(isApprovedGstMatter({ filingPeriod: { title: 'October 2026' }, serviceKey: 'x', status: 'active' }, keys), true);
  assert.equal(isApprovedGstMatter({ serviceKey: 'gst-returns', status: 'pending_admin_approval' }, keys), false);
  assert.equal(isApprovedGstMatter({ serviceKey: 'gst-returns', status: 'rejected' }, keys), false);
  assert.equal(isApprovedGstMatter({ serviceKey: 'trademark', status: 'active' }, keys), false);
});

test('#385: a back period is claimed under the same id the GST schedule uses', () => {
  assert.equal(runId('C1', '2026-10'), 'C1__2026-10');
  const sweep = fs.readFileSync(new URL('../services/gstReturns.service.js', import.meta.url), 'utf8');
  assert.match(sweep, /doc\(`\$\{client\.uid\}__\$\{period\.key\}`\)/);
});

test('#386: the recurring-matter sweep never copies a GST return matter (source check)', () => {
  const src = fs.readFileSync(new URL('../controllers/tasks.controller.js', import.meta.url), 'utf8');
  assert.equal((src.match(/&& !isGstReturnMatter\(t, gstKeys\)\)/g) ?? []).length, 2);
  // "Repeats" on a GST matter switches the client's schedule on instead.
  assert.match(src, /recurrenceFields\(gstRepeat \? null : \(recurrence \?\? null\), now\)/);
  assert.match(src, /await setClientGstFrequency\(clientUid, gstRepeat, db\)/);
});

test('#383: auto-approval is set only on the request object, never from the body', () => {
  const src = fs.readFileSync(new URL('../controllers/tasks.controller.js', import.meta.url), 'utf8');
  assert.match(src, /req\.gstAutoApprove === true/);
  assert.doesNotMatch(fs.readFileSync(new URL('../schemas/task.schema.js', import.meta.url), 'utf8'), /gstAutoApprove/);
});
