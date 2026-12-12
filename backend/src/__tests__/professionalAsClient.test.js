/** LT #393 — a professional who is a matter's client acts as its client, on that matter only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const routes = fs.readFileSync(new URL('../routes/tasks.routes.js', import.meta.url), 'utf8');
const mw = fs.readFileSync(new URL('../middleware/auth.middleware.js', import.meta.url), 'utf8');
const ctl = fs.readFileSync(new URL('../controllers/tasks.controller.js', import.meta.url), 'utf8');

test('the switch runs before the view-only guard on the matter routes', () => {
  const a = routes.indexOf('router.use(professionalAsMatterClient);');
  const b = routes.indexOf('router.use(denyReadOnlyRoles);');
  assert.ok(a > 0 && b > a, 'professionalAsMatterClient must be mounted before denyReadOnlyRoles');
});

test('only a professional, only on /:taskId paths, only where the matter\'s clientUid is theirs', () => {
  assert.match(mw, /if \(req\.user\?\.role !== 'professional'\) return next\(\);/);
  assert.match(mw, /snap\.data\(\)\.clientUid === req\.user\.uid/);
  assert.match(mw, /role: 'client', actingAsClient: true/);
  // A lookup failure leaves the professional view-only (no role change).
  assert.match(mw, /lookup failed — view-only applies'\);\s*return next\(\);/);
});

test('the task id pattern takes a matter id, never a named route', async () => {
  const re = /^\/([A-Za-z0-9]{12,40})(?:\/|$)/;
  assert.equal(re.exec('/0KU7ltR9tjEh6cE1E4T4/messages')?.[1], '0KU7ltR9tjEh6cE1E4T4');
  assert.equal(re.exec('/0KU7ltR9tjEh6cE1E4T4')?.[1], '0KU7ltR9tjEh6cE1E4T4');
  assert.equal(re.exec('/my-steps'), null);
  assert.equal(re.exec('/recurring/due'), null);
  assert.equal(re.exec('/'), null);
});

test('a professional\'s matter list includes the matters raised in their own name', () => {
  assert.match(ctl, /db\.collection\('tasks'\)\.where\('clientUid', '==', uid\)\.get\(\),\s*\]\);/);
  assert.match(ctl, /req\.user\.actingAsClient \? \{ viewerRole: 'client' \} : \{\}/);
});
