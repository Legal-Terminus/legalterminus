/**
 * LT #403 — which recurring matters get the data reminder, and when.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { firstTaskNumber, needsReminder } from '../services/recurringReminders.service.js';
import { catalogFamily, gstFamily } from '../services/recurringFamilies.service.js';

const gst = gstFamily(['gst-returns'], { reminderDay: 5 });
const tds = catalogFamily({ key: 'tds-return', displayName: 'TDS Return', recurring: { frequency: 'quarterly', reminderDay: 5 } });
const novMatter = { status: 'active', currentStepNumber: 2, filingPeriod: { frequency: 'monthly', key: '2026-11', month: '2026-11', title: 'November 2026' } };
const base = { family: gst, frequency: 'monthly', firstTask: 2, clientSent: false };

test('monthly: on the 5th of the month the matter opened, when its data has not come', () => {
  assert.equal(needsReminder({ ...base, task: novMatter, today: '2026-12-05' }), true);
  assert.equal(needsReminder({ ...base, task: novMatter, today: '2026-12-04' }), false, 'not before the day');
  assert.equal(needsReminder({ ...base, task: novMatter, today: '2026-12-17' }), true, 'a later run that month still sends it once');
  assert.equal(needsReminder({ ...base, task: novMatter, today: '2027-01-05' }), false, 'never for an older period');
});

test('quarterly: Q1 opens on 1 July, so its reminder goes on 5 July (owner, 6 Dec)', () => {
  const q1 = { status: 'active', currentStepNumber: 1, filingPeriod: { frequency: 'quarterly', key: '2026-27-Q1', month: '2026-06', title: 'Q1 2026-27' } };
  const args = { family: tds, frequency: 'quarterly', firstTask: 1, clientSent: false, task: q1 };
  assert.equal(needsReminder({ ...args, today: '2026-07-05' }), true);
  assert.equal(needsReminder({ ...args, today: '2026-04-05' }), false);
  assert.equal(needsReminder({ ...args, today: '2026-08-05' }), true, 'still the period being filed in August');
  assert.equal(needsReminder({ ...args, today: '2026-10-05' }), false, 'Q2 is being filed by then');
});

test('only while the data is pending: first task, no client document, open, not reminded', () => {
  assert.equal(needsReminder({ ...base, task: { ...novMatter, currentStepNumber: 3 }, today: '2026-12-05' }), false);
  assert.equal(needsReminder({ ...base, clientSent: true, task: novMatter, today: '2026-12-05' }), false);
  assert.equal(needsReminder({ ...base, task: { ...novMatter, status: 'completed' }, today: '2026-12-05' }), false);
  assert.equal(needsReminder({ ...base, task: { ...novMatter, status: 'pending_admin_approval' }, today: '2026-12-05' }), true);
  // An auto-approved matter that nobody has started yet is 'pending' — it is reminded too.
  assert.equal(needsReminder({ ...base, task: { ...novMatter, status: 'pending' }, today: '2026-12-05' }), true);
  assert.equal(needsReminder({ ...base, family: gstFamily(['gst-returns']), task: novMatter, today: '2026-12-05' }), false, 'no reminder day set → none');
});

test('the first task skips a payment gate and follows the service\'s order, not the step numbers', () => {
  const def = [{ stepNumber: 7, type: 'payment_gate' }, { stepNumber: 2, type: 'step' }, { stepNumber: 1, type: 'step' }];
  assert.equal(firstTaskNumber([{ stepNumber: 1 }, { stepNumber: 2 }, { stepNumber: 7 }], def), 2);
  assert.equal(firstTaskNumber([{ stepNumber: 1 }, { stepNumber: 2 }], null), 1);
});

// LT #403 (12 Dec): "N days after the matter opens" instead of a day of the month.
test('days after: opened 1 Dec 00:10 IST + 5 days → 6 Dec, for any period, up to a week late', async () => {
  const { reminderDueDate, CATCH_UP_DAYS } = await import('../services/recurringReminders.service.js');
  const after = gstFamily(['gst-returns'], { reminderAfterDays: 5 });
  assert.equal(after.reminderDay, null);
  // 30 Nov 18:40 UTC is 1 Dec 00:10 in India: the India date counts.
  const opened = { ...novMatter, createdAt: '2026-11-30T18:40:00.000Z' };
  assert.equal(reminderDueDate(opened, 5), '2026-12-06');
  const args = { ...base, family: after, task: opened };
  assert.equal(needsReminder({ ...args, today: '2026-12-05' }), false, 'not before');
  assert.equal(needsReminder({ ...args, today: '2026-12-06' }), true);
  assert.equal(needsReminder({ ...args, today: `2026-12-${String(6 + CATCH_UP_DAYS).padStart(2, '0')}` }), true, 'a missed sweep catches up');
  assert.equal(needsReminder({ ...args, today: '2026-12-14' }), false, 'switching it on never mails old matters');
  // A back period opened late is reminded from the day it opened.
  const back = { ...opened, filingPeriod: { frequency: 'monthly', key: '2026-08', month: '2026-08', title: 'August 2026' }, createdAt: '2026-12-10T05:00:00Z' };
  assert.equal(needsReminder({ ...args, task: back, today: '2026-12-15' }), true);
  // A Firestore Timestamp works as well as an ISO string; no date → never.
  assert.equal(reminderDueDate({ createdAt: { toDate: () => new Date('2026-12-01T06:00:00Z') } }, 5), '2026-12-06');
  assert.equal(needsReminder({ ...args, task: { ...novMatter }, today: '2026-12-06' }), false);
  // The data-pending rules still apply.
  assert.equal(needsReminder({ ...args, clientSent: true, today: '2026-12-06' }), false);
  assert.equal(needsReminder({ ...args, task: { ...opened, currentStepNumber: 3 }, today: '2026-12-06' }), false);
});

test('reminder settings: one or the other; days after wins on an older doc', async () => {
  const { reminderRule, reminderWhen } = await import('../services/recurringFamilies.service.js');
  assert.deepEqual(reminderRule({ reminderDay: 5 }), { reminderDay: 5, reminderAfterDays: null });
  assert.deepEqual(reminderRule({ reminderDay: 5, reminderAfterDays: 3 }), { reminderDay: null, reminderAfterDays: 3 });
  assert.deepEqual(reminderRule({ reminderAfterDays: 40 }), { reminderDay: null, reminderAfterDays: null });
  assert.equal(reminderWhen({ reminderAfterDays: 5 }), '5 days after the matter opens');
  assert.equal(reminderWhen({ reminderDay: 5 }), 'on day 5');
  const { serviceRecurringSchema } = await import('../schemas/content.schema.js');
  assert.equal(serviceRecurringSchema.safeParse({ frequency: 'monthly', reminderAfterDays: 5 }).success, true);
  assert.equal(serviceRecurringSchema.safeParse({ frequency: 'monthly', reminderDay: 5, reminderAfterDays: 5 }).success, false);
  assert.equal(serviceRecurringSchema.safeParse({ frequency: 'monthly', reminderAfterDays: 0 }).success, false);
});
