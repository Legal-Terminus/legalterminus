/** LT #398–#402 — recurring email fill-ins, the firm's default wording, per-frequency templates, TDS payment dates. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { recurringPeriodVars } from '../../../shared/workflows/recurringPeriodVars.js';
import { duePeriod } from '../../../shared/workflows/gstReturns.js';
import { resolveStatutoryDate, validateCalendarEntry, presentCalendar } from '../../../shared/workflows/statutoryCalendar.js';
import {
  catalogFamily, recurringTemplateDefault, requestTemplateKey, reminderTemplateKey, RECURRING_PLACEHOLDERS,
} from '../services/recurringFamilies.service.js';
import { RECURRING_TEMPLATE_DEFAULTS } from '../services/recurringTemplateDefaults.js';
import { fillTemplate } from '../services/emailTemplates.service.js';

test('quarterly fill-ins: quarter name, range and FY (Q1 and Q4)', () => {
  assert.deepEqual(recurringPeriodVars(duePeriod('quarterly', '2026-07-01')), {
    quarterName: '1st QUARTER', periodRange: 'APR 2026 TO JUN 2026', financialYear: '2026-27', monthName: '',
  });
  assert.deepEqual(recurringPeriodVars(duePeriod('quarterly', '2027-04-01')), {
    quarterName: '4th QUARTER', periodRange: 'JAN 2027 TO MAR 2027', financialYear: '2026-27', monthName: '',
  });
  assert.equal(recurringPeriodVars(duePeriod('quarterly', '2026-10-01')).quarterName, '2nd QUARTER');
  assert.equal(recurringPeriodVars(duePeriod('quarterly', '2027-01-15')).periodRange, 'OCT 2026 TO DEC 2026');
});

test('monthly fill-ins: month name, range and FY (March belongs to the FY that started the April before)', () => {
  assert.deepEqual(recurringPeriodVars(duePeriod('monthly', '2026-12-01')), {
    quarterName: '', periodRange: 'NOVEMBER 2026', financialYear: '2026-27', monthName: 'November 2026',
  });
  assert.equal(recurringPeriodVars(duePeriod('monthly', '2027-04-01')).financialYear, '2026-27');
  assert.equal(recurringPeriodVars(duePeriod('monthly', '2027-05-01')).financialYear, '2027-28');
  assert.deepEqual(recurringPeriodVars(null), { quarterName: '', periodRange: '', financialYear: '', monthName: '' });
});

test('#398: TDS Return Filing ships the firm\'s subject and body (FY for "TY")', () => {
  const svc = { key: 'tds-return-filing', recurring: { frequency: 'quarterly' } };
  const t = recurringTemplateDefault(svc, 'request');
  const vars = { companyName: 'ABC PVT LTD', ...recurringPeriodVars(duePeriod('quarterly', '2026-07-01')), dueDate: '31st July 2026' };
  assert.equal(fillTemplate(t.subject, vars), 'ABC PVT LTD_E-TDS RETURN FOR 1st QUARTER (APR 2026 TO JUN 2026) for the FY 2026-27');
  const body = fillTemplate(t.body, vars);
  assert.match(body, /In order to file E-TDS Return for 1st QUARTER \(APR 2026 TO JUN 2026\), we request/);
  assert.match(body, /- TDS Challan Copies of Salary & Non Salary for 1st QUARTER \(APR 2026 TO JUN 2026\)/);
  assert.match(body, /last date of filing E-TDS return for the 1st QUARTER is 31st July 2026 and accordingly/);
  assert.match(body, /reply-all button\.\n\n— The Legal Terminus Team$/);
  // No reminder wording given: the generic reminder.
  assert.match(recurringTemplateDefault(svc, 'reminder').subject, /^Reminder: /);
});

test('#400–#402: EPF / ESI / EPF & ESI share #400\'s wording with a GST-style subject; TDS Payment stays generic', () => {
  for (const key of ['e2e-svc-1791042769236', 'e2e-svc-1791035489519', 'e2e-svc-1790956429909']) {
    const svc = { key, recurring: { frequency: 'monthly' } };
    const vars = { companyName: 'ABC', serviceName: 'EPF Return Filing', periodTitle: 'November 2026', ...recurringPeriodVars(duePeriod('monthly', '2026-12-01')) };
    const req = recurringTemplateDefault(svc, 'request');
    assert.equal(fillTemplate(req.subject, vars), 'ABC - EPF Return Filing - November 2026');
    assert.match(fillTemplate(req.body, vars), /EPF & ESI return for the month of November 2026, we request/);
    assert.match(fillTemplate(recurringTemplateDefault(svc, 'reminder').body, vars), /pending EPF & ESI return data for the month of November 2026\./);
  }
  assert.equal(RECURRING_TEMPLATE_DEFAULTS['tds-payment'], undefined);
  const generic = recurringTemplateDefault({ key: 'tds-payment', recurring: { frequency: 'monthly' } }, 'request');
  assert.match(generic.body, /In order to complete \{\{serviceName\}\}/);
});

test('a service\'s own templates still win over the shipped wording', () => {
  const svc = { key: 'tds-return-filing', recurring: { frequency: 'quarterly', templates: { request: { subject: 'Own', body: 'Own body' } } } };
  assert.deepEqual(recurringTemplateDefault(svc, 'request'), { subject: 'Own', body: 'Own body' });
});

test('the new fill-ins are offered as placeholders', () => {
  for (const p of ['quarterName', 'periodRange', 'financialYear', 'monthName', 'dueDate']) assert.ok(RECURRING_PLACEHOLDERS.includes(p), p);
});

test('a client-chosen frequency has a request and a reminder per frequency; a fixed one keeps one each', () => {
  const perClient = catalogFamily({ key: 'svc-x', displayName: 'X', recurring: { frequency: 'client', reminderDay: 5 } });
  assert.equal(perClient.templateKey('monthly'), 'recurring__svc-x__request_monthly');
  assert.equal(perClient.templateKey('quarterly'), 'recurring__svc-x__request_quarterly');
  assert.equal(perClient.reminderTemplateKey('monthly'), 'recurring__svc-x__reminder_monthly');
  assert.equal(perClient.reminderTemplateKey('quarterly'), 'recurring__svc-x__reminder_quarterly');
  const fixed = catalogFamily({ key: 'tds-return-filing', recurring: { frequency: 'quarterly' } });
  assert.equal(fixed.templateKey('quarterly'), 'recurring__tds-return-filing__request');
  assert.equal(fixed.reminderTemplateKey('quarterly'), 'recurring__tds-return-filing__reminder');
  assert.equal(requestTemplateKey('a'), 'recurring__a__request');
  assert.equal(reminderTemplateKey('a', 'quarterly'), 'recurring__a__reminder_quarterly');
});

test('#399: TDS payment is due on the 7th, except March\'s, due 30 April', () => {
  assert.equal(resolveStatutoryDate('tds_payment', { month: '2026-11' }), '2026-12-07');
  assert.equal(resolveStatutoryDate('tds_payment', { month: '2026-12' }), '2027-01-07');
  assert.equal(resolveStatutoryDate('tds_payment', { month: '2027-03' }), '2027-04-30');
  assert.equal(resolveStatutoryDate('tds_payment', { month: '2027-04' }), '2027-05-07');
  // A firm changing the usual day keeps the March exception.
  const overrides = { tds_payment: { entry: { kind: 'day_of_month', day: 10 } } };
  assert.equal(resolveStatutoryDate('tds_payment', { month: '2026-11', overrides }), '2026-12-10');
  assert.equal(resolveStatutoryDate('tds_payment', { month: '2027-03', overrides }), '2027-04-30');
  const row = presentCalendar({ month: '2027-03' }).find((r) => r.key === 'tds_payment');
  assert.deepEqual(row.dayFor, { '03': 30 });
  assert.equal(row.resolved, '2027-04-30');
});

test('dayFor is validated: a month 01–12 and a day the following month has', () => {
  assert.equal(validateCalendarEntry({ kind: 'day_of_month', day: 7, dayFor: { '03': 30 } }), null);
  assert.match(validateCalendarEntry({ kind: 'day_of_month', day: 7, dayFor: { '03': 31 } }), /1 to 30/); // no 31 April
  assert.equal(validateCalendarEntry({ kind: 'day_of_month', day: 7, dayFor: { '12': 31 } }), null); // 31 January
  assert.match(validateCalendarEntry({ kind: 'day_of_month', day: 7, dayFor: { '01': 29 } }), /1 to 28/); // February
  assert.match(validateCalendarEntry({ kind: 'day_of_month', day: 7, dayFor: { 3: 30 } }), /01–12/);
  assert.match(validateCalendarEntry({ kind: 'day_of_month', day: 7, dayFor: { '03': 1.5 } }), /whole number/);
  assert.match(validateCalendarEntry({ kind: 'day_of_month', day: 7, dayFor: [30] }), /01–12/);
});
