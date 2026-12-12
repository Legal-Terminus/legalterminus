#!/usr/bin/env node
/**
 * GST before/after check (Epic: recurring services, Phase 1 gate).
 *
 * Runs ONE fixed set of GST scenarios against a copy of the backend code and
 * writes what happened as normalised JSON. Run it on the code before a change
 * and on the code after it, on the same day, and compare the two files with
 * compare.mjs: identical files mean GST behaves exactly as before.
 *
 *   node scripts/gst-golden/run.mjs --code <backend dir> --out <file.json>
 *
 * WHERE IT RUNS: the QA database (`qa-data`) of the Firebase project, through
 * the code's own functions (no HTTP, no emulator). It refuses to start on any
 * other database. Everything it makes is new and prefixed with this run's id:
 * its own clients (fake @legalterminus.test addresses), its own matters, and —
 * only when QA has none — temporary GST services. All of it is deleted at the
 * end. The GST sweep is run for this run's clients only (`onlyClientUid`) and
 * on dates in 2031, so no real QA client is touched and no period collides.
 *
 * EMAIL: nothing is sent. The mail library is replaced in memory before the
 * code loads, every email is recorded instead, and fake mail credentials are
 * set so even a failed replacement could not log in to the mail server.
 *
 * What is compared: the sweep's results, every matter it or the scenarios
 * create (all fields, steps and history), the period records, the client's
 * GST setting, the emails (to, cc, subject, body), staff notices, approval
 * results, back periods, stop / resume, filing-date checks, the matter-page
 * annotations and the GST sheet rows. Clock times and generated ids are
 * replaced by stable labels; dates that follow from the scenario are kept.
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const argv = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
if (!argv.code || (!argv.out && !process.argv.includes('--cleanup'))) {
  console.error('usage: node run.mjs --code <backend dir> --out <file.json>');
  process.exit(2);
}
const ROOT = path.resolve(argv.code);
const mod = (p) => import(pathToFileURL(path.join(ROOT, p)).href);

// ── Environment: QA database, no real mail, QA storage ─────────────────────
process.env.FIRESTORE_DATABASE_ID = 'qa-data';
process.env.FIREBASE_STORAGE_BUCKET = 'legal-terminus-web-qa';
process.env.EMAIL_DISABLED = 'false';
process.env.GMAIL_USER = 'golden-run@legalterminus.test';
process.env.GMAIL_APP_PASSWORD = 'not-a-password';
process.env.EMAIL_FROM = 'golden-run@legalterminus.test';
process.env.TEST_ACCOUNT_EMAIL_DOMAINS = 'legalterminus.test';
process.env.PAYMENT_GATEWAY = 'simulated';
process.env.NODE_ENV = 'golden';
process.env.LOG_LEVEL = process.env.LOG_LEVEL || 'error';

const OUTBOX = [];
// nodemailer ships an ESM and a CommonJS build; the backend imports the ESM one,
// so both are replaced. (The fake credentials above stop a real send if not.)
const capture = () => ({
  sendMail: async (m) => { OUTBOX.push(m); return { messageId: 'golden' }; },
  verify: async () => true,
});
const nmReq = createRequire(path.join(ROOT, 'package.json'));
nmReq('nodemailer').createTransport = capture;
const nmEsmPath = path.join(path.dirname(nmReq.resolve('nodemailer/package.json')), 'dist/esm/nodemailer.js');
if (fs.existsSync(nmEsmPath)) (await import(pathToFileURL(nmEsmPath).href)).default.createTransport = capture;
{
  const probe = (await import(pathToFileURL(nmEsmPath).href)).default.createTransport();
  if (probe.verify === undefined || (await probe.sendMail({ subject: '__probe__' })).messageId !== 'golden') {
    console.error('Refusing to run: email could not be captured.');
    process.exit(4);
  }
  OUTBOX.length = 0;
}

const { getDb } = await mod('src/config/firebase.js');
const db = getDb();
const dbId = typeof db._databaseId === 'string' ? db._databaseId : (db._databaseId?.database ?? db.databaseId);
if (dbId !== 'qa-data') {
  console.error(`Refusing to run: the database is "${dbId}", not "qa-data".`);
  process.exit(3);
}

const tasks = await mod('src/controllers/tasks.controller.js');
const gstFiling = await mod('src/controllers/gstFiling.controller.js');
const defsCtl = await mod('src/controllers/workflowDefinitions.controller.js');
const { runGstReturnSweep } = await mod('src/services/gstReturns.service.js');
const { attachGstFilingPeriods } = await mod('src/services/gstMatterTags.service.js');
const { syncSheetFromMatters } = await mod('src/services/gstReturnSheetSync.service.js');
const { invalidateWorkflowCache } = await mod('src/services/workflowDefinitions.service.js');
const { periodOptions, indiaDate } = await import(pathToFileURL(path.join(ROOT, '../shared/workflows/gstReturns.js')).href);

// ── Run identity ───────────────────────────────────────────────────────────
const RUN = `gg${Date.now().toString(36)}`;
const uid = (n) => `${RUN}_${n}`;
const ADMIN = { uid: uid('admin'), role: 'admin' };
const made = { tasks: new Set(), users: new Set(), defs: [] };
const log = (...a) => console.error('[gst-golden]', ...a);

// ── Calling a controller without HTTP ──────────────────────────────────────
async function call(fn, req) {
  let out = { code: 200, payload: undefined };
  const res = {
    status(c) { out.code = c; return this; },
    json(p) { out.payload = p; return this; },
    send(p) { out.payload = p; return this; },
    set() { return this; }, setHeader() { return this; }, end() { return this; },
  };
  await fn({ headers: {}, query: {}, params: {}, body: {}, user: ADMIN, ...req }, res);
  return out;
}

// ── Reading back what happened ─────────────────────────────────────────────
async function matter(id) {
  if (!id) return null;
  made.tasks.add(id);
  const ref = db.collection('tasks').doc(id);
  const snap = await ref.get();
  if (!snap.exists) return { id, exists: false };
  const steps = (await ref.collection('steps').get()).docs.map((d) => d.data()).sort((a, b) => (a.stepNumber ?? 0) - (b.stepNumber ?? 0));
  const events = (await ref.collection('events').get()).docs.map((d) => d.data())
    .sort((a, b) => String(a.at ?? a.createdAt ?? '').localeCompare(String(b.at ?? b.createdAt ?? '')) || String(a.type).localeCompare(String(b.type)));
  return { id, ...snap.data(), steps, events };
}
async function user(u) {
  const s = await db.collection('users').doc(u).get();
  const d = s.data() ?? {};
  return { gstReturnFrequency: d.gstReturnFrequency ?? null, gstReturnFrequencySetAt: d.gstReturnFrequencySetAt ?? null };
}
async function runRecords(clientUid) {
  const s = await db.collection('gstReturnRuns').where('clientUid', '==', clientUid).get();
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.id.localeCompare(b.id));
}
async function notices(taskIds) {
  const out = [];
  for (const id of taskIds) {
    const s = await db.collection('notifications').where('taskId', '==', id).get();
    for (const d of s.docs) {
      const n = d.data();
      if (!String(n.recipientUid ?? '').startsWith(RUN)) continue; // only this run's staff
      out.push({ recipientUid: n.recipientUid, type: n.type, title: n.title, message: n.message, taskId: n.taskId });
    }
  }
  return out.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
// Some emails (staff notices) are sent in the background: wait for them to
// land before collecting, so a slow one is never counted in the next scenario
// or missed.
async function takeEmails() {
  await new Promise((r) => setTimeout(r, 1500));
  const mails = OUTBOX.splice(0).map((m) => ({ to: m.to, cc: m.cc ?? null, subject: m.subject, text: m.text }));
  return mails.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
const sweep = (clientUid, iso) => runGstReturnSweep({ force: true, now: new Date(iso), onlyClientUid: clientUid });

// ── Setup ──────────────────────────────────────────────────────────────────
async function ensureGstServices() {
  invalidateWorkflowCache();
  const defs = await db.collection('workflowDefinitions').get();
  const claimed = defs.docs.filter((d) => (d.data().serviceKeys ?? []).some((k) => k === 'gst-returns' || k === 'gst-returns-quarterly'));
  if (claimed.length) {
    throw new Error(`QA already has a service for the GST keys (${claimed.map((d) => d.id).join(', ')}). `
      + 'Remove the leftover (often an interrupted e2e run) so both runs use the same services.');
  }
  const steps = (q) => [
    { stepNumber: 1, title: 'Collect sales and purchase data from client', type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 2 }] },
    { stepNumber: 2, title: 'GSTR-1 filed', type: 'step', dueRule: { anchor: 'statutory', statutoryKey: q ? 'gstr1_qtr' : 'gstr1', offsetDays: 0 }, transitions: [{ event: 'COMPLETE_STEP', to: 3 }] },
    { stepNumber: 3, title: 'GSTR-3B filed', type: 'step', dueRule: { anchor: 'statutory', statutoryKey: q ? 'gstr3b_qtr' : 'gstr3b', offsetDays: 0 }, transitions: [{ event: 'COMPLETE_STEP', to: 4 }] },
    { stepNumber: 4, title: 'Done', type: 'final' },
  ];
  for (const [key, q] of [['gst-returns', false], ['gst-returns-quarterly', true]]) {
    const id = `${RUN}-${key}`;
    const r = await call(defsCtl.createDefinition, { body: { id, name: `Golden ${key}`, initialStep: 1, serviceKeys: [key], steps: steps(q) } });
    if (r.code >= 400) throw new Error(`Could not create the temporary ${key} service: ${JSON.stringify(r.payload)}`);
    made.defs.push(id);
  }
  invalidateWorkflowCache();
}

async function makeUser(name, data) {
  const id = uid(name);
  await db.collection('users').doc(id).set({
    uid: id, status: 'active', createdAt: '2030-01-01T00:00:00.000Z', ...data,
  });
  made.users.add(id);
  return id;
}

async function setup() {
  await ensureGstServices();
  await makeUser('admin', { role: 'admin', name: 'Golden Admin', email: `${RUN}-admin@legalterminus.test` });
  const client = (name, extra = {}) => makeUser(name, {
    role: 'client', name: `Golden ${name}`, email: `${RUN}-${name}@legalterminus.test`,
    emailIds: [`${RUN}-${name}@legalterminus.test`, `${RUN}-${name}-cc@legalterminus.test`],
    organisation: `${RUN} ${name} Private Limited`, gstNumber: '21AAAAA0000A1Z5', panNumber: 'AAAAA0000A',
    phone: '9000000000', address: 'Golden test address', state: 'Odisha', entityType: 'pvt_ltd', ...extra,
  });
  return {
    monthly: await client('monthly', { gstReturnFrequency: 'monthly', gstReturnFrequencySetAt: '2031-01-15T00:00:00.000Z' }),
    quarterly: await client('quarterly', { gstReturnFrequency: 'quarterly', gstReturnFrequencySetAt: '2031-01-15T00:00:00.000Z' }),
    late: await client('late', { gstReturnFrequency: 'monthly', gstReturnFrequencySetAt: '2031-03-10T00:00:00.000Z' }),
    off: await client('off', { gstReturnFrequency: 'monthly', gstReturnFrequencySetAt: '2031-01-15T00:00:00.000Z', status: 'deactivated' }),
    back: await client('back'),
    repeat: await client('repeat'),
  };
}

// ── Scenarios ──────────────────────────────────────────────────────────────
async function scenarios(C) {
  const out = {};
  const ids = (r) => (r?.opened ?? []).map((o) => o.taskId);

  log('S1 monthly sweep');
  let r = await sweep(C.monthly, '2031-03-01T04:00:00Z');
  out.s1_monthlyFirst = { result: r, matters: await Promise.all(ids(r).map(matter)), runs: await runRecords(C.monthly), emails: await takeEmails(), notices: await notices(ids(r)) };
  const firstMonthly = ids(r)[0];

  log('S2 same day again');
  out.s2_sameDayAgain = { result: await sweep(C.monthly, '2031-03-01T05:00:00Z'), emails: await takeEmails() };
  out.s2b_laterSameMonth = { result: await sweep(C.monthly, '2031-03-17T05:00:00Z'), emails: await takeEmails() };

  log('S3 approve, then next month');
  out.s3_approve = await call(tasks.approveTask, { params: { taskId: firstMonthly } });
  out.s3_approve.matter = await matter(firstMonthly);
  r = await sweep(C.monthly, '2031-04-01T04:00:00Z');
  out.s3_nextMonthAutoApproved = { result: r, matters: await Promise.all(ids(r).map(matter)), emails: await takeEmails(), notices: await notices(ids(r)) };
  const secondMonthly = ids(r)[0];

  log('S4 quarterly');
  r = await sweep(C.quarterly, '2031-04-01T04:00:00Z');
  out.s4_quarterly = { result: r, matters: await Promise.all(ids(r).map(matter)), runs: await runRecords(C.quarterly), emails: await takeEmails() };
  out.s4b_quarterlyMidQuarter = { result: await sweep(C.quarterly, '2031-05-01T04:00:00Z'), emails: await takeEmails() };
  r = await sweep(C.quarterly, '2031-07-01T04:00:00Z');
  out.s4c_quarterlyNext = { result: r, matters: await Promise.all(ids(r).map(matter)), emails: await takeEmails() };

  log('S5 set after the period / deactivated');
  out.s5_setAfterPeriod = { result: await sweep(C.late, '2031-03-01T04:00:00Z'), emails: await takeEmails() };
  r = await sweep(C.late, '2031-04-01T04:00:00Z');
  out.s5b_setBeforeNext = { result: r, matters: await Promise.all(ids(r).map(matter)), emails: await takeEmails() };
  out.s5c_deactivated = { result: await sweep(C.off, '2031-03-01T04:00:00Z'), emails: await takeEmails() };

  log('S6 back periods');
  const today = indiaDate();
  const options = periodOptions('monthly', today);
  const start = options[3].key;
  const backBody = { clientUid: C.back, serviceKey: 'gst-returns', organisation: `${RUN} back Private Limited`, paymentStatus: 'not_paid', gstStartPeriod: start };
  const b1 = await call(tasks.createTask, { body: { ...backBody } });
  const backIds = (b1.payload?.created ?? []).map((c) => c.id);
  out.s6_backPeriods = { start, result: b1, matters: await Promise.all(backIds.map(matter)), runs: await runRecords(C.back), emails: await takeEmails() };
  out.s6b_again = await call(tasks.createTask, { body: { ...backBody } });
  out.s6c_deleteMiddle = await call(tasks.deleteTask, { params: { taskId: backIds[1] } });
  const b3 = await call(tasks.createTask, { body: { ...backBody } });
  const refilled = (b3.payload?.created ?? []).map((c) => c.id);
  out.s6d_afterDelete = { result: b3, matters: await Promise.all(refilled.map(matter)), runs: await runRecords(C.back) };

  log('S7 stop / resume');
  out.s7_stop = await call(tasks.setGstAutoCreation, { params: { taskId: secondMonthly }, body: { on: false } });
  out.s7_stopUser = await user(C.monthly);
  out.s7_stopSweep = { result: await sweep(C.monthly, '2031-05-01T04:00:00Z'), emails: await takeEmails() };
  out.s7_resume = await call(tasks.setGstAutoCreation, { params: { taskId: secondMonthly }, body: { on: true } });
  const resumed = await user(C.monthly);
  out.s7_resumeUser = { gstReturnFrequency: resumed.gstReturnFrequency, setAtIsSet: !!resumed.gstReturnFrequencySetAt };
  out.s7_matterEvents = (await matter(secondMonthly)).events;

  log('S8 repeats on create');
  const rep = await call(tasks.createTask, { body: { clientUid: C.repeat, serviceKey: 'gst-returns', organisation: `${RUN} repeat Private Limited`, paymentStatus: 'not_paid', recurrence: 'quarterly' } });
  const repeatUser = await user(C.repeat);
  out.s8_repeatOnCreate = {
    result: { code: rep.code, status: rep.payload?.status },
    matter: await matter(rep.payload?.id),
    user: { gstReturnFrequency: repeatUser.gstReturnFrequency, setAtIsSet: !!repeatUser.gstReturnFrequencySetAt },
    emails: await takeEmails(),
  };

  log('S9 filing date');
  const oldest = backIds[0];
  out.s9_approveOldest = (await call(tasks.approveTask, { params: { taskId: oldest } })).code;
  const fp = (await matter(oldest)).filingPeriod ?? null;
  const t = (body) => call(tasks.transitionTask, { params: { taskId: oldest }, body });
  const complete = { event: { type: 'COMPLETE_STEP' } };
  out.s9_completeStep1 = await t(complete);
  out.s9_completeGstr1NoDate = await t(complete);
  const save = (stepNumber, date) => call(gstFiling.saveFilingDate, { params: { taskId: oldest, stepNumber: String(stepNumber) }, body: { date } });
  out.s9_dateBeforePeriodEnd = await save(2, `${start}-01`);
  out.s9_dateInFuture = await save(2, '2099-01-01');
  const valid = (() => { const [y, m] = start.split('-').map(Number); const ny = m === 12 ? y + 1 : y; const nm = m === 12 ? 1 : m + 1; return `${ny}-${String(nm).padStart(2, '0')}-05`; })();
  out.s9_dateValid = await save(2, valid);
  out.s9_completeGstr1WithDate = await t(complete);
  out.s9_completeGstr3bNoDate = await t(complete);
  out.s9_matter = await matter(oldest);
  out.s9_filingPeriod = fp;

  log('S10 annotations');
  const annotated = [];
  for (const id of [firstMonthly, secondMonthly, oldest]) {
    const g = await call(tasks.getTask, { params: { taskId: id } });
    const p = g.payload ?? {};
    annotated.push({
      code: g.code,
      ...Object.fromEntries(Object.entries(p).filter(([k]) => /^(gst|filingPeriod|autoApproved|recurrence)/.test(k))),
      steps: (p.steps ?? []).map((s) => ({ stepNumber: s.stepNumber, gstFilingForm: s.gstFilingForm ?? null, filedOn: s.filedOn ?? null, dueDate: s.dueDate ?? null })),
    });
  }
  out.s10_getTask = annotated;
  const rows = [];
  for (const id of [firstMonthly, secondMonthly, oldest]) rows.push({ id, ...(await db.collection('tasks').doc(id).get()).data() });
  out.s10_listLabels = (await attachGstFilingPeriods(rows)).map((x) => ({ id: x.id, gstFilingPeriodLabel: x.gstFilingPeriodLabel ?? null }));

  log('S11 GST sheet');
  const cfg = (await db.collection('worksheetConfig').doc('gst_return').get()).data() ?? {};
  await syncSheetFromMatters({ bookKey: 'gst_return', config: cfg, force: true });
  const sheetRows = [];
  for (const id of made.tasks) {
    const s = await db.collection('worksheetRecords').where('sourceMatterId', '==', id).get();
    for (const d of s.docs) sheetRows.push({ ...d.data() });
  }
  out.s11_sheetRows = sheetRows.sort((a, b) => String(a.sourceMatterId).localeCompare(String(b.sourceMatterId)));
  return out;
}

// ── Production clone (`--set prod`) ────────────────────────────────────────
// Real GST matters, their clients and period records, read from PRODUCTION
// (read only: this section has no write call on it) and written to QA under
// this run's prefix with every personal detail replaced. Documents, messages,
// payments and passwords are never copied. Staff become stand-in staff of the
// same role. The real service (its steps and titles) is copied as is.
const PROD = (() => {
  const req = createRequire(path.join(ROOT, 'package.json'));
  const { getApp } = req('firebase-admin/app');
  const { getFirestore } = req('firebase-admin/firestore');
  const p = getFirestore(getApp()); // the default database = production
  const pid = typeof p._databaseId === 'string' ? p._databaseId : (p._databaseId?.database ?? p.databaseId);
  if (pid !== '(default)') throw new Error(`Expected production to be the default database, got "${pid}".`);
  return {
    doc: async (col, id) => { const s = await p.collection(col).doc(id).get(); return s.exists ? { id: s.id, ...s.data() } : null; },
    where: async (col, f, op, v) => (await p.collection(col).where(f, op, v).get()).docs.map((d) => ({ id: d.id, ...d.data() })),
    all: async (col) => (await p.collection(col).get()).docs.map((d) => ({ id: d.id, ...d.data() })),
    sub: async (col, id, sub) => (await p.collection(col).doc(id).collection(sub).get()).docs.map((d) => ({ _id: d.id, ...d.data() })),
    users: async (ids) => (ids.length ? (await p.getAll(...ids.map((i) => p.collection('users').doc(i)))).filter((s) => s.exists).map((s) => ({ id: s.id, ...s.data() })) : []),
    // The last-update time of every production document the clone READ,
    // taken right after reading and again at the end: they must be equal.
    fingerprint: async (refs) => {
      const out = {};
      for (const [col, ids] of Object.entries(refs)) {
        const snaps = ids.length ? await p.getAll(...ids.map((i) => p.collection(col).doc(i))) : [];
        out[col] = snaps.map((d) => `${d.id}@${d.updateTime?.toMillis?.() ?? 'gone'}`).sort().join(',');
      }
      return out;
    },
  };
})();

const FREE_TEXT = /^(comment|comments|remark|remarks|message|body|note|notes|internalNotes|clientNote|internalStatus|clientStatus|text|reason|html|fileName|originalName)$/;
const SECRET = /pass|pswd|pwd|otp|token|secret|credential/i;
function makeScrubber() {
  const exact = new Map();
  const ids = new Map();
  const scrubString = (s) => {
    let out = s;
    for (const [real, fake] of [...exact.entries()].sort((a, b) => b[0].length - a[0].length)) out = out.split(real).join(fake);
    return out
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (m) => (m.includes(RUN) || m.endsWith('@legalterminus.test') ? m : 'redacted@legalterminus.test'))
      .replace(/\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]\b/g, '21AAAAA9999A1Z5')
      .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, 'AAAAA9999A')
      .replace(/(\+?91[\s-]?)?\b[6-9]\d{9}\b/g, '9000000000');
  };
  const scrub = (v, key = '') => {
    if (v == null) return v;
    if (typeof v === 'string') {
      if (ids.has(v)) return ids.get(v);
      if (FREE_TEXT.test(key)) return v ? '[redacted]' : v;
      return scrubString(v);
    }
    if (Array.isArray(v)) return v.map((x) => scrub(x, key));
    if (typeof v === 'object') {
      if (typeof v.toDate === 'function') return v;
      return Object.fromEntries(Object.entries(v).filter(([k]) => !SECRET.test(k)).map(([k, x]) => [k, scrub(x, k)]));
    }
    return v;
  };
  return { exact, ids, scrub };
}

async function cloneProd() {
  const S = makeScrubber();
  const sheetCfg = await PROD.doc('worksheetConfig', 'gst_return');
  const keys = [...new Set([...Object.values(sheetCfg?.sheets ?? {}).flatMap((s) => s.linkedServices ?? []), 'gst-returns', 'gst-returns-quarterly'])];

  // QA must not have its own service for these keys (both runs must use the same one).
  invalidateWorkflowCache();
  const qaClaims = (await db.collection('workflowDefinitions').get()).docs.filter((d) => (d.data().serviceKeys ?? []).some((k) => keys.includes(k)));
  if (qaClaims.length) throw new Error(`QA already has a service for the GST keys (${qaClaims.map((d) => d.id).join(', ')}). Remove it first.`);

  const defs = (await PROD.all('workflowDefinitions')).filter((d) => (d.serviceKeys ?? []).some((k) => keys.includes(k)));
  const matters = (await PROD.where('tasks', 'serviceKey', 'in', keys.slice(0, 30)))
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const scheduled = await PROD.where('users', 'gstReturnFrequency', 'in', ['monthly', 'quarterly']);
  const runs = await PROD.all('gstReturnRuns');

  // Everything each matter carries, to find the people it names.
  const steps = new Map();
  const events = new Map();
  for (const m of matters) {
    steps.set(m.id, await PROD.sub('tasks', m.id, 'steps'));
    events.set(m.id, await PROD.sub('tasks', m.id, 'events'));
  }
  const candidates = new Set();
  const collect = (v) => {
    if (typeof v === 'string' && /^[A-Za-z0-9]{20,40}$/.test(v)) candidates.add(v);
    else if (Array.isArray(v)) v.forEach(collect);
    else if (v && typeof v === 'object' && typeof v.toDate !== 'function') Object.values(v).forEach(collect);
  };
  for (const m of matters) { collect(m); steps.get(m.id).forEach(collect); events.get(m.id).forEach(collect); }
  defs.forEach(collect);
  scheduled.forEach((u) => candidates.add(u.id));
  const people = await PROD.users([...candidates]);

  // People → stand-ins (same role and GST setting; every personal detail fake).
  let ci = 0; let si = 0;
  for (const u of people) {
    const isClient = u.role === 'client';
    const n = isClient ? ++ci : ++si;
    const newId = uid(isClient ? `pc${n}` : `ps${n}`);
    S.ids.set(u.id, newId);
    const org = `${RUN} Org ${n} Private Limited`;
    const email = `${RUN}-${isClient ? 'c' : 's'}${n}@legalterminus.test`;
    for (const [real, fake] of [
      [u.name, isClient ? `Client ${n}` : `Staff ${n}`], [u.fullName, isClient ? `Client ${n}` : `Staff ${n}`],
      [u.displayName, isClient ? `Client ${n}` : `Staff ${n}`], [u.organisation, org], [u.businessName, org],
      [u.email, email], [u.phone, '9000000000'], [u.mobile, '9000000000'], [u.address, `Sanitised address ${n}`],
      [u.gstNumber, `21AAAAA${String(n).padStart(4, '0')}A1Z5`], [u.panNumber, `AAAAA${String(n).padStart(4, '0')}A`],
    ]) if (typeof real === 'string' && real.trim().length > 2) S.exact.set(real.trim(), fake);
    for (const e of Array.isArray(u.emailIds) ? u.emailIds : []) if (typeof e === 'string') S.exact.set(e, email);
    await db.collection('users').doc(newId).set({
      uid: newId, role: u.role, status: u.status ?? 'active', name: isClient ? `Client ${n}` : `Staff ${n}`,
      email, ...(isClient ? {
        emailIds: [email, `${RUN}-c${n}-cc@legalterminus.test`], organisation: org, businessName: org,
        gstNumber: `21AAAAA${String(n).padStart(4, '0')}A1Z5`, panNumber: `AAAAA${String(n).padStart(4, '0')}A`,
        phone: '9000000000', address: `Sanitised address ${n}`, state: u.state ?? null, entityType: u.entityType ?? null,
        gstReturnFrequency: u.gstReturnFrequency ?? null, gstReturnFrequencySetAt: u.gstReturnFrequencySetAt ?? null,
      } : {}),
      createdAt: u.createdAt ?? '2026-01-01T00:00:00.000Z',
    });
    made.users.add(newId);
  }

  // The real service(s), as they are, under this run's ids.
  for (const [i, d] of defs.entries()) {
    const newId = `${RUN}-def${i + 1}`;
    S.ids.set(d.id, newId);
    const { id: _drop, ...rest } = d;
    await db.collection('workflowDefinitions').doc(newId).set(S.scrub({ ...rest, id: newId }));
    made.defs.push(newId);
  }
  invalidateWorkflowCache();

  // Matters (with steps and history), then period records.
  matters.forEach((m, i) => S.ids.set(m.id, `${RUN}-m${i + 1}`));
  for (const m of matters) {
    const newId = S.ids.get(m.id);
    const { id: _drop, ...rest } = m;
    const ref = db.collection('tasks').doc(newId);
    await ref.set(S.scrub(rest));
    for (const s of steps.get(m.id)) { const { _id, ...x } = s; await ref.collection('steps').doc(_id).set(S.scrub(x)); }
    for (const e of events.get(m.id)) { const { _id, ...x } = e; await ref.collection('events').doc(_id).set(S.scrub(x)); }
    made.tasks.add(newId);
  }
  for (const r of runs) {
    const client = S.ids.get(r.clientUid);
    if (!client) continue;
    const { id: _drop, ...rest } = r;
    await db.collection('gstReturnRuns').doc(`${client}__${r.periodKey}`).set(S.scrub(rest));
  }
  const read = {
    tasks: matters.map((x) => x.id), users: people.map((x) => x.id),
    gstReturnRuns: runs.map((x) => x.id), workflowDefinitions: defs.map((x) => x.id),
    worksheetConfig: ['gst_return'],
  };
  log(`cloned from production: ${defs.length} service(s), ${matters.length} matters, ${ci} clients, ${si} staff, ${runs.filter((r) => S.ids.get(r.clientUid)).length} period records`);
  return {
    read,
    matterIds: matters.map((m) => S.ids.get(m.id)),
    scheduled: scheduled.map((u) => S.ids.get(u.id)).filter(Boolean),
    matterClients: [...new Set(matters.map((m) => S.ids.get(m.clientUid)).filter(Boolean))],
    staffAdmin: people.filter((u) => u.role === 'admin').map((u) => S.ids.get(u.id))[0] ?? null,
  };
}

async function prodScenarios(P) {
  const out = {};
  const ids = (r) => (r?.opened ?? []).map((o) => o.taskId);
  const today = indiaDate();
  const [y, m] = today.split('-').map(Number);
  const firstOf = (yy, mm) => `${mm > 12 ? yy + 1 : yy}-${String(mm > 12 ? mm - 12 : mm).padStart(2, '0')}-01T04:00:00Z`;
  const asAdmin = P.staffAdmin ? { uid: P.staffAdmin, role: 'admin' } : ADMIN;

  log('P1 matters as the matter page shows them');
  out.p1_getTask = [];
  for (const id of P.matterIds) {
    const g = await call(tasks.getTask, { params: { taskId: id }, user: asAdmin });
    const p = g.payload ?? {};
    out.p1_getTask.push({
      id, code: g.code, status: p.status, currentStepNumber: p.currentStepNumber,
      ...Object.fromEntries(Object.entries(p).filter(([k]) => /^(gst|filingPeriod|autoApproved|recurrence)/.test(k))),
      steps: (p.steps ?? []).map((s) => ({ stepNumber: s.stepNumber, title: s.title, status: s.status, gstFilingForm: s.gstFilingForm ?? null, filedOn: s.filedOn ?? null, dueDate: s.dueDate ?? null })),
    });
  }
  const rows = [];
  for (const id of P.matterIds) rows.push({ id, ...(await db.collection('tasks').doc(id).get()).data() });
  out.p2_listLabels = (await attachGstFilingPeriods(rows)).map((x) => ({ id: x.id, gstFilingPeriodLabel: x.gstFilingPeriodLabel ?? null }));

  log('P3 the sweep for scheduled clients: this month again, then next month');
  out.p3_sweep = [];
  for (const c of P.scheduled) {
    const again = await sweep(c, firstOf(y, m).replace('T04', 'T06'));
    const next = await sweep(c, firstOf(y, m + 1));
    out.p3_sweep.push({
      client: c, thisMonthAgain: again, nextMonth: next,
      matters: await Promise.all(ids(next).map(matter)), runs: await runRecords(c),
    });
  }
  out.p3_emails = await takeEmails();
  out.p3_notices = await notices(out.p3_sweep.flatMap((s) => ids(s.nextMonth)));

  log('P4 back periods for clients with matters');
  out.p4_backPeriods = [];
  for (const c of P.matterClients) {
    const client = (await db.collection('users').doc(c).get()).data();
    const freq = client.gstReturnFrequency === 'quarterly' ? 'quarterly' : 'monthly';
    const start = periodOptions(freq, today)[5].key;
    const r = await call(tasks.createTask, { user: asAdmin, body: { clientUid: c, serviceKey: 'gst-returns', organisation: client.organisation, paymentStatus: 'not_paid', gstStartPeriod: start } });
    const created = (r.payload?.created ?? []).map((x) => x.id);
    out.p4_backPeriods.push({ client: c, start, result: r, matters: await Promise.all(created.map(matter)) });
  }
  out.p4_emails = await takeEmails();

  log('P5 filing dates and step completion on the real flow');
  out.p5_filing = [];
  for (const id of P.matterIds) {
    const g = (await call(tasks.getTask, { params: { taskId: id }, user: asAdmin })).payload ?? {};
    if (g.status !== 'active') { out.p5_filing.push({ id, status: g.status }); continue; }
    const entry = { id, step: g.currentStepNumber };
    entry.completeCurrent = await call(tasks.transitionTask, { params: { taskId: id }, user: asAdmin, body: { event: { type: 'COMPLETE_STEP' } } });
    const filingSteps = (g.steps ?? []).filter((s) => s.gstFilingForm);
    const key = g.filingPeriod?.key ?? null;
    entry.saves = [];
    for (const s of filingSteps) {
      entry.saves.push({ step: s.stepNumber, form: s.gstFilingForm, future: await call(gstFiling.saveFilingDate, { params: { taskId: id, stepNumber: String(s.stepNumber) }, user: asAdmin, body: { date: '2099-01-01' } }) });
    }
    entry.period = key;
    entry.after = await matter(id);
    out.p5_filing.push(entry);
  }

  log('P6 GST sheet rows');
  const cfg = (await db.collection('worksheetConfig').doc('gst_return').get()).data() ?? {};
  await syncSheetFromMatters({ bookKey: 'gst_return', config: cfg, force: true });
  const sheetRows = [];
  for (const id of made.tasks) {
    const s = await db.collection('worksheetRecords').where('sourceMatterId', '==', id).get();
    for (const d of s.docs) sheetRows.push({ ...d.data() });
  }
  out.p6_sheetRows = sheetRows.sort((a, b) => String(a.sourceMatterId).localeCompare(String(b.sourceMatterId)));

  log('P7 stop / resume on a real matter');
  const target = P.matterIds.find((id) => out.p1_getTask.find((x) => x.id === id)?.status === 'active');
  if (target) {
    const client = (await db.collection('tasks').doc(target).get()).data().clientUid;
    out.p7_stop = await call(tasks.setGstAutoCreation, { params: { taskId: target }, user: asAdmin, body: { on: false } });
    out.p7_afterStop = await user(client);
    out.p7_resume = await call(tasks.setGstAutoCreation, { params: { taskId: target }, user: asAdmin, body: { on: true } });
    const u = await user(client);
    out.p7_afterResume = { gstReturnFrequency: u.gstReturnFrequency, setAtIsSet: !!u.gstReturnFrequencySetAt };
  }
  return out;
}

// ── Cleanup ────────────────────────────────────────────────────────────────
async function cleanup() {
  log('cleanup');
  const all = [...made.tasks];
  for (const u of made.users) {
    const s = await db.collection('tasks').where('clientUid', '==', u).get();
    for (const d of s.docs) all.push(d.id);
  }
  for (const id of new Set(all)) {
    await db.recursiveDelete(db.collection('tasks').doc(id)).catch(() => {});
    const n = await db.collection('notifications').where('taskId', '==', id).get().catch(() => null);
    for (const d of n?.docs ?? []) await d.ref.delete().catch(() => {});
    const w = await db.collection('worksheetRecords').where('sourceMatterId', '==', id).get().catch(() => null);
    for (const d of w?.docs ?? []) await d.ref.delete().catch(() => {});
  }
  for (const u of made.users) {
    const r = await db.collection('gstReturnRuns').where('clientUid', '==', u).get().catch(() => null);
    for (const d of r?.docs ?? []) await d.ref.delete().catch(() => {});
    const n = await db.collection('notifications').where('recipientUid', '==', u).get().catch(() => null);
    for (const d of n?.docs ?? []) await d.ref.delete().catch(() => {});
    await db.collection('users').doc(u).delete().catch(() => {});
  }
  for (const id of made.defs) await db.recursiveDelete(db.collection('workflowDefinitions').doc(id)).catch(() => {});
  invalidateWorkflowCache();
}

// ── Normalising: stable labels for ids and clock times ─────────────────────
// Ids get labels in the order the scenarios made them (fixed by the script),
// never in the order a list happened to come back. Clock times written by the
// run keep their DATE and lose the time of day; times the scenarios set
// (whole seconds, e.g. 04:00:00.000) stay exact. Lists whose order is not
// meaningful are sorted after labelling.
const NOW = Date.now();
const UNORDERED = /^(emails|notices|p3_emails|p4_emails|s11_sheetRows|p6_sheetRows|runs)$/;
function normalise(value) {
  const aliases = new Map();
  let n = 0;
  const label = (id) => { if (!aliases.has(id)) aliases.set(id, `<id${++n}>`); return aliases.get(id); };
  for (const id of made.tasks) label(id);
  for (const id of made.defs) label(id);
  const ids = new Set(aliases.keys());
  const clock = (s) => {
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?/.exec(s);
    if (!m) return s;
    const t = Date.parse(s);
    if (Number.isFinite(t) && Math.abs(t - NOW) < 3 * 86_400_000) return '<clock>';
    return (m[4] !== '00' || (m[5] && Number(m[5]) !== 0)) ? `${m[1]}T<clock>` : s;
  };
  const fix = (v, key = '') => {
    if (v == null) return v;
    if (typeof v === 'string') {
      if (ids.has(v)) return label(v);
      let s = v.split(RUN).join('RUN');
      for (const id of ids) if (s.includes(id)) s = s.split(id).join(label(id));
      return clock(s);
    }
    if (typeof v === 'number' && v > 1.7e12 && Math.abs(v - NOW) < 3 * 86_400_000) return '<clock-ms>';
    if (Array.isArray(v)) {
      const list = v.map((x) => fix(x));
      return UNORDERED.test(key) ? list.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) : list;
    }
    if (typeof v === 'object') {
      if (typeof v.toDate === 'function') return '<timestamp>';
      return Object.fromEntries(Object.keys(v).sort().map((k) => [fix(k), fix(v[k], k)]));
    }
    return v;
  };
  return fix(value);
}

// ── Leftovers of an interrupted run (`--cleanup`) ──────────────────────────
// Every run's ids start with "gg" + a base-36 time and "_" (users) or "-"
// (services). Finds them by id range and removes them with their matters.
async function cleanupLeftovers() {
  const byPrefix = async (col) => (await db.collection(col).orderBy('__name__').startAt('gg').endAt('gg\uf8ff').get()).docs
    .filter((d) => /^gg[0-9a-z]+[_-]/.test(d.id));
  for (const d of await byPrefix('users')) made.users.add(d.id);
  for (const d of await byPrefix('workflowDefinitions')) made.defs.push(d.id);
  log(`leftovers: ${made.users.size} users, ${made.defs.length} services`);
  await cleanup();
}
if (process.argv.includes('--cleanup')) {
  await cleanupLeftovers();
  process.exit(0);
}

// A crash inside the code under test must still remove what this run made.
let cleaning = null;
const crash = async (err) => {
  console.error('[gst-golden] CRASHED:', err?.stack ?? err);
  cleaning ??= cleanup().catch((e) => log('cleanup error', e?.message));
  await cleaning;
  process.exit(1);
};
process.on('uncaughtException', crash);
process.on('unhandledRejection', crash);

// ── Main ───────────────────────────────────────────────────────────────────
let result;
let failed = null;
const SET = argv.set === 'prod' ? 'prod' : 'synthetic';
let prodRead = null; // { collection: [ids] } the clone read from production
let prodBefore = null;
try {
  if (SET === 'prod') {
    const cloned = await cloneProd();
    prodRead = cloned.read;
    prodBefore = await PROD.fingerprint(prodRead);
    result = await prodScenarios(cloned);
  } else {
    result = await scenarios(await setup());
  }
} catch (err) {
  failed = err;
} finally {
  await cleanup().catch((e) => log('cleanup error', e?.message));
}
if (prodBefore) {
  const after = await PROD.fingerprint(prodRead);
  const changed = Object.keys(prodBefore).filter((c) => prodBefore[c] !== after[c]);
  if (changed.length) {
    console.error(`[gst-golden] A production document the clone read changed during the run (${changed.join(', ')}). The harness never writes to production; check for real use at the same time, and re-run.`);
    process.exit(5);
  }
  log('production unchanged: every production document the clone read has the same update time before and after the run');
}
if (failed) {
  console.error('[gst-golden] FAILED:', failed?.stack ?? failed);
  process.exit(1);
}
const body = normalise({ ranOn: indiaDate(), set: SET, scenarios: result });
fs.writeFileSync(argv.out, `${JSON.stringify(body, null, 2)}\n`);
log(`written ${argv.out} (${Object.keys(result).length} results, ${made.tasks.size} matters)`);
process.exit(0);
