import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carriedEdit, latestEarlierRow } from '../services/matterSheet.service.js';

// LT #398 (9 Dec): TDS sheet — a client's details carry to later quarters.

const fields = [
  { key: 'tan', carryForward: true }, { key: 'period' }, { key: 'user_id', carryForward: true },
  { key: 'traces_password', carryForward: true }, { key: 'it_password', carryForward: true }, { key: 'tds_data_received' },
];

test('an edit carries the carryForward columns, never the row key; blank clears', () => {
  assert.deepEqual(
    carriedEdit(fields, ['tan', 'period'], { tan: 'X', user_id: 'U2', traces_password: '', it_password: null, tds_data_received: 'Yes' }),
    { user_id: 'U2', traces_password: null, it_password: null },
  );
  assert.deepEqual(carriedEdit(fields, ['tan', 'period'], { tds_data_received: 'No' }), {});
});

test('a new quarter copies from the latest EARLIER quarter, not the last row created', () => {
  const rows = [
    { values: { period: 'Q1 2026-27', user_id: 'q1' }, createdAt: '2026-12-10' },
    { values: { period: 'Q3 2026-27', user_id: 'q3' }, createdAt: '2026-12-01' },
    { values: { period: 'Q4 2025-26', user_id: 'q4old' }, createdAt: '2026-12-11' },
  ];
  assert.equal(latestEarlierRow(rows, 'Q2 2026-27').values.user_id, 'q1');
  assert.equal(latestEarlierRow(rows, 'Q4 2026-27').values.user_id, 'q3');
  assert.equal(latestEarlierRow(rows, 'Q3 2025-26'), null); // nothing earlier: start empty
  assert.equal(latestEarlierRow(rows, 'not a period').values.user_id, 'q4old'); // unordered: newest row
  assert.equal(latestEarlierRow([], 'Q1 2026-27'), null);
});

// LT #398 (12 Dec): the TAN is the client's (profile) and carries even from
// earlier quarters that were typed or uploaded, not linked to the client.

test('the TAN column is filled from the client profile', async () => {
  const { deriveMatterRow } = await import('../services/matterSheet.service.js');
  const cols = [{ key: 'tan', type: 'text', carryForward: true }, { key: 'company_name', type: 'text' }];
  assert.deepEqual(
    deriveMatterRow({ fields: cols, task: { id: 'm1', organisation: 'ABC Ltd' }, client: { tanNumber: ' BBNA01234C ' } }),
    { tan: 'BBNA01234C', company_name: 'ABC Ltd' },
  );
  assert.equal(deriveMatterRow({ fields: cols, task: { id: 'm1' }, client: {} }).tan, null); // none yet: carried instead
});

test('carry sources: own rows plus unlinked rows, never another client\'s', async () => {
  const { carrySourceRows } = await import('../services/matterSheet.service.js');
  const own = [{ id: 'a', sourceClientUid: 'c1' }];
  const unlinked = [
    { id: 'a', sourceClientUid: 'c1' },  // the same row found twice
    { id: 'b' },                          // uploaded from Excel
    { id: 'c', sourceClientUid: null },
    { id: 'd', sourceClientUid: 'c2' },  // another client with the same company name
  ];
  assert.deepEqual(carrySourceRows({ own, unlinked, clientUid: 'c1' }).map((r) => r.id), ['a', 'b', 'c']);
  assert.deepEqual(carrySourceRows({ clientUid: 'c1' }), []);
});
