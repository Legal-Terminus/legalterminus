/** LT #394 — worksheets fill themselves from matters and clients. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOKS } from '../config/worksheetDefinitions.js';
import { bookFields } from '../services/worksheetEngine.service.js';
import { deriveMatterRow, derivedFieldsOf, mergeMatterRow, sheetForMatter } from '../services/matterSheet.service.js';

const client = {
  name: 'Ravi Kumar', organisation: 'Acme Foods Pvt Ltd', businessName: 'Acme Foods', panNumber: 'AAACA1234A',
  gstNumber: '21AAACA1234A1Z5', state: 'Odisha', address: '12 Station Road, Cuttack', phone: '9876543210',
  email: 'ravi@acme.test', entityType: 'pvt_ltd',
};
const task = { id: 'T1', clientName: 'Ravi Kumar', organisation: 'Acme Foods Pvt Ltd', status: 'active', serviceKey: 'gst-registration' };

test('GST Registration: identity, contact, status as one of the column\'s choices, and the matter link', () => {
  const row = deriveMatterRow({ fields: bookFields('gst'), task, client });
  assert.equal(row.client, 'Ravi Kumar');
  assert.equal(row.legal_name, 'Acme Foods Pvt Ltd');
  assert.equal(row.trade_name, 'Acme Foods');
  assert.equal(row.gstin, '21AAACA1234A1Z5');
  assert.equal(row.pan, 'AAACA1234A');
  assert.equal(row.state, 'Odisha');
  assert.equal(row.mobile_no, '9876543210');
  assert.equal(row.email_id, 'ravi@acme.test');
  assert.equal(row.status, 'Applied'); // the GST sheet offers Applied / Active / …
  assert.equal(row.matter, 'T1');
  // Columns only the work produces stay for people.
  for (const k of ['arn', 'application_date', 'registration_date', 'remarks']) assert.equal(k in row, false, k);
  assert.equal(deriveMatterRow({ fields: bookFields('gst'), task: { ...task, status: 'completed' }, client }).status, 'Active');
});

test('Incorporation: entity type in the sheet\'s own words; Trademark: constitution, proprietor, text status', () => {
  const inc = deriveMatterRow({ fields: bookFields('incorporation'), task, client });
  assert.equal(inc.entity_type, 'Private Limited');
  assert.equal(inc.company_name, 'Acme Foods Pvt Ltd');
  assert.equal(inc.registered_office, '12 Station Road, Cuttack');
  const tm = deriveMatterRow({ fields: bookFields('trademark'), task, client });
  assert.equal(tm.constitution, 'Company');
  assert.equal(tm.proprietor_name, 'Acme Foods Pvt Ltd');
  assert.equal(tm.client, 'Ravi Kumar');
  assert.equal(tm.status, 'In progress');
  assert.equal('application_no' in tm, false);
  const ud = deriveMatterRow({ fields: bookFields('udyam'), task, client: { ...client, entityType: 'partnership' } });
  assert.equal(ud.organisation_type, 'Partnership');
});

test('a value the column does not offer is left blank, not invented', () => {
  const inc = deriveMatterRow({ fields: bookFields('incorporation'), task, client: { ...client, entityType: 'trust' } });
  assert.equal(inc.entity_type, null);
  const noClient = deriveMatterRow({ fields: bookFields('gst'), task, client: null });
  assert.equal(noClient.pan, null);
  assert.equal(noClient.client, 'Ravi Kumar');
});

test('a trademark matter fills TM Master only (the first sheet that links it)', () => {
  const sheets = [
    { key: 'tm_master', linkedServices: ['trademark-application'] },
    { key: 'tm_register', linkedServices: ['trademark-application'] },
  ];
  assert.equal(sheetForMatter(sheets, 'trademark-application').key, 'tm_master');
  assert.equal(sheetForMatter(sheets, 'udyam-registration'), null);
});

test('last change wins: a person\'s correction stays until the client or matter changes', () => {
  const keys = derivedFieldsOf(BOOKS.gst.fields);
  const first = mergeMatterRow({ values: { arn: 'AA21' } }, { client: 'Ravi', pan: 'P1', status: 'Applied' }, keys);
  assert.deepEqual(first.values, { arn: 'AA21', client: 'Ravi', pan: 'P1', status: 'Applied' });
  // A person corrects the PAN; the portal still says P1 → kept.
  const kept = mergeMatterRow({ values: { ...first.values, pan: 'P1-fixed' }, derived: first.derived }, { client: 'Ravi', pan: 'P1', status: 'Applied' }, keys);
  assert.equal(kept.values.pan, 'P1-fixed');
  assert.equal(kept.changed, false);
  // The client's PAN changes in the portal → it shows.
  const moved = mergeMatterRow({ values: kept.values, derived: kept.derived }, { client: 'Ravi', pan: 'P2', status: 'Applied' }, keys);
  assert.equal(moved.values.pan, 'P2');
  assert.equal(moved.changed, true);
  // The first sync never blanks a cell a person filled.
  const adopt = mergeMatterRow({ values: { pan: 'typed' } }, { pan: null }, keys);
  assert.equal(adopt.values.pan, 'typed');
});
