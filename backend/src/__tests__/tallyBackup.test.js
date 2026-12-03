/** LT #373 (3 Dec) — Tally backup files are allowed in Documents by their name only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isTallyBackupName } from '../../../shared/documents/tallyBackup.js';

test('Tally backup names are recognised (TallyPrime 7+, ≤ 6.2, ERP 9; multi-part; a browser copy)', () => {
  for (const n of ['TDBK1800_010011.001', 'TSDBK1800_10000.001', 'TBK1800_10000.001', 'TBK900.001',
    'TBK900_10000.001', 'TDBK1800_010011.002', 'tdbk1800_010011.001', 'TDBK1800_010011 (1).001']) {
    assert.equal(isTallyBackupName(n), true, n);
  }
});

test('any other .001, or a disguised name, is not', () => {
  for (const n of ['archive.001', 'photos.zip.001', 'TDBK1800_010011.000', 'TDBK1800_010011.exe',
    'TDBK1800_010011.001.exe', 'x_TDBK1800.001', 'TDBK1800_010011.0001', '', null]) {
    assert.equal(isTallyBackupName(n), false, String(n));
  }
});

test('the server allows a binary upload only for a Tally backup name (source check)', () => {
  const src = fs.readFileSync(new URL('../controllers/documents.controller.js', import.meta.url), 'utf8');
  assert.match(src, /contentType === TALLY_BACKUP_CONTENT_TYPE && isTallyBackupName\(fileName\)/);
  assert.doesNotMatch(src, /'application\/octet-stream',\s*\/\//); // not on the general allow-list
});
