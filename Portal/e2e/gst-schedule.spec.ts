import { test, expect } from './fixtures';
import { apiAs, deleteMatter, getMatter, listWorksheet, type WsRecordLite } from './api';
import { env } from './helpers';

/**
 * LT #383 / #385 / #386 / #387 — how GST return matters repeat.
 *
 *  #383  only a client's FIRST GST return matter waits for admin approval; the
 *        GST schedule opens the next ones already approved.
 *  #385  Create Matter can start from an earlier month: one matter per period
 *        up to now, none twice.
 *  #386  "Stop auto-creation" on a GST matter switches the client's schedule off
 *        (and Resume back on). "Repeats" on a GST matter switches it on instead
 *        of arming the general recurring-matter copy (which made two a month).
 *  #387  GST User ID, password and Constitution carry to the client's later
 *        rows of the GST Return Filing sheet; a password can be removed.
 *
 * Sweep runs use far-future dates (`asOf`), so they never meet a real period.
 * Back-period matters use an organisation unique to the run, so they never
 * collide with another matter of the test client.
 */
test.describe.configure({ mode: 'serial' });

const RUN = `E2E${Date.now().toString(36).toUpperCase()}`;
const ORG = `${RUN} Backdated LLP`;
const clientUid = () => env('E2E_CLIENT_UID');
const matters: string[] = [];
let tempDefId: string | null = null;
let frequencyBefore: '' | 'monthly' | 'quarterly' = '';

async function setFrequency(value: '' | 'monthly' | 'quarterly') {
  const admin = await apiAs('admin');
  try {
    const res = await admin.patch(`/api/portal/users/${clientUid()}`, { data: { gstReturnFrequency: value } });
    expect(res.ok(), await res.text()).toBeTruthy();
  } finally { await admin.dispose(); }
}
async function clientFrequency(): Promise<string | null> {
  const admin = await apiAs('admin');
  try {
    const u = await (await admin.get(`/api/portal/users/${clientUid()}`)).json();
    return (u.user ?? u).gstReturnFrequency ?? null;
  } finally { await admin.dispose(); }
}
async function runAsOf(asOf: string) {
  const admin = await apiAs('admin');
  try {
    const res = await admin.post('/api/internal/run-gst-returns', { data: { asOf, clientUid: clientUid() } });
    expect(res.ok(), await res.text()).toBeTruthy();
    return (await res.json()) as { opened: { taskId: string; period: string }[] };
  } finally { await admin.dispose(); }
}

/** Month keys counting back from the period being filed now (India): 0 = last month. */
function monthBack(n: number): { key: string; title: string } {
  const ist = new Date(Date.now() + 330 * 60_000);
  const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - 1 - n, 1));
  return {
    key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
    title: `${d.toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' })} ${d.getUTCFullYear()}`,
  };
}

test.beforeAll(async () => {
  frequencyBefore = ((await clientFrequency()) ?? '') as typeof frequencyBefore;
  const admin = await apiAs('admin');
  try {
    const defs = await (await admin.get('/api/workflow-definitions')).json() as { serviceKeys?: string[] }[];
    if (!defs.some((d) => d.serviceKeys?.includes('gst-returns'))) {
      tempDefId = `e2e-gstsched-${Date.now()}`;
      const res = await admin.post('/api/workflow-definitions', { data: {
        id: tempDefId, name: `E2E GST Return Filing ${RUN}`, initialStep: 1, serviceKeys: ['gst-returns'],
        steps: [
          { stepNumber: 1, title: 'Data received from client', type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 2 }] },
          { stepNumber: 2, title: 'GSTR-1 filed', type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 3 }] },
          { stepNumber: 3, title: 'Done', type: 'final' },
        ],
      } });
      expect(res.ok(), await res.text()).toBeTruthy();
    }
  } finally { await admin.dispose(); }
});

test.afterAll(async () => {
  await setFrequency(frequencyBefore).catch(() => {});
  for (const id of matters) await deleteMatter(id).catch(() => {});
  const admin = await apiAs('admin');
  for (const sheet of ['gst_return_monthly', 'gst_return_quarterly']) {
    const rows = await listWorksheet('admin', sheet).catch(() => [] as WsRecordLite[]);
    for (const r of rows) if (String(r.values.client_name ?? '').includes(RUN)) await admin.delete(`/api/worksheets/sheets/${sheet}/records/${r.id}`).catch(() => {});
  }
  if (tempDefId) await admin.delete(`/api/workflow-definitions/${tempDefId}`).catch(() => {});
  await admin.dispose();
});

const year = 2100 + Math.floor(Math.random() * 800);

test('#383 the first GST matter waits for approval; once approved, the next month opens already approved', async () => {
  await setFrequency('monthly');
  const first = await runAsOf(`${year}-03-01`);
  expect(first.opened).toHaveLength(1);
  const firstId = first.opened[0].taskId;
  matters.push(firstId);
  const m1 = await getMatter(firstId);
  // QA may already hold an approved GST matter for the test client; then even
  // this one opens approved, which is the rule itself.
  if (m1.status === 'pending_admin_approval') {
    const admin = await apiAs('admin');
    const ok = await admin.post(`/api/tasks/${firstId}/approve`, { data: {} });
    expect(ok.ok(), await ok.text()).toBeTruthy();
    await admin.dispose();
  }

  const next = await runAsOf(`${year}-04-01`);
  expect(next.opened.map((o) => o.period)).toEqual([`${year}-03`]);
  matters.push(next.opened[0].taskId);
  const m2 = await getMatter(next.opened[0].taskId);
  // Out of the approval queue: live like any approved matter (not awaiting approval).
  expect(m2.status).not.toBe('pending_admin_approval');
  expect(m2.autoApprovedAt).toBeTruthy();
  expect(m2.paymentStatus).toBe('not_paid');
  const admin = await apiAs('admin');
  const events = await (await admin.get(`/api/tasks/${next.opened[0].taskId}/events`)).json();
  await admin.dispose();
  expect(JSON.stringify(events)).toContain('Approved automatically');
});

test('#386 Stop auto-creation on a GST matter: the schedule stops; Resume starts it again', async ({ adminPage }) => {
  const taskId = matters[matters.length - 1];
  await adminPage.goto(`tasks/${taskId}`);
  const box = adminPage.getByTestId('gst-auto-creation').filter({ visible: true });
  await expect(box).toContainText('Auto-creation: Monthly', { timeout: 20_000 });
  await box.getByRole('button', { name: 'Stop auto-creation' }).click();
  const dialog = adminPage.getByRole('dialog');
  await expect(dialog).toContainText('No more GST return matters will be created automatically');
  await dialog.getByRole('button', { name: 'Stop auto-creation' }).click();
  await expect(box).toContainText('Auto-creation stopped', { timeout: 15_000 });

  expect(await clientFrequency()).toBeNull();
  expect((await runAsOf(`${year}-05-01`)).opened).toEqual([]);
  // The matter itself is untouched.
  expect((await getMatter(taskId)).status).not.toBe('cancelled');

  await box.getByRole('button', { name: /Resume/ }).click();
  await expect(box).toContainText('Auto-creation: Monthly', { timeout: 15_000 });
  expect(await clientFrequency()).toBe('monthly');
  const resumed = await runAsOf(`${year}-06-01`);
  expect(resumed.opened.map((o) => o.period)).toEqual([`${year}-05`]);
  matters.push(resumed.opened[0].taskId);
});

test('#386 only admins and managers can stop it; a non-GST matter has no such switch', async () => {
  const taskId = matters[0];
  for (const role of ['team', 'client'] as const) {
    const who = await apiAs(role);
    expect((await who.put(`/api/tasks/${taskId}/gst-auto-creation`, { data: { on: false } })).status()).toBe(403);
    await who.dispose();
  }
  const manager = await apiAs('manager');
  expect((await manager.put(`/api/tasks/${taskId}/gst-auto-creation`, { data: { on: true } })).ok()).toBeTruthy();
  await manager.dispose();
});

test('#386 "Repeats: Monthly" on a GST matter switches the client schedule on, and arms no copy of its own', async () => {
  await setFrequency('');
  const admin = await apiAs('admin');
  try {
    const res = await admin.post('/api/tasks', { data: {
      clientUid: clientUid(), serviceKey: 'gst-returns', organisation: `${RUN} Repeats Pvt Ltd`, recurrence: 'monthly',
      paymentStatus: 'fully_paid', totalCost: 1000, amountReceived: 1000, paymentMode: 'E2E',
    } });
    expect(res.ok(), await res.text()).toBeTruthy();
    const id = (await res.json()).id as string;
    matters.push(id);
    const m = await getMatter(id);
    expect(m.recurrence ?? null).toBeNull();
    expect(m.recurrenceNextDueAt ?? null).toBeNull();
    expect(m.gstFrequency).toBe('monthly');
    expect(await clientFrequency()).toBe('monthly');
  } finally { await admin.dispose(); }
});

let backIds: string[] = [];

test('#385 a GST matter started three months back creates one matter per month up to now; only the first waits for approval', async () => {
  const start = monthBack(2);
  const admin = await apiAs('admin');
  try {
    const res = await admin.post('/api/tasks', { data: {
      clientUid: clientUid(), serviceKey: 'gst-returns', organisation: ORG, paymentStatus: 'not_paid', gstStartPeriod: start.key,
    } });
    expect(res.status(), await res.text()).toBe(201);
    const body = await res.json() as { id: string; created: { id: string; period: string; status: string }[] };
    backIds = body.created.map((c) => c.id);
    matters.push(...backIds);
    expect(body.created.map((c) => c.period)).toEqual([monthBack(2).title, monthBack(1).title, monthBack(0).title]);
    expect(body.created.map((c) => c.status === 'pending_admin_approval')).toEqual([true, false, false]);
    expect(body.id).toBe(backIds[0]);
    const tags = await Promise.all(backIds.map(async (id) => (await getMatter(id)).gstFilingPeriodLabel));
    expect(tags).toEqual([monthBack(2).title, monthBack(1).title, monthBack(0).title]);

    // Again from the same month: every period exists — nothing twice.
    const again = await admin.post('/api/tasks', { data: {
      clientUid: clientUid(), serviceKey: 'gst-returns', organisation: ORG, paymentStatus: 'not_paid', gstStartPeriod: start.key,
    } });
    expect(again.status()).toBe(409);
    expect((await again.json()).code).toBe('GST_PERIODS_EXIST');

    // A month further back than offered, or not yet ended, is refused.
    for (const bad of ['2001-01', '2999-01']) {
      const r = await admin.post('/api/tasks', { data: {
        clientUid: clientUid(), serviceKey: 'gst-returns', organisation: ORG, paymentStatus: 'not_paid', gstStartPeriod: bad,
      } });
      expect(r.status()).toBe(400);
    }
  } finally { await admin.dispose(); }
});

test('#385 Create Matter offers the starting month for a GST return service', async ({ adminPage }) => {
  await adminPage.goto('tasks');
  await adminPage.getByRole('button', { name: /^Create( Matter)?$/ }).filter({ visible: true }).first().click();
  const service = adminPage.getByLabel('Service', { exact: true });
  await expect(service).toBeVisible();
  await service.selectOption('gst-returns');
  const startSel = adminPage.getByLabel('Starting month');
  await expect(startSel).toBeVisible();
  await expect(startSel.locator('option').first()).toHaveText(`${monthBack(0).title} (current)`);
  await startSel.selectOption(monthBack(2).key);
  await expect(adminPage.getByTestId('gst-period-count')).toContainText(`3 matters will be created`);
});

/** The run's rows in the Monthly sheet, oldest period first. */
async function backRows(): Promise<WsRecordLite[]> {
  const admin = await apiAs('admin');
  await admin.get('/api/worksheets/sheets/gst_return_monthly/records?limit=1'); // runs the sync
  await admin.dispose();
  const order = [monthBack(2).title, monthBack(1).title, monthBack(0).title];
  const rows = (await listWorksheet('admin', 'gst_return_monthly')).filter((r) => r.values.client_name === ORG);
  return rows.sort((a, b) => order.indexOf(String(a.values.period)) - order.indexOf(String(b.values.period)));
}
async function revealPassword(id: string): Promise<string | null> {
  const admin = await apiAs('admin');
  try {
    const res = await admin.post(`/api/worksheets/sheets/gst_return_monthly/records/${id}/secrets/gst_password/reveal`);
    if (!res.ok()) return null;
    return (await res.json()).value ?? null;
  } finally { await admin.dispose(); }
}

test('#387 GST User ID, password and Constitution typed on a month carry to the later months; a later new row takes them too', async () => {
  let rows: WsRecordLite[] = [];
  await expect(async () => {
    rows = await backRows();
    expect(rows.map((r) => r.values.period)).toEqual([monthBack(2).title, monthBack(1).title, monthBack(0).title]);
  }).toPass({ timeout: 45_000 });

  const admin = await apiAs('admin');
  try {
    const res = await admin.patch(`/api/worksheets/sheets/gst_return_monthly/records/${rows[0].id}`, {
      data: { values: { gst_user_id: `${RUN.toLowerCase()}_gst`, gst_password: 'Pa55-word!', constitution: 'LLP' } },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  } finally { await admin.dispose(); }

  rows = await backRows();
  for (const r of rows.slice(1)) {
    expect(r.values.gst_user_id).toBe(`${RUN.toLowerCase()}_gst`);
    expect(r.values.constitution).toBe('LLP');
    expect(await revealPassword(r.id)).toBe('Pa55-word!');
  }

  // A row created later (here: the current month's, re-created) starts with them.
  const latestMatter = backIds[2];
  const admin2 = await apiAs('admin');
  try {
    await admin2.delete(`/api/worksheets/sheets/gst_return_monthly/records/${rows[2].id}`);
    await deleteMatter(latestMatter);
    matters.splice(matters.indexOf(latestMatter), 1);
    const res = await admin2.post('/api/tasks', { data: {
      clientUid: clientUid(), serviceKey: 'gst-returns', organisation: ORG, paymentStatus: 'not_paid', gstStartPeriod: monthBack(2).key,
    } });
    expect(res.status(), await res.text()).toBe(201);
    const body = await res.json() as { created: { id: string; period: string }[]; skipped: string[] };
    expect(body.created.map((c) => c.period)).toEqual([monthBack(0).title]);
    expect(body.skipped).toEqual([monthBack(2).title, monthBack(1).title]);
    matters.push(body.created[0].id);
    backIds[2] = body.created[0].id;
  } finally { await admin2.dispose(); }

  await expect(async () => {
    rows = await backRows();
    expect(rows).toHaveLength(3);
    expect(rows[2].values.gst_user_id).toBe(`${RUN.toLowerCase()}_gst`);
    expect(rows[2].values.constitution).toBe('LLP');
  }).toPass({ timeout: 45_000 });
  expect(await revealPassword(rows[2].id)).toBe('Pa55-word!');
});

test('#387 a password cleared and saved is removed, here and in the later months; earlier months keep theirs', async ({ adminPage }) => {
  const rows = await backRows();
  // Clear it on the MIDDLE month, through the edit form: the box shows the saved password.
  await adminPage.goto('reports/gst-returns');
  await expect(adminPage.getByRole('heading', { name: 'GST Return Filing' })).toBeVisible();
  await adminPage.getByLabel('Return filing', { exact: true }).selectOption({ label: 'Monthly' });
  await adminPage.getByLabel('Return period', { exact: true }).selectOption({ label: monthBack(1).title });
  await adminPage.getByLabel('Search this sheet').fill(RUN);
  const tr = adminPage.locator('tr', { hasText: ORG });
  await expect(tr).toHaveCount(1, { timeout: 30_000 });
  await tr.getByRole('button', { name: 'Open record' }).click();
  const box = adminPage.getByLabel('GST Pswd', { exact: true });
  await expect(box).toHaveValue('Pa55-word!', { timeout: 15_000 });
  await box.fill('');
  await adminPage.getByRole('button', { name: 'Save changes' }).click();

  await expect(async () => {
    expect(await revealPassword(rows[1].id)).toBeNull();
    expect(await revealPassword(rows[2].id)).toBeNull();
  }).toPass({ timeout: 15_000 });
  expect(await revealPassword(rows[0].id)).toBe('Pa55-word!');
  // The user id stays where it was.
  expect((await backRows())[1].values.gst_user_id).toBe(`${RUN.toLowerCase()}_gst`);
});
