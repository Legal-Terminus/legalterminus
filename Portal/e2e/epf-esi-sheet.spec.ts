import { test, expect } from './fixtures';
import {
  apiAs, createMatter, deleteDefinition, deleteMatter, getWorksheetSheet, listWorksheet, restoreWorksheetColumns,
  type WsRecordLite, type WsSheetLite,
} from './api';
import { env } from './helpers';

/**
 * LT #446 (12 Dec) — the EPF & ESI Sheet: the firm's columns, a monthly Return
 * Period filter, rows filled from a linked service's matters (EPF No. from the
 * client's profile, Data Received / EPF Return Status from tasks, Work Status
 * from the matter) and sealed passwords. The spec links its own service for
 * the run and puts everything back.
 */
test.describe.configure({ mode: 'serial' });

const RUN = `E2E${Date.now().toString(36).toUpperCase()}`;
const SERVICE = `e2e-epf-esi-${Date.now()}`;
const ORG = `${RUN} Payroll Pvt Ltd`;
const EPF = `ORMUM${String(Date.now()).slice(-7)}000`;
let defId = '';
let matterId = '';
let before: WsSheetLite;

const rowOf = async (): Promise<WsRecordLite | undefined> => {
  const a = await apiAs('admin');
  await a.get('/api/worksheets/sheets/epf_esi/records?limit=1'); // opening the sheet runs the sync
  await a.dispose();
  return (await listWorksheet('admin', 'epf_esi')).find((r) => r.values.company_name === ORG);
};

test.beforeAll(async () => {
  const a = await apiAs('admin');
  try {
    defId = `e2e-epfesi-${Date.now()}`;
    const res = await a.post('/api/workflow-definitions', { data: {
      id: defId, name: `E2E EPF ESI ${RUN}`, initialStep: 1, serviceKeys: [SERVICE],
      steps: [
        { stepNumber: 1, title: 'Data received from the client', type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 2 }] },
        { stepNumber: 2, title: 'EPF return filed', type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 3 }] },
        { stepNumber: 3, title: 'Done', type: 'final' },
      ],
    } });
    expect(res.ok(), await res.text()).toBeTruthy();
    expect((await a.patch(`/api/portal/users/${env('E2E_CLIENT_UID')}`, { data: { epfNumber: EPF } })).ok()).toBeTruthy();
  } finally { await a.dispose(); }
  before = await getWorksheetSheet('company', 'epf_esi');
  await restoreWorksheetColumns({
    ...before, linkedServices: [...before.linkedServices, SERVICE],
    filledFrom: { data_received: { kind: 'step_done', step: 1 }, epf_return_status: { kind: 'step_done', step: 2 } },
  });
  matterId = await createMatter({ serviceKey: SERVICE, organisation: ORG });
});

test.afterAll(async () => {
  if (matterId) await deleteMatter(matterId).catch(() => {});
  if (before) await restoreWorksheetColumns(before).catch(() => {});
  const a = await apiAs('admin');
  await a.patch(`/api/portal/users/${env('E2E_CLIENT_UID')}`, { data: { epfNumber: '' } }).catch(() => {});
  for (const r of await listWorksheet('admin', 'epf_esi').catch(() => [] as WsRecordLite[])) {
    if (String(r.values.company_name ?? '').includes(RUN)) await a.delete(`/api/worksheets/sheets/epf_esi/records/${r.id}`).catch(() => {});
  }
  await a.dispose();
  if (defId) await deleteDefinition(defId).catch(() => {});
});

test('the firm\'s columns in order, starting with Sl. No., and a monthly Return period filter', async ({ managerPage }) => {
  await managerPage.goto('worksheets');
  await managerPage.getByLabel('Worksheet', { exact: true }).selectOption({ label: 'EPF & ESI Sheet' });
  const period = managerPage.getByLabel('Return period', { exact: true });
  await expect(period).toBeVisible({ timeout: 20_000 });
  expect((await period.locator('option').allInnerTexts())[0]).toBe('All periods');
  await expect(managerPage.locator('thead th', { hasText: 'EPF Return Status' })).toBeVisible({ timeout: 20_000 });
  const headers = (await managerPage.locator('thead th').allInnerTexts()).map((t) => t.trim()).filter((t) => t && t !== 'Actions');
  expect(headers.map((h) => h.toUpperCase())).toEqual([
    'SL. NO.', 'NAME', 'EPF NO.', 'EPF PASSWORD', 'ESI NO.', 'ESI PASSWORD', 'NAME OF CONCERNED PERSON',
    'MOBILE NO. OF CONCERNED PERSON', 'RETURN PERIOD', 'DATA RECEIVED', 'EPF RETURN STATUS', 'ESI RETURN STATUS', 'WORK STATUS',
  ]);
});

test('a matter of a linked service fills its row from the profile, the tasks and the matter', async () => {
  let row: WsRecordLite | undefined;
  await expect(async () => { row = await rowOf(); expect(row).toBeTruthy(); }).toPass({ timeout: 30_000 });
  expect(row!.values.epf_no).toBe(EPF);
  expect(row!.values.data_received).toBe('No');
  expect(row!.values.epf_return_status).toBe('Pending');
  expect(row!.values.status).toBe('In progress');

  const a = await apiAs('admin');
  try {
    const res = await a.post(`/api/tasks/${matterId}/transition`, { data: { event: { type: 'COMPLETE_STEP' } } });
    expect(res.ok(), await res.text()).toBeTruthy();
    // A password is sealed: listed only as set, read through reveal.
    const r = await a.patch(`/api/worksheets/sheets/epf_esi/records/${row!.id}`, { data: { values: { epf_password: `PW-${RUN}` } } });
    expect(r.ok(), await r.text()).toBeTruthy();
    const reveal = await a.post(`/api/worksheets/sheets/epf_esi/records/${row!.id}/secrets/epf_password/reveal`);
    expect((await reveal.json()).value).toBe(`PW-${RUN}`);
  } finally { await a.dispose(); }
  await new Promise((r) => setTimeout(r, 16_000)); // past the sync's 15-second recency window
  await expect(async () => {
    const now = await rowOf();
    expect(now?.values.data_received).toBe('Yes');
    expect(now?.values.epf_password).toBeUndefined();
    expect((now as unknown as { secretsSet?: Record<string, boolean> })?.secretsSet?.epf_password).toBe(true);
  }).toPass({ timeout: 30_000 });
});
