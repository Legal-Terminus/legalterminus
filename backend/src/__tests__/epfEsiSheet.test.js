/**
 * LT #446 (12 Dec) — the EPF & ESI Sheet: one row per client per month, filled
 * from the linked EPF / ESI / EPF & ESI return matters and the client profile.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { bookFields, resolveSheet, sheetRecordKey, withDefaultPeriod } from '../services/worksheetEngine.service.js';
import { MODULES } from '../config/worksheetDefinitions.js';
import { carryForwardValues, deriveMatterRow } from '../services/matterSheet.service.js';
import { secretFieldsOf } from '../services/worksheetSecrets.service.js';

const sheet = resolveSheet('epf_esi');

test('the firm\'s thirteen columns, in order (Sl No. is the row number)', () => {
  assert.ok(MODULES.company.sheets.includes('epf_esi'));
  assert.equal(sheet.serial, true);
  assert.deepEqual(sheet.columns.map((c) => c.label), [
    'Name', 'EPF No.', 'EPF Password', 'ESI No.', 'ESI Password', 'Name of Concerned Person',
    'Mobile No. of Concerned Person', 'Return Period', 'Data Received', 'EPF Return Status', 'ESI Return Status', 'Work Status',
  ]);
  assert.deepEqual(secretFieldsOf('epf_esi'), ['epf_password', 'esi_password']);
  assert.deepEqual(sheet.linkedServices, [], 'firms link their own EPF / ESI services');
});

test('a row per client per month; one typed without a period is this month\'s', () => {
  assert.equal(sheetRecordKey(sheet, { company_name: 'ABC Ltd', period: 'November 2026' }), sheetRecordKey(sheet, { company_name: 'abc ltd', period: 'November 2026' }));
  assert.notEqual(sheetRecordKey(sheet, { company_name: 'ABC Ltd', period: 'November 2026' }), sheetRecordKey(sheet, { company_name: 'ABC Ltd', period: 'December 2026' }));
  assert.equal(withDefaultPeriod(sheet, { company_name: 'ABC' }, new Date('2026-12-12T06:00:00Z')).period, 'November 2026');
});

test('filled from the matter, the profile and the tasks', () => {
  const fields = sheet.columns.map((c) => ({ ...c }));
  const filledFrom = {
    data_received: { kind: 'step_done', step: 1 },
    epf_return_status: { kind: 'step_done', step: 4 },
    esi_return_status: { kind: 'step_done', step: 5 },
  };
  const row = deriveMatterRow({
    fields, filledFrom, period: { title: 'November 2026' },
    task: { id: 'm1', organisation: 'ABC Ltd', clientName: 'Ravi Kumar', status: 'active' },
    client: { epfNumber: 'ORMUM0012345000', esiNumber: '31000123450001001', phone: '9800000000' },
    steps: [{ stepNumber: 1, status: 'completed' }, { stepNumber: 4, status: 'completed' }, { stepNumber: 5, status: 'active' }],
  });
  assert.deepEqual(row, {
    company_name: 'ABC Ltd', epf_no: 'ORMUM0012345000', esi_no: '31000123450001001', client_name: 'Ravi Kumar',
    mobile_no: '9800000000', period: 'November 2026', data_received: 'Yes', epf_return_status: 'Filed',
    esi_return_status: 'Pending', status: 'In progress',
  });
  const waiting = deriveMatterRow({ fields, task: { id: 'm2', status: 'pending_admin_approval' }, client: {} });
  assert.equal(waiting.status, 'Awaiting approval');
  assert.equal(deriveMatterRow({ fields, task: { id: 'm3', status: 'completed' }, client: {} }).status, 'Completed');
});

test('a Yes / No column still says Yes / No for a done task', () => {
  const fields = [{ key: 'tds_data_received', type: 'select', options: ['Yes', 'No'] }];
  const filledFrom = { tds_data_received: { kind: 'step_done', step: 1 } };
  assert.equal(deriveMatterRow({ fields, filledFrom, task: { id: 'm' }, steps: [{ stepNumber: 1, status: 'completed' }] }).tds_data_received, 'Yes');
  assert.equal(deriveMatterRow({ fields, filledFrom, task: { id: 'm' }, steps: [{ stepNumber: 1, status: 'active' }] }).tds_data_received, 'No');
});

test('the client\'s numbers carry to the next month when the profile has none', () => {
  const fields = bookFields('epf_esi', {});
  assert.deepEqual(
    carryForwardValues(fields, { epf_no: 'E1', esi_no: 'S1', period: 'October 2026', data_received: 'Yes' }, { period: 'November 2026', epf_no: null }),
    { epf_no: 'E1', esi_no: 'S1' },
  );
});
