/**
 * Recurring services (LT #398–#403): the rules every family runs on, GST
 * included. These replace four source-text checks of the old GST-only code
 * (gstFirstEmail, gstQuarterlyEverywhere, gstSchedule) with the same
 * guarantees tested on behaviour. GST's output as a whole is checked unchanged
 * by scripts/gst-golden (before and after on QA; the files must be identical).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  catalogFamily, familyOfTask, gstFamily, isRecurringTask, requestTemplateKey, subscriptionOf, filingTagsOf,
} from '../services/recurringFamilies.service.js';
import { firstEmailOf } from '../services/recurringMatters.service.js';
import { runId as gstScheduleRunId } from '../services/gstSchedule.service.js';

const LINKED = ['gst-returns', 'gst-returns-quarterly'];
const gst = gstFamily(LINKED);
const tds = catalogFamily({ key: 'tds-return', displayName: 'TDS Return Filing', recurring: { frequency: 'quarterly', filingStep: 5, reminderDay: 5, dueKeys: ['tds_return_q'] } });
const pf = catalogFamily({ key: 'pf-esi', displayName: 'PF & ESI Return', recurring: { frequency: 'monthly', filingStep: 4 } });
const families = [gst, tds, pf];

test('#385: a period is claimed under one id — the GST schedule\'s — by the sweep and by back periods alike', () => {
  // Both the sweep (openFamilyMatter) and back periods (createGstBackPeriods) call family.runId.
  assert.equal(gst.runId('C1', { key: '2026-10' }), 'C1__2026-10');
  assert.equal(gst.runId('C1', { key: '2026-10' }), gstScheduleRunId('C1', '2026-10'));
  // Another service never shares GST's ids.
  assert.equal(tds.runId('C1', { key: '2026-27-Q2' }), 'C1__tds-return__2026-27-Q2');
});

test('#386: the #167 copy sweep never copies a recurring matter (GST or another service)', () => {
  // The #167 sweep and due list keep only matters for which isRecurringTask is false.
  assert.equal(isRecurringTask({ serviceKey: 'gst-returns', recurrence: 'monthly' }, families), true);
  assert.equal(isRecurringTask({ serviceKey: 'other', filingPeriod: { title: 'October 2026', key: '2026-10' } }, families), true);
  assert.equal(isRecurringTask({ serviceKey: 'tds-return', recurrence: 'quarterly' }, families), true);
  assert.equal(isRecurringTask({ serviceKey: 'company-incorporation', recurrence: 'monthly' }, families), false);
});

test('a matter belongs to exactly one family; a period naming another service is never GST\'s', () => {
  assert.equal(familyOfTask({ serviceKey: 'gst-returns-quarterly' }, families).id, 'gst');
  assert.equal(familyOfTask({ serviceKey: 'x', filingPeriod: { title: 'Q2 2026-27', family: 'tds-return' } }, families).id, 'tds-return');
  assert.equal(familyOfTask({ serviceKey: 'gst-returns', filingPeriod: { title: 'Q2 2026-27', family: 'tds-return' } }, families).id, 'tds-return');
  assert.equal(familyOfTask({ serviceKey: 'x', filingPeriod: { title: 'October 2026' } }, families).id, 'gst');
  assert.equal(familyOfTask({ serviceKey: 'x' }, families), null);
});

test('creation freezes the frequency: "Repeats" picked, else the matter\'s own, else the client\'s setting; a fixed service keeps its own', () => {
  // GST (#219): Repeats says it; a copy carries its source's (`gstFrequency`); else the client's setting.
  assert.equal(gst.frequencyOf({ serviceKey: 'gst-returns', recurrence: 'quarterly' }, null), 'quarterly');
  assert.equal(gst.frequencyOf({ serviceKey: 'gst-returns', gstFrequency: 'quarterly' }, { gstReturnFrequency: 'monthly' }), 'quarterly');
  assert.equal(gst.frequencyOf({ serviceKey: 'gst-returns' }, { gstReturnFrequency: 'quarterly' }), 'quarterly');
  assert.equal(gst.frequencyOf({ serviceKey: 'gst-returns' }, null), 'monthly');
  // A quarterly-only service is quarterly whatever is picked.
  assert.equal(tds.frequencyOf({ serviceKey: 'tds-return', recurrence: 'monthly' }, null), 'quarterly');
  assert.equal(tds.frequencyOf({ serviceKey: 'tds-return', filingPeriod: { frequency: 'quarterly', title: 'Q1' } }, null), 'quarterly');
});

test('"Repeats" switches the client\'s schedule on: each service reads its own setting', () => {
  assert.deepEqual(subscriptionOf({ gstReturnFrequency: 'monthly', gstReturnFrequencySetAt: '2026-11-01' }, gst), { frequency: 'monthly', setAt: '2026-11-01' });
  assert.equal(subscriptionOf({ gstReturnFrequency: null }, gst), null);
  const client = { recurring: { 'tds-return': { frequency: 'quarterly', setAt: '2026-12-01', active: true }, 'pf-esi': { active: false } } };
  assert.deepEqual(subscriptionOf(client, tds), { frequency: 'quarterly', setAt: '2026-12-01' });
  assert.equal(subscriptionOf(client, pf), null);
  // GST's setting never switches another service on, nor the other way round.
  assert.equal(subscriptionOf({ gstReturnFrequency: 'monthly' }, tds), null);
  assert.equal(subscriptionOf(client, gst), null);
});

test('a hand-opened recurring matter\'s first email is its service\'s data-request email (one email, not two)', () => {
  const client = { name: 'Asha', organisation: 'ABC PRIVATE LIMITED', gstReturnFrequency: 'quarterly' };
  const g = firstEmailOf({ serviceKey: 'gst-returns', createdAt: '2026-10-05T06:00:00.000Z' }, client, gst);
  assert.equal(g.templateKey, 'gst_return_quarterly');
  assert.equal(g.period.title, 'Q2 2026-27');
  assert.equal(g.client.organisation, 'ABC PRIVATE LIMITED');
  const t = firstEmailOf({ serviceKey: 'tds-return', organisation: 'XYZ LLP', createdAt: '2026-10-05T06:00:00.000Z' }, client, tds);
  assert.equal(t.templateKey, requestTemplateKey('tds-return'));
  assert.equal(t.client.organisation, 'XYZ LLP');
  // No company to name → no first email (the "matter created" email goes instead).
  assert.equal(firstEmailOf({ serviceKey: 'gst-returns', createdAt: '2026-10-05T06:00:00.000Z' }, {}, gst), null);
});

test('#383 per service, per client: an approved GST matter does not approve a TDS matter', () => {
  assert.equal(gst.isApprovedMatter({ serviceKey: 'gst-returns', status: 'active' }), true);
  assert.equal(gst.isApprovedMatter({ serviceKey: 'gst-returns', status: 'pending_admin_approval' }), false);
  assert.equal(tds.isApprovedMatter({ serviceKey: 'gst-returns', status: 'active' }), false);
  assert.equal(tds.isApprovedMatter({ serviceKey: 'tds-return', status: 'completed' }), true);
  assert.equal(tds.isApprovedMatter({ serviceKey: 'tds-return', status: 'rejected' }), false);
});

test('the filing task: GST finds GSTR-1 / GSTR-3B by title; another service uses the task it names', () => {
  const steps = [
    { stepNumber: 1, title: 'Collect data from client' },
    { stepNumber: 5, title: 'GSTR 1 FILED' },
    { stepNumber: 10, title: 'Proceed towards GSTR 3B Filing' },
  ];
  assert.deepEqual(gst.filingSteps(steps).map((f) => [f.form, f.step.stepNumber]), [['GSTR-1', 5], ['GSTR-3B', 10]]);
  assert.deepEqual(tds.filingSteps(steps).map((f) => [f.form, f.step.stepNumber]), [['Filing', 5]]);
  assert.deepEqual(catalogFamily({ key: 'k', recurring: { frequency: 'monthly' } }).filingSteps(steps), []);
});

test('#400 (8 Dec): several filing-date tags on one service, each on its own task', () => {
  const steps = [
    { stepNumber: 45, title: 'Monthly Data Request' },
    { stepNumber: 41, title: 'Challan Generation & Sharing' },
    { stepNumber: 44, title: 'Acknowledgement Sharing', type: 'final' },
  ];
  const epf = catalogFamily({ key: 'epf', recurring: { frequency: 'monthly', filingSteps: [{ step: 41, label: 'Challan' }, { step: 44, label: 'Acknowledgement' }] } });
  assert.deepEqual(epf.filingSteps(steps).map((f) => [f.form, f.step.stepNumber]), [['Challan', 41], ['Acknowledgement', 44]]);
  // A task the workflow no longer has is skipped; duplicates and blanks are cleaned.
  assert.deepEqual(filingTagsOf({ filingSteps: [{ step: 41, label: ' ' }, { step: 41, label: 'Again' }, { step: 'x' }] }), [{ step: 41, label: 'Filing' }]);
  assert.deepEqual(catalogFamily({ key: 'e', recurring: { frequency: 'monthly', filingSteps: [{ step: 99, label: 'Gone' }] } }).filingSteps(steps), []);
  // The list wins over an older single filingStep.
  assert.deepEqual(filingTagsOf({ filingStep: 5, filingSteps: [{ step: 44, label: 'Ack' }] }), [{ step: 44, label: 'Ack' }]);
  assert.deepEqual(filingTagsOf({ filingStep: 5 }), [{ step: 5, label: 'Filing' }]);
});
