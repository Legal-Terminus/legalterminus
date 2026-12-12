/** LT #382 — the Storage Usage report, measured from the storage bucket. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { summariseStorage, taskIdOfObject, alertLevelOf, PROVISIONED_BYTES } from '../services/storageUsage.service.js';

const MB = 1024 * 1024;

test('a matter file belongs to its matter', () => {
  assert.equal(taskIdOfObject('tasks/T1/doc-1/statement.pdf'), 'T1');
  assert.equal(taskIdOfObject('other/thing.png'), null);
  assert.equal(taskIdOfObject(''), null);
});

test('totals, remaining and used % come from the real object sizes; files roll up to clients', () => {
  const r = summariseStorage([
    { name: 'tasks/T1/a/one.pdf', size: String(300 * MB) },
    { name: 'tasks/T1/b/two.pdf', size: 100 * MB },
    { name: 'tasks/T2/c/three.zip', size: 18 * MB },
    { name: 'tasks/T9/d/orphan.pdf', size: 2 * MB },   // its matter is gone
    { name: 'branding/logo.png', size: 1 * MB },       // counted in the total, no client
    { name: 'tasks/T1/', size: 0 },                     // folder placeholder
  ], new Map([['T1', 'Acme Pvt Ltd'], ['T2', 'Shree Traders']]));
  assert.equal(r.totalBytes, 421 * MB);
  assert.equal(r.fileCount, 5);
  assert.equal(r.remaining, PROVISIONED_BYTES - 421 * MB);
  assert.equal(r.usedPct, 8.2);
  assert.equal(r.alertLevel, 'ok');
  assert.deepEqual(r.perClient, [
    { client: 'Acme Pvt Ltd', bytes: 400 * MB, files: 2 },
    { client: 'Shree Traders', bytes: 18 * MB, files: 1 },
    { client: 'Unknown', bytes: 2 * MB, files: 1 },
  ]);
});

test('an empty bucket reads zero, not an error', () => {
  const r = summariseStorage([], new Map());
  assert.equal(r.totalBytes, 0);
  assert.equal(r.usedPct, 0);
  assert.deepEqual(r.perClient, []);
});

test('the alert follows the percentage used', () => {
  assert.equal(alertLevelOf(79.9), 'ok');
  assert.equal(alertLevelOf(80), 'warning');
  assert.equal(alertLevelOf(90), 'critical');
  const full = summariseStorage([{ name: 'tasks/T/x/y', size: PROVISIONED_BYTES * 0.95 }], new Map());
  assert.equal(full.alertLevel, 'critical');
  assert.equal(full.remaining, PROVISIONED_BYTES * 0.05);
});
