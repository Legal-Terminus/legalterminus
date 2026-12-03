/**
 * LT #382 — the Storage Usage report, from what is actually in storage.
 *
 * Before: the report summed a `size` field on each document record, which the
 * upload never wrote (the browser uploads straight to storage), so every figure
 * was 0. Now the report lists the storage bucket itself: what is there is what
 * is used, so an upload or a deletion shows on the next load with nothing to
 * keep in step.
 *
 * Matter files live at `tasks/{taskId}/…`; each rolls up to the matter's client.
 * Anything else in the bucket counts towards Total Used but belongs to no client.
 * Pure: the controller supplies the object list and the task → client lookup.
 */

/** The firm's storage allowance the report measures against (5 GB). */
export const PROVISIONED_BYTES = 5 * 1024 * 1024 * 1024;

/** 'tasks/abc/doc/file.pdf' → 'abc'; anything else → null. */
export function taskIdOfObject(name) {
  const m = /^tasks\/([^/]+)\//.exec(String(name ?? ''));
  return m ? m[1] : null;
}

/** 'ok' below 80 %, 'warning' from 80 %, 'critical' from 90 %. */
export const alertLevelOf = (usedPct) => (usedPct >= 90 ? 'critical' : usedPct >= 80 ? 'warning' : 'ok');

/**
 * objects: [{ name, size }] (size in bytes, number or numeric string)
 * clientOfTask: Map taskId → client display name (a missing matter → 'Unknown')
 * → { totalBytes, remaining, provisioned, usedPct, alertLevel, fileCount,
 *     perClient: [{ client, bytes, files }] largest first }
 */
export function summariseStorage(objects, clientOfTask, provisioned = PROVISIONED_BYTES) {
  let totalBytes = 0;
  let fileCount = 0;
  const perClient = new Map();
  for (const o of objects ?? []) {
    const bytes = Math.max(0, Number(o?.size) || 0);
    if (String(o?.name ?? '').endsWith('/')) continue; // a folder placeholder, not a file
    totalBytes += bytes;
    fileCount += 1;
    const taskId = taskIdOfObject(o.name);
    if (!taskId) continue;
    const client = clientOfTask.get(taskId) ?? 'Unknown';
    const row = perClient.get(client) ?? { client, bytes: 0, files: 0 };
    row.bytes += bytes;
    row.files += 1;
    perClient.set(client, row);
  }
  // One decimal of a percent, so 418 MB of 5 GB reads 8.2 %, not 8.
  const usedPct = provisioned ? Math.round((totalBytes / provisioned) * 1000) / 10 : 0;
  return {
    totalBytes,
    remaining: Math.max(0, provisioned - totalBytes),
    provisioned,
    usedPct,
    alertLevel: alertLevelOf(usedPct),
    fileCount,
    perClient: [...perClient.values()].sort((a, b) => b.bytes - a.bytes),
  };
}
