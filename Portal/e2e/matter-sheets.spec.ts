import { test, expect } from './fixtures';
import {
  apiAs, createMatter, deleteDefinition, deleteMatter, getWorksheetSheet, listWorksheet, restoreWorksheetColumns,
  type WsRecordLite, type WsSheetLite,
} from './api';
import { env } from './helpers';

/**
 * LT #394 — registers other than the GST Return sheet fill themselves from the
 * portal's matters and clients: one row per matter (a trademark matter in TM
 * Master only), client and matter details in their columns, kept up to date,
 * a person's correction kept until the portal's value changes.
 *
 * The spec makes its own service, links it to the Udyam and TM Master sheets for
 * the run, and puts the links back afterwards.
 */
test.describe.configure({ mode: 'serial' });

const RUN = `E2E${Date.now().toString(36).toUpperCase()}`;
const SERVICE = `e2e-matter-sheet-${Date.now()}`;
const ORG = `${RUN} Enterprises`;
let defId = '';
let matterId = '';
let udyamBefore: WsSheetLite;
let tmBefore: WsSheetLite;
let clientBefore: Record<string, unknown> = {};

const rowOf = async (sheet: string): Promise<WsRecordLite | undefined> => {
  const admin = await apiAs('admin');
  await admin.get(`/api/worksheets/sheets/${sheet}/records?limit=1`); // opening the sheet runs the sync
  await admin.dispose();
  return (await listWorksheet('admin', sheet)).find((r) => r.values.matter === matterId);
};

test.beforeAll(async () => {
  const admin = await apiAs('admin');
  try {
    defId = `e2e-msheet-${Date.now()}`;
    const res = await admin.post('/api/workflow-definitions', { data: {
      id: defId, name: `E2E Matter Sheet ${RUN}`, initialStep: 1, serviceKeys: [SERVICE],
      steps: [
        { stepNumber: 1, title: 'Prepare application', type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 2 }] },
        { stepNumber: 2, title: 'Done', type: 'final' },
      ],
    } });
    expect(res.ok(), await res.text()).toBeTruthy();
    const u = await (await admin.get(`/api/portal/users/${env('E2E_CLIENT_UID')}`)).json();
    clientBefore = (u.user ?? u) as Record<string, unknown>;
  } finally { await admin.dispose(); }
  udyamBefore = await getWorksheetSheet('company', 'udyam');
  tmBefore = await getWorksheetSheet('trademark', 'tm_master');
  await restoreWorksheetColumns({ ...udyamBefore, linkedServices: [...udyamBefore.linkedServices, SERVICE] });
  matterId = await createMatter({ serviceKey: SERVICE, organisation: ORG });
});

test.afterAll(async () => {
  if (matterId) await deleteMatter(matterId);
  if (udyamBefore) await restoreWorksheetColumns(udyamBefore).catch(() => {});
  if (tmBefore) await restoreWorksheetColumns(tmBefore).catch(() => {});
  const admin = await apiAs('admin');
  await admin.patch(`/api/portal/users/${env('E2E_CLIENT_UID')}`, { data: { panNumber: String(clientBefore.panNumber ?? '') } }).catch(() => {});
  for (const sheet of ['udyam', 'tm_master']) {
    for (const r of await listWorksheet('admin', sheet).catch(() => [] as WsRecordLite[])) {
      if (String(r.values.company_name ?? r.values.proprietor_name ?? '').includes(RUN)) await admin.delete(`/api/worksheets/sheets/${sheet}/records/${r.id}`).catch(() => {});
    }
  }
  await admin.dispose();
  if (defId) await deleteDefinition(defId);
});

test('a matter of a linked service gets a row filled from the client and the matter', async () => {
  let row: WsRecordLite | undefined;
  await expect(async () => {
    row = await rowOf('udyam');
    expect(row).toBeTruthy();
  }).toPass({ timeout: 30_000 });
  expect(row!.values.company_name).toBe(ORG);
  expect(row!.values.client).toBeTruthy();
  expect(row!.values.email_id).toBe(clientBefore.email);
  expect(row!.values.status).toBe('Applied');
  // Columns only the work produces are left for people.
  expect(row!.values.udyam_no ?? null).toBeNull();
  // Opening it again does not add a second row.
  await rowOf('udyam');
  expect((await listWorksheet('admin', 'udyam')).filter((r) => r.values.matter === matterId)).toHaveLength(1);
});

test('a client change shows on the next opening; a person\'s correction stays until then', async () => {
  const admin = await apiAs('admin');
  try {
    const row = (await rowOf('udyam'))!;
    // A person types the Udyam number and corrects the enterprise name.
    let res = await admin.patch(`/api/worksheets/sheets/udyam/records/${row.id}`, { data: { values: { udyam_no: `UDYAM-OD-${RUN}`, company_name: `${ORG} (corrected)` } } });
    expect(res.ok(), await res.text()).toBeTruthy();
    let again = (await rowOf('udyam'))!;
    expect(again.values.company_name).toBe(`${ORG} (corrected)`);
    expect(again.values.udyam_no).toBe(`UDYAM-OD-${RUN}`);

    // The client's PAN changes in the portal → the row follows.
    const pan = `ABCDE${String(Date.now()).slice(-4)}F`;
    res = await admin.patch(`/api/portal/users/${env('E2E_CLIENT_UID')}`, { data: { panNumber: pan } });
    expect(res.ok(), await res.text()).toBeTruthy();
    await new Promise((r) => setTimeout(r, 16_000)); // past the 15-second recency window
    again = (await rowOf('udyam'))!;
    expect(again.values.pan).toBe(pan);
    expect(again.values.company_name).toBe(`${ORG} (corrected)`);
  } finally { await admin.dispose(); }
});

test('a service linked to the trademark register fills TM Master only', async () => {
  await restoreWorksheetColumns({ ...tmBefore, linkedServices: [...tmBefore.linkedServices, SERVICE] });
  await new Promise((r) => setTimeout(r, 16_000));
  let row: WsRecordLite | undefined;
  await expect(async () => {
    row = await rowOf('tm_master');
    expect(row).toBeTruthy();
  }).toPass({ timeout: 30_000 });
  expect(row!.sheets).toEqual(['tm_master']);
  expect(row!.values.proprietor_name).toBe(ORG);
});

test('the sheet shows the row in the browser', async ({ adminPage }) => {
  await adminPage.goto('worksheets');
  await adminPage.getByLabel('Worksheet', { exact: true }).selectOption({ label: 'Udyam Sheet' });
  await adminPage.getByLabel('Search this sheet').fill(RUN);
  await expect(adminPage.getByText(`${ORG} (corrected)`).first()).toBeVisible({ timeout: 30_000 });
});
