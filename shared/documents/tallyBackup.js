/**
 * LT #373 (firm, 3 Dec 2026) — Tally backup files in Documents.
 *
 * Tally saves a company backup as a numbered file with no ordinary extension:
 *   TallyPrime 7.0+   TDBK1800_<company no>.001  (one-time)  ·  TSDBK1800_<company no>.001 (scheduled)
 *   TallyPrime ≤ 6.2  TBK1800_<company no>.001
 *   Tally.ERP 9       TBK900.001 / TBK900_<company no>.001
 * and .002, .003 … when the backup runs to several parts.
 *
 * `.001` in general is NOT allowed — other tools use it for split archives —
 * only these names. The file is stored and downloaded, never opened, exactly
 * like a .zip / .rar. The Portal and the server use this one rule.
 */
export const TALLY_BACKUP_CONTENT_TYPE = 'application/octet-stream';

// Prefix, optional release digits, optional _company number, an optional
// " (1)" a browser adds to a re-downloaded copy, then .001–.999.
const NAME = /^(?:TBK|TDBK|TSDBK)\d*(?:_\d+)?(?: ?\(\d+\))?\.(?!000)\d{3}$/i;

/** Whether a file name is a Tally backup file. */
export function isTallyBackupName(fileName) {
  return NAME.test(String(fileName ?? '').trim());
}
