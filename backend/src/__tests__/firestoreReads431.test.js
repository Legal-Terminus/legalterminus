/**
 * #431: cut Firestore reads. The matter page asks a cheap /version instead of
 * reloading everything on a timer; the bell polls a count; pickers use a cached
 * staff list; notifications are read 50 at a time.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { versionFrom } from '../controllers/matterVersion.controller.js';
import { stampMatterOnWrite, MATTER_CHANGE_FIELDS } from '../middleware/matterChange.middleware.js';
import { toStaffRow } from '../controllers/portalUsers.controller.js';
import { NOTIFICATION_LIST_LIMIT } from '../controllers/notifications.controller.js';

const here = dirname(fileURLToPath(import.meta.url));
const src = (rel) => readFileSync(join(here, '..', rel), 'utf8');
const fnBody = (file, name) => {
  const s = src(file);
  const start = s.indexOf(`export async function ${name}(`) >= 0
    ? s.indexOf(`export async function ${name}(`)
    : s.indexOf(`export const ${name} =`);
  assert.ok(start >= 0, `${name} not found in ${file}`);
  const end = s.indexOf('\nexport ', start + 10);
  return s.slice(start, end < 0 ? undefined : end);
};

// ── /version ──────────────────────────────────────────────────────────────

const base = {
  task: { updatedAt: '2026-12-06T10:00:00.000Z', status: 'in_progress', currentStepNumber: 3 },
  lastStepUpdatedAt: '2026-12-06T09:00:00.000Z',
  eventsCount: 12,
  documentsCount: 4,
  messagesCount: 7,
};

test('#431: each part has its own fingerprint, and only that part moves', () => {
  const v0 = versionFrom(base);
  assert.deepEqual(versionFrom(base), v0, 'same data, same fingerprints');

  const stepMoved = versionFrom({ ...base, lastStepUpdatedAt: '2026-12-06T11:00:00.000Z' });
  assert.notEqual(stepMoved.matter, v0.matter);
  assert.equal(stepMoved.events, v0.events);
  assert.equal(stepMoved.documents, v0.documents);
  assert.equal(stepMoved.messages, v0.messages);

  assert.notEqual(versionFrom({ ...base, task: { ...base.task, updatedAt: 'x' } }).matter, v0.matter);
  assert.notEqual(versionFrom({ ...base, eventsCount: 13 }).events, v0.events);
  assert.notEqual(versionFrom({ ...base, documentsCount: 3 }).documents, v0.documents, 'a deleted document');
  assert.notEqual(versionFrom({ ...base, task: { ...base.task, docsChangedAt: 't' } }).documents, v0.documents, 'a reviewed document');
  assert.notEqual(versionFrom({ ...base, task: { ...base.task, messagesChangedAt: 't' } }).messages, v0.messages, 'an edited message');
});

test('#431: fingerprints are opaque: no count or timestamp reaches the client', () => {
  const v = versionFrom(base);
  for (const value of Object.values(v)) {
    assert.match(value, /^[A-Za-z0-9_-]{16}$/);
  }
});

test('#431: /version applies the same access rule as GET /:taskId', () => {
  const body = fnBody('controllers/matterVersion.controller.js', 'getTaskVersion');
  assert.match(body, /req\.user\.role === 'client' && !clientCanSeeMatter\(req\.user, task\)/);
  assert.match(body, /req\.user\.role === 'professional' && !professionalCanSee\(task, req\.user\.uid\)/);
  assert.doesNotMatch(body, /res\.status\(500\)\.json\(\{[^}]*err/, 'never leaks the internal error');
  const routes = src('routes/tasks.routes.js');
  assert.match(routes, /router\.get\('\/:taskId\/version',\s+getTaskVersion\)/);
  assert.ok(routes.indexOf('router.use(verifyToken)') < routes.indexOf("'/:taskId/version'"), 'behind verifyToken');
});

// ── change stamps ─────────────────────────────────────────────────────────

const fakeRes = () => {
  const listeners = {};
  return { statusCode: 200, on: (ev, fn) => { listeners[ev] = fn; }, listeners };
};

test('#431: reads never stamp the matter', () => {
  const mw = stampMatterOnWrite(MATTER_CHANGE_FIELDS.documents);
  const res = fakeRes();
  let nexted = 0;
  mw({ method: 'GET', params: { taskId: 't1' } }, res, () => { nexted += 1; });
  assert.equal(nexted, 1);
  assert.equal(res.listeners.finish, undefined);
});

test('#431: a write registers the stamp for after the response', () => {
  const mw = stampMatterOnWrite(MATTER_CHANGE_FIELDS.messages);
  const res = fakeRes();
  let nexted = 0;
  mw({ method: 'POST', params: { taskId: 't1' } }, res, () => { nexted += 1; });
  assert.equal(nexted, 1, 'never blocks the request');
  assert.equal(typeof res.listeners.finish, 'function');
});

test('#431: every document and chat route is covered by the stamp', () => {
  const routes = src('routes/tasks.routes.js');
  assert.match(routes, /router\.use\('\/:taskId\/documents', stampMatterOnWrite\(MATTER_CHANGE_FIELDS\.documents\)\)/);
  assert.match(routes, /router\.use\('\/:taskId\/messages', stampMatterOnWrite\(MATTER_CHANGE_FIELDS\.messages\)\)/);
  const stampAt = routes.indexOf("router.use('/:taskId/documents'");
  const firstDocRoute = routes.search(/router\.(get|post|patch|delete)\('\/:taskId\/documents/);
  assert.ok(stampAt < firstDocRoute, 'registered before the document routes');
});

// ── staff list ────────────────────────────────────────────────────────────

test('#431: the staff list carries only what a picker needs', () => {
  const row = toStaffRow('u1', {
    name: 'Asha', email: 'a@example.test', role: 'team_member', designation: 'CA',
    phone: '999', address: 'x', dateOfBirth: '1990-01-01', fathersName: 'y', gstNumber: 'z',
  });
  assert.deepEqual(Object.keys(row).sort(), ['designation', 'email', 'name', 'role', 'uid']);
});

test('#431: /staff is admin/manager only and registered before /:uid', () => {
  const routes = src('routes/portalUsers.routes.js');
  assert.match(routes, /router\.get\('\/staff',\s+requireRole\('admin', 'manager'\), listStaff\)/);
  assert.ok(routes.indexOf("'/staff'") < routes.indexOf("router.get('/:uid'"));
  const ctl = src('controllers/portalUsers.controller.js');
  assert.match(routes, /if \(req\.method !== 'GET'[^)]*\) res\.on\('finish', clearStaffCache\)/, 'every write drops the caches');
  assert.ok(routes.indexOf('clearStaffCache);') < routes.indexOf("router.post('/'"), 'registered before the write routes');
  assert.match(routes, /router\.get\('\/picker',\s+requireRole\('admin', 'manager'\), listPickable\)/);
  assert.ok(routes.indexOf("'/picker'") < routes.indexOf("router.get('/:uid'"));
  assert.match(ctl, /where\('role', 'in', NON_CLIENT_ROLES\)/, 'clients are never read');
});

// ── notifications ─────────────────────────────────────────────────────────

test('#431: the notification list is bounded and the bell polls a count', () => {
  assert.equal(NOTIFICATION_LIST_LIMIT, 50);
  const list = fnBody('controllers/notifications.controller.js', 'listNotifications');
  assert.match(list, /\.orderBy\('createdAt', 'desc'\)\s*\.limit\(NOTIFICATION_LIST_LIMIT\)/);
  const count = fnBody('controllers/notifications.controller.js', 'unreadCount');
  assert.match(count, /where\('recipientUid', '==', uid\)/, 'only the caller\'s own');
  assert.match(count, /\.count\(\)/);
  assert.match(src('routes/notifications.routes.js'), /router\.get\('\/unread-count', unreadCount\)/);
});

test('#431: the indexes the new notification queries need are declared', () => {
  const { indexes } = JSON.parse(readFileSync(join(here, '../../../firestore.indexes.json'), 'utf8'));
  const has = (...fields) => indexes.some((i) => i.collectionGroup === 'notifications'
    && JSON.stringify(i.fields.map((f) => [f.fieldPath, f.order])) === JSON.stringify(fields));
  assert.ok(has(['recipientUid', 'ASCENDING'], ['createdAt', 'DESCENDING']), 'list');
  assert.ok(has(['recipientUid', 'ASCENDING'], ['read', 'ASCENDING'], ['createdAt', 'ASCENDING']), 'count + prune');
});

test('#431: until the new indexes are built, notifications fall back instead of failing', async () => {
  const { isMissingIndex } = await import('../controllers/notifications.controller.js');
  assert.equal(isMissingIndex({ code: 9 }), true);
  assert.equal(isMissingIndex({ code: 'failed-precondition' }), true);
  assert.equal(isMissingIndex({ code: 14 }), false, 'other errors still fail');
  const list = fnBody('controllers/notifications.controller.js', 'listNotifications');
  assert.match(list, /if \(!isMissingIndex\(e\)\) throw e;/);
  assert.match(fnBody('controllers/notifications.controller.js', 'unreadCount'), /if \(!isMissingIndex\(e\)\) throw e;/);
});

// ── #431 part 2: incremental reads, My Tasks, picker, read meter ───────────

test('#431: history `since` accepts an ISO time and refuses anything else', async () => {
  const { parseSince } = await import('../controllers/tasks.controller.js');
  assert.equal(parseSince(undefined), null);
  assert.equal(parseSince(''), null);
  assert.equal(parseSince('2026-12-06T10:00:00.000Z'), '2026-12-06T10:00:00.000Z');
  assert.equal(parseSince('2026-12-06T15:30:00+05:30'), '2026-12-06T10:00:00.000Z', 'normalised to the stored form');
  for (const bad of ['yesterday', '2026-12-06', ['2026-12-06T10:00:00Z'], 'x'.repeat(41), '2026-13-45Tzz']) {
    assert.equal(parseSince(bad), undefined, String(bad));
  }
  const body = fnBody('controllers/tasks.controller.js', 'listTaskEvents');
  assert.match(body, /if \(since === undefined\) return res\.status\(400\)/);
  assert.match(body, /where\('at', '>=', since\)/, 'inclusive: entries of one batch share a time');
  assert.match(body, /id: e\.id/, 'ids let the Portal merge');
});

test('#431: notifications `since` is validated and skips the prune', () => {
  const list = fnBody('controllers/notifications.controller.js', 'listNotifications');
  assert.match(list, /return res\.status\(400\)\.json\(\{ message: 'The "since" time is not valid\.' \}\)/);
  assert.match(list, /where\('createdAt', '>=', new Date\(sinceMs\)\)/);
  assert.match(list, /if \(sinceMs !== null\) return; \/\/ prune runs on full reads only/);
});

test('#431: My Tasks basket rule: mine (any of several) or nobody\'s', async () => {
  const { inMyBasket } = await import('../controllers/tasks.controller.js');
  assert.equal(inMyBasket({}, 'me'), true, 'unassigned: the pickup pool');
  assert.equal(inMyBasket({ assignedTo: 'me' }, 'me'), true);
  assert.equal(inMyBasket({ assignedTo: 'other' }, 'me'), false);
  assert.equal(inMyBasket({ assignedTo: 'other', assignedToUids: ['other', 'me'] }, 'me'), true, '#192 secondary assignee');
  assert.equal(inMyBasket({ assignedToUids: ['other'] }, 'me'), false);
});

test('#431: My Tasks reads active steps in one query and falls back safely', () => {
  const body = fnBody('controllers/tasks.controller.js', 'listMySteps');
  assert.match(body, /collectionGroup\('steps'\)\.where\('status', '==', 'active'\)/);
  assert.match(body, /taskRef\?\.parent\?\.id !== 'tasks'/, 'only steps of matters');
  assert.match(body, /if \(!inMyBasket\(d\.data\(\), uid\)\) continue;/);
  assert.match(body, /catch \(err\) \{[\s\S]*?where\('status', 'in', \['pending', 'active'\]\)\.get\(\)/, 'old path on failure');
  // The per-row filters stay, so the result is the same rows as before.
  assert.match(body, /if \(assignedList\.length && !assignedList\.includes\(uid\)\) return;/);
});

test('#431: the Create Matter picker row carries only picker and client-setting fields', async () => {
  const { toPickerRow } = await import('../controllers/portalUsers.controller.js');
  const row = toPickerRow('c1', {
    name: 'Client Co', email: 'c@example.test', role: 'client', organisation: 'Client Co Pvt Ltd',
    gstReturnFrequency: 'quarterly', recurring: { tds: { frequency: 'quarterly' } },
    phone: '999', pan: 'ABCDE1234F', aadhaar: '1234', address: 'x', gstPassword: 'secret',
  });
  assert.deepEqual(Object.keys(row).sort(), ['email', 'gstReturnFrequency', 'name', 'organisation', 'recurring', 'role', 'uid']);
});

test('#431: the read meter adds up only real numbers and needs its middleware', async () => {
  const { readMeter, noteReads } = await import('../middleware/readMeter.middleware.js');
  const req = {};
  noteReads(req, 5);
  assert.equal(req.firestoreReads, undefined, 'no middleware, no counting');
  const res = { on: () => {} };
  readMeter(req, res, () => {});
  noteReads(req, 5); noteReads(req, NaN); noteReads(req, -2); noteReads(req, 1);
  assert.equal(req.firestoreReads, 6);
  assert.match(src('server.js'), /app\.use\("\/api", readMeter\)/);
});
