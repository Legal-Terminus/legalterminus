import { test, expect } from './fixtures';
import {
  apiAs, deleteDefinition, deleteMatter, getMatter, getWorksheetSheet, listWorksheet, restoreWorksheetColumns,
  type WsRecordLite, type WsSheetLite,
} from './api';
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
let tdsBefore: WsSheetLite | null = null;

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
        // LT #400: an authored last task marked final, as the firm's TDS / EPF / ESI workflows end.
        { stepNumber: 3, title: 'Update the TDS register', type: 'final' },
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
  if (tdsBefore) await restoreWorksheetColumns(tdsBefore).catch(() => {});
  {
    const a = await admin();
    for (const r of await listWorksheet('admin', 'tds').catch(() => [] as WsRecordLite[])) {
      if (String(r.values.period ?? '').endsWith(fy(year))) await a.delete(`/api/worksheets/sheets/tds/records/${r.id}`).catch(() => {});
    }
    await a.dispose();
  }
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
  // LT #400: the setting saved as one `filingStep` reads as one filing date named "Filing".
  await expect(adminPage.getByLabel('Filing date 1 task')).toHaveValue('2');
  await expect(adminPage.getByLabel('Filing date 1 name')).toHaveValue('Filing');
  // LT #400: the authored last task (a final step) can take the filing date.
  const filingOptions = await adminPage.getByLabel('Filing date 1 task').locator('option').allTextContents();
  expect(filingOptions).toContain('Update the TDS register');
  await expect(adminPage.getByLabel('Remind the client on day')).toHaveValue('5');
  // Its two emails are editable with the others.
  const a = await admin();
  const { defs } = await (await a.get('/api/settings/email-templates')).json() as { defs: Record<string, { label: string }> };
  await a.dispose();
  expect(defs[`recurring__${KEY}__request`]?.label).toContain(NAME);
  expect(defs[`recurring__${KEY}__reminder`]?.label).toContain(NAME);
});

test('#400 (8 Dec): an admin adds a second filing date, on another task, with its own name', async ({ adminPage }) => {
  await adminPage.goto(`services/${KEY}`);
  await expect(adminPage.getByLabel('Filing date 1 task')).toHaveValue('2', { timeout: 30_000 });
  await adminPage.getByLabel('Filing date 1 name').fill('Return');
  await adminPage.getByRole('button', { name: 'Add a filing date' }).click();
  // A task already used is not offered again.
  const second = adminPage.getByLabel('Filing date 2 task');
  expect(await second.locator('option').allTextContents()).not.toContain('Return filed');
  await second.selectOption({ label: 'Update the TDS register' });
  await adminPage.getByLabel('Filing date 2 name').fill('Register');
  await adminPage.getByTestId('repeats-filing-dates').locator('xpath=ancestor::div[contains(@class,"space-y-4")][1]')
    .getByRole('button', { name: 'Save', exact: true }).click();
  await expect(adminPage.getByText('Saved. Clients you switch on').first()).toBeVisible({ timeout: 20_000 });
  const a = await admin();
  try {
    const { services } = await (await a.get('/api/service-config/recurring')).json() as { services: { id: string; filingSteps: { step: number; label: string }[] }[] };
    expect(services.find((x) => x.id === KEY)?.filingSteps).toEqual([{ step: 2, label: 'Return' }, { step: 3, label: 'Register' }]);
    // Two filing dates on one task are refused.
    const bad = await a.put(`/api/service-config/${CATEGORY}/${KEY}/recurring`, { data: { frequency: 'quarterly', filingSteps: [{ step: 2, label: 'A' }, { step: 2, label: 'B' }] } });
    expect(bad.status()).toBe(400);
    // Back to one, as the later tests expect.
    const res = await a.put(`/api/service-config/${CATEGORY}/${KEY}/recurring`, { data: { frequency: 'quarterly', filingStep: 2, reminderDay: 5, dueKeys: ['tds_payment'] } });
    expect(res.ok(), await res.text()).toBeTruthy();
  } finally { await a.dispose(); }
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

// LT #403 (12 Dec): the reminder can go N days after the matter opens instead.
test('#403 (12 Dec): reminder N days after the matter opens, set on the Repeats card', async ({ adminPage }) => {
  await adminPage.goto(`services/${KEY}`);
  await expect(adminPage.getByLabel('Remind the client', { exact: true })).toHaveValue('day', { timeout: 30_000 });
  await adminPage.getByLabel('Remind the client', { exact: true }).selectOption('after');
  await adminPage.getByLabel('Days after the matter opens').fill('5');
  await adminPage.getByTestId('repeats-reminder').locator('xpath=ancestor::div[contains(@class,"space-y-4")][1]')
    .getByRole('button', { name: 'Save', exact: true }).click();
  await expect(adminPage.getByText('Saved. Clients you switch on').first()).toBeVisible({ timeout: 20_000 });
  const a = await admin();
  try {
    const { services } = await (await a.get('/api/service-config/recurring')).json() as { services: { id: string; reminderDay: number | null; reminderAfterDays: number | null }[] };
    const mine = services.find((x) => x.id === KEY);
    expect(mine?.reminderAfterDays).toBe(5);
    expect(mine?.reminderDay).toBeNull();
    // Q1 opened today (real time) and its data never came: due 5 days from today, India time.
    const q1 = matters[0];
    const day = (n: number) => new Date(Date.now() + 330 * 60_000 + n * 86_400_000).toISOString().slice(0, 10);
    expect((await runReminders(day(4))).reminded.map((r) => r.taskId)).not.toContain(q1);
    expect((await runReminders(day(5))).reminded.map((r) => r.taskId)).toContain(q1);
    expect((await runReminders(day(6))).reminded.map((r) => r.taskId)).not.toContain(q1);
    // Both at once are refused; back to the 5th for the later tests.
    expect((await a.put(`/api/service-config/${CATEGORY}/${KEY}/recurring`, { data: { frequency: 'quarterly', reminderDay: 5, reminderAfterDays: 5 } })).status()).toBe(400);
    const res = await a.put(`/api/service-config/${CATEGORY}/${KEY}/recurring`, { data: { frequency: 'quarterly', filingStep: 2, reminderDay: 5, dueKeys: ['tds_payment'] } });
    expect(res.ok(), await res.text()).toBeTruthy();
  } finally { await a.dispose(); }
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

test('the TDS Sheet linked to the service: one row per quarter, filled from the tasks, the client\'s details carried forward', async () => {
  tdsBefore = await getWorksheetSheet('company', 'tds');
  await restoreWorksheetColumns({
    ...tdsBefore, linkedServices: [...tdsBefore.linkedServices, KEY],
    filledFrom: { tds_data_received: { kind: 'step_done', step: 1 }, salary_filing_date: { kind: 'step_filing_date', step: 2 } },
  });
  // The run's far-future year makes each quarter's Return Period unique to this run.
  const rowOf = async (quarter: string): Promise<WsRecordLite | undefined> => {
    const a = await admin();
    await a.get('/api/worksheets/sheets/tds/records?limit=1'); // opening the sheet runs the sync
    await a.dispose();
    return (await listWorksheet('admin', 'tds')).find((r) => r.values.period === `${quarter} ${fy(year)}`);
  };
  let q2: WsRecordLite | undefined;
  await expect(async () => { q2 = await rowOf('Q2'); expect(q2).toBeTruthy(); }).toPass({ timeout: 30_000 });
  const q1 = await rowOf('Q1');
  expect(q1?.values.period).toBe(`Q1 ${fy(year)}`);
  expect(q2!.values.period).toBe(`Q2 ${fy(year)}`);
  // Q2's first task was completed above; Q1's was not.
  expect(q2!.values.tds_data_received).toBe('Yes');
  expect(q1?.values.tds_data_received).toBe('No');

  // A person types the TAN on Q2; the next quarter's row starts with it.
  const a = await admin();
  const tan = `TAN${String(Date.now()).slice(-7)}`;
  const res = await a.patch(`/api/worksheets/sheets/tds/records/${q2!.id}`, { data: { values: { tan, it_password: `IT-${RUN}` } } });
  expect(res.ok(), await res.text()).toBeTruthy();
  await a.dispose();
  const q3 = (await runPeriods(`${year + 1}-01-01`)).opened.filter((o) => o.family === KEY);
  expect(q3.map((o) => o.period)).toEqual([`${fy(year)}-Q3`]);
  matters.push(q3[0].taskId);
  await new Promise((r) => setTimeout(r, 16_000)); // past the sync's 15-second recency window
  let row3: WsRecordLite | undefined;
  await expect(async () => { row3 = await rowOf('Q3'); expect(row3).toBeTruthy(); }).toPass({ timeout: 30_000 });
  expect(row3!.values.period).toBe(`Q3 ${fy(year)}`);
  expect(row3!.values.tan).toBe(tan);

  // LT #398 (9 Dec): a later change to the client's details on Q2 reaches Q3;
  // a password cleared on Q2 is cleared on Q3 too. Return Period never moves.
  const b = await admin();
  let r = await b.patch(`/api/worksheets/sheets/tds/records/${q2!.id}`, { data: { values: { user_id: `U-${RUN}`, traces_password: `TP-${RUN}` } } });
  expect(r.ok(), await r.text()).toBeTruthy();
  // The passwords are sealed (LT #398, 12 Dec): listed only as "set", read through reveal.
  const reveal = async (id: string, f: string) => {
    const x = await b.post(`/api/worksheets/sheets/tds/records/${id}/secrets/${f}/reveal`);
    return x.ok() ? ((await x.json()) as { value: string; loginUrl: string | null }) : null;
  };
  let now3 = (await listWorksheet('admin', 'tds')).find((x) => x.id === row3!.id);
  expect(now3?.values.user_id).toBe(`U-${RUN}`);
  expect(now3?.values.traces_password).toBeUndefined();
  expect((now3 as unknown as { secretsSet?: Record<string, boolean> })?.secretsSet?.traces_password).toBe(true);
  const revealed = await reveal(row3!.id, 'traces_password');
  expect(revealed?.value).toBe(`TP-${RUN}`);
  expect(revealed?.loginUrl).toBeNull(); // only the GST password opens a portal
  expect(now3?.values.period).toBe(`Q3 ${fy(year)}`);
  // The IT password typed on Q2 before Q3 opened came across sealed.
  expect((await reveal(row3!.id, 'it_password'))?.value).toBe(`IT-${RUN}`);
  r = await b.patch(`/api/worksheets/sheets/tds/records/${q2!.id}`, { data: { values: { traces_password: '' } } });
  expect(r.ok(), await r.text()).toBeTruthy();
  now3 = (await listWorksheet('admin', 'tds')).find((x) => x.id === row3!.id);
  expect(await reveal(row3!.id, 'traces_password')).toBeNull();
  expect(now3?.values.user_id).toBe(`U-${RUN}`);
  // Q1 is earlier: untouched.
  expect((await listWorksheet('admin', 'tds')).find((x) => x.id === q1!.id)?.values.user_id ?? null).not.toBe(`U-${RUN}`);
  await b.dispose();
});

// LT #398 (12 Dec): the TAN is the client's — entered on their profile, it fills every quarter's row.
test('#398 (12 Dec): the TAN on the client profile fills the TDS Sheet rows', async () => {
  const tan = `PROF${String(Date.now()).slice(-6)}`;
  const a = await admin();
  try {
    let res = await a.patch(`/api/portal/users/${client()}`, { data: { tanNumber: tan } });
    expect(res.ok(), await res.text()).toBeTruthy();
    await new Promise((r) => setTimeout(r, 16_000)); // past the sync's 15-second recency window
    await expect(async () => {
      await a.get('/api/worksheets/sheets/tds/records?limit=1'); // opening the sheet runs the sync
      const rows = (await listWorksheet('admin', 'tds')).filter((r) => String(r.values.period ?? '').endsWith(fy(year)));
      expect(rows.length).toBeGreaterThanOrEqual(3);
      for (const r of rows) expect(r.values.tan).toBe(tan);
    }).toPass({ timeout: 40_000 });
    res = await a.patch(`/api/portal/users/${client()}`, { data: { tanNumber: '' } });
    expect(res.ok(), await res.text()).toBeTruthy();
  } finally {
    await a.patch(`/api/portal/users/${client()}`, { data: { tanNumber: '' } }).catch(() => {});
    await a.dispose();
  }
});

test('stop on the matter switches the client off for this service only', async () => {
  const a = await admin();
  try {
    const res = await a.put(`/api/tasks/${matters[1]}/gst-auto-creation`, { data: { on: false } });
    expect(res.ok(), await res.text()).toBeTruthy();
    expect((await res.json()).gstAutoCreation).toBeNull();
    expect((await runPeriods(`${year + 1}-04-01`)).opened.filter((o) => o.family === KEY)).toHaveLength(0);
  } finally { await a.dispose(); }
});

test('the client profile lists the service under Other recurring services', async ({ adminPage }) => {
  await adminPage.goto(`users/edit/client/${client()}`);
  const row = adminPage.getByTestId('client-recurring-services');
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(row.getByLabel(NAME)).toBeVisible();
});

test('a frequency the client chooses gets a request and a reminder email per frequency, with the period fill-ins', async () => {
  const a = await admin();
  try {
    let res = await a.put(`/api/service-config/${CATEGORY}/${KEY}/recurring`, { data: { frequency: 'client', filingStep: 2, reminderDay: 5, dueKeys: ['tds_payment'] } });
    expect(res.ok(), await res.text()).toBeTruthy();
    const { defs } = await (await a.get('/api/settings/email-templates')).json() as { defs: Record<string, { label: string; placeholders: string[] }> };
    for (const kind of ['request', 'reminder']) {
      for (const f of ['monthly', 'quarterly']) {
        expect(defs[`recurring__${KEY}__${kind}_${f}`]?.label).toContain(f);
      }
      expect(defs[`recurring__${KEY}__${kind}`]).toBeUndefined();
    }
    expect(defs[`recurring__${KEY}__request_quarterly`].placeholders).toEqual(expect.arrayContaining(['quarterName', 'periodRange', 'financialYear', 'monthName']));
    res = await a.put(`/api/service-config/${CATEGORY}/${KEY}/recurring`, { data: { frequency: 'quarterly', filingStep: 2, reminderDay: 5, dueKeys: ['tds_payment'] } });
    expect(res.ok(), await res.text()).toBeTruthy();
  } finally { await a.dispose(); }
});

test('#399: the statutory calendar shows March\'s TDS payment due 30 April', async ({ adminPage }) => {
  const a = await admin();
  const march = await (await a.get('/api/settings/statutory-calendar?month=2027-03')).json() as { rows: { key: string; resolved: string | null }[] };
  const july = await (await a.get('/api/settings/statutory-calendar?month=2027-07')).json() as { rows: { key: string; resolved: string | null }[] };
  await a.dispose();
  expect(march.rows.find((r) => r.key === 'tds_payment')?.resolved).toBe('2027-04-30');
  expect(july.rows.find((r) => r.key === 'tds_payment')?.resolved).toBe('2027-08-07');
  await adminPage.goto('settings/statutory-calendar');
  await expect(adminPage.getByText('March periods: day 30').first()).toBeVisible({ timeout: 30_000 });
});
