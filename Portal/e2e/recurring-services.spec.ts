import { test, expect } from './fixtures';
import { apiAs, deleteDefinition, deleteMatter, getMatter } from './api';
import { env } from './helpers';

/**
 * LT #398–#403 — any service can repeat per period, the way GST returns do.
 * The spec makes its own quarterly service (a workflow + a catalog entry), sets
 * it to repeat with a filing task and a reminder on the 5th, switches the test
 * client on, and drives the period run and the reminder run "as of" dates in a
 * far-future year so nothing collides. Everything is switched off afterwards.
 */
test.describe.configure({ mode: 'serial' });

const RUN = `e2erec${Date.now().toString(36)}`;
const KEY = `${RUN}-svc`;
const NAME = `E2E Quarterly Return ${RUN}`;
const CATEGORY = 'company-registration';
const year = 2100 + Math.floor(Math.random() * 800);
const fy = (y: number) => `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
const client = () => env('E2E_CLIENT_UID');
let defId = '';
const matters: string[] = [];

async function admin() { return apiAs('admin'); }

async function runPeriods(asOf: string) {
  const a = await admin();
  try {
    const res = await a.post('/api/internal/run-gst-returns', { data: { asOf, clientUid: client() } });
    expect(res.ok(), await res.text()).toBeTruthy();
    return (await res.json()) as { opened: { taskId: string; period: string; family?: string }[] };
  } finally { await a.dispose(); }
}

async function runReminders(asOf: string) {
  const a = await admin();
  try {
    const res = await a.post('/api/internal/run-recurring-reminders', { data: { asOf, clientUid: client() } });
    expect(res.ok(), await res.text()).toBeTruthy();
    return (await res.json()) as { reminded: { taskId: string }[] };
  } finally { await a.dispose(); }
}

test.beforeAll(async () => {
  const a = await admin();
  try {
    defId = `e2e-rec-${Date.now()}`;
    let res = await a.post('/api/workflow-definitions', { data: {
      id: defId, name: NAME, initialStep: 1, serviceKeys: [KEY],
      steps: [
        { stepNumber: 1, title: 'Collect the quarter\'s data from the client', type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 2 }] },
        { stepNumber: 2, title: 'Return filed', type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 3 }] },
        { stepNumber: 3, title: 'Done', type: 'final' },
      ],
    } });
    expect(res.ok(), await res.text()).toBeTruthy();
    res = await a.post(`/api/service-config/${CATEGORY}`, { data: { key: KEY, displayName: NAME } });
    expect(res.ok(), await res.text()).toBeTruthy();
    res = await a.put(`/api/service-config/${CATEGORY}/${KEY}/recurring`, { data: { frequency: 'quarterly', filingStep: 2, reminderDay: 5, dueKeys: ['tds_payment'] } });
    expect(res.ok(), await res.text()).toBeTruthy();
  } finally { await a.dispose(); }
});

test.afterAll(async () => {
  const a = await admin();
  await a.put(`/api/portal/users/${client()}/recurring`, { data: { serviceKey: KEY, frequency: null } }).catch(() => {});
  await a.put(`/api/service-config/${CATEGORY}/${KEY}/recurring`, { data: { frequency: null } }).catch(() => {});
  await a.patch(`/api/service-config/${CATEGORY}/${KEY}`, { data: { active: false } }).catch(() => {});
  await a.dispose();
  for (const id of matters) await deleteMatter(id).catch(() => {});
  if (defId) await deleteDefinition(defId).catch(() => {});
});

test('an admin sets a service to repeat on its Repeats card', async ({ adminPage }) => {
  await adminPage.goto(`services/${KEY}`);
  await expect(adminPage.getByText('Repeats', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
  await expect(adminPage.getByLabel('Repeats')).toHaveValue('quarterly');
  await expect(adminPage.getByLabel('Filing date recorded at')).toHaveValue('2');
  await expect(adminPage.getByLabel('Remind the client on day')).toHaveValue('5');
  // Its two emails are editable with the others.
  const a = await admin();
  const { defs } = await (await a.get('/api/settings/email-templates')).json() as { defs: Record<string, { label: string }> };
  await a.dispose();
  expect(defs[`recurring__${KEY}__request`]?.label).toContain(NAME);
  expect(defs[`recurring__${KEY}__reminder`]?.label).toContain(NAME);
});

test('a client switched on gets one matter per quarter; the first waits for approval, the next opens approved', async () => {
  const a = await admin();
  const res = await a.put(`/api/portal/users/${client()}/recurring`, { data: { serviceKey: KEY, frequency: 'quarterly' } });
  expect(res.ok(), await res.text()).toBeTruthy();
  await a.dispose();

  // The client switched on "today"; the run only opens periods from then on, so
  // a far-future 1 July opens Q1 of that year.
  const first = await runPeriods(`${year}-07-01`);
  const mine = first.opened.filter((o) => o.family === KEY);
  expect(mine.map((o) => o.period)).toEqual([`${fy(year)}-Q1`]);
  matters.push(mine[0].taskId);
  const m1 = await getMatter(mine[0].taskId);
  expect(m1.serviceName).toBe(`${NAME} - Q1 ${fy(year)}`);
  expect(m1.status).toBe('pending_admin_approval');
  expect((m1.filingPeriod as { family?: string }).family).toBe(KEY);
  // Never twice for one period.
  expect((await runPeriods(`${year}-07-02`)).opened.filter((o) => o.family === KEY)).toHaveLength(0);

  const ad = await admin();
  expect((await ad.post(`/api/tasks/${mine[0].taskId}/approve`)).ok()).toBeTruthy();
  await ad.dispose();
  const next = (await runPeriods(`${year}-10-01`)).opened.filter((o) => o.family === KEY);
  expect(next.map((o) => o.period)).toEqual([`${fy(year)}-Q2`]);
  matters.push(next[0].taskId);
  const m2 = await getMatter(next[0].taskId);
  // Approved automatically: live ('pending' until work starts), never waiting for approval.
  expect(m2.status).not.toBe('pending_admin_approval');
  expect(m2.autoApprovedAt).toBeTruthy();
});

test('#403: on the 5th the client is reminded once while the data has not come', async () => {
  const q2 = matters[1];
  expect((await runReminders(`${year}-10-04`)).reminded.map((r) => r.taskId)).not.toContain(q2);
  expect((await runReminders(`${year}-10-05`)).reminded.map((r) => r.taskId)).toContain(q2);
  expect((await runReminders(`${year}-10-06`)).reminded.map((r) => r.taskId)).not.toContain(q2);
  const a = await admin();
  const { data: events } = await (await a.get(`/api/tasks/${q2}/events`)).json() as { data: { type: string }[] };
  await a.dispose();
  expect(events.filter((e) => e.type === 'REMINDER_SENT')).toHaveLength(1);
});

test('the filing task cannot be completed without its filing date', async () => {
  const q2 = matters[1];
  const a = await admin();
  try {
    let res = await a.post(`/api/tasks/${q2}/transition`, { data: { event: { type: 'COMPLETE_STEP' } } });
    expect(res.ok(), await res.text()).toBeTruthy();
    res = await a.post(`/api/tasks/${q2}/transition`, { data: { event: { type: 'COMPLETE_STEP' } } });
    expect(res.status()).toBe(409);
    expect((await res.json()).code).toBe('FILING_DATE_REQUIRED');
    const m = await (await a.get(`/api/tasks/${q2}`)).json();
    expect(m.gstFilingPeriodLabel).toBe(`Q2 ${fy(year)}`);
    expect(m.recurringService?.id).toBe(KEY);
  } finally { await a.dispose(); }
});

test('stop on the matter switches the client off for this service only', async () => {
  const a = await admin();
  try {
    const res = await a.put(`/api/tasks/${matters[1]}/gst-auto-creation`, { data: { on: false } });
    expect(res.ok(), await res.text()).toBeTruthy();
    expect((await res.json()).gstAutoCreation).toBeNull();
    expect((await runPeriods(`${year + 1}-01-01`)).opened.filter((o) => o.family === KEY)).toHaveLength(0);
  } finally { await a.dispose(); }
});

test('the client profile lists the service under Other recurring services', async ({ adminPage }) => {
  await adminPage.goto(`users/edit/client/${client()}`);
  const row = adminPage.getByTestId('client-recurring-services');
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(row.getByLabel(NAME)).toBeVisible();
});
