import { test, expect } from './fixtures';
import { apiAs, deleteDefinition, deleteMatter, getMatterAs } from './api';
import { env } from './helpers';

/**
 * Story 48.9 (LT #398, 12 Dec) — values staff record on a task: "Filing of TDS
 * Return" asks for the salary / non-salary filing date and PR number. Required
 * ones block completion until saved; the client never sees them.
 */
test.describe.configure({ mode: 'serial' });

const RUN = `e2esv${Date.now().toString(36)}`;
let defId = '';
let taskId = '';

test.beforeAll(async () => {
  const a = await apiAs('admin');
  try {
    defId = `e2e-stepvalues-${Date.now()}`;
    const serviceKey = `${RUN}-svc`;
    let res = await a.post('/api/workflow-definitions', { data: {
      id: defId, name: `E2E Step Values ${RUN}`, initialStep: 1, serviceKeys: [serviceKey],
      steps: [
        {
          stepNumber: 1, title: 'Filing of TDS Return', type: 'step',
          recordFields: [
            { key: 'salary_filing_date', label: 'Salary Filing Date', type: 'date', required: true },
            { key: 'salary_pr_no', label: 'PR No. of Salary Filing', type: 'text', required: true },
            { key: 'non_salary_pr_no', label: 'PR No. of Non-Salary Filing', type: 'text' },
          ],
          transitions: [{ event: 'COMPLETE_STEP', to: 2 }],
        },
        { stepNumber: 2, title: 'Completed', type: 'final' },
      ],
    } });
    expect(res.ok(), await res.text()).toBeTruthy();
    // A task with two values of the same key is refused when the service is saved.
    res = await a.post('/api/workflow-definitions', { data: {
      id: `${defId}-bad`, name: 'bad', initialStep: 1, serviceKeys: [`${RUN}-bad`],
      steps: [{ stepNumber: 1, title: 'X', type: 'final', recordFields: [{ key: 'a', label: 'A', type: 'text' }, { key: 'a', label: 'B', type: 'date' }] }],
    } });
    expect(res.status()).toBe(422); // the definition check names the duplicate
    res = await a.post('/api/tasks', { data: {
      clientUid: env('E2E_CLIENT_UID'), serviceKey,
      paymentStatus: 'fully_paid', totalCost: 10000, amountReceived: 10000, paymentMode: 'E2E',
    } });
    expect(res.ok(), await res.text()).toBeTruthy();
    taskId = (await res.json()).id;
  } finally { await a.dispose(); }
});

test.afterAll(async () => {
  if (taskId) await deleteMatter(taskId).catch(() => {});
  if (defId) await deleteDefinition(defId).catch(() => {});
});

test('the task cannot be completed until its required values are saved', async () => {
  const a = await apiAs('admin');
  try {
    let res = await a.post(`/api/tasks/${taskId}/transition`, { data: { event: { type: 'COMPLETE_STEP' } } });
    expect(res.status()).toBe(409);
    const body = await res.json();
    expect(body.code).toBe('VALUES_REQUIRED');
    expect(body.message).toContain('Salary Filing Date');
    // Only the task's own fields, and a real date.
    res = await a.put(`/api/tasks/${taskId}/steps/1/values`, { data: { values: { salary_filing_date: '2026-02-30' } } });
    expect(res.status()).toBe(400);
    res = await a.put(`/api/tasks/${taskId}/steps/1/values`, { data: { values: { unknown_value: 'x' } } });
    expect(res.status()).toBe(400);
    res = await a.put(`/api/tasks/${taskId}/steps/2/values`, { data: { values: { salary_pr_no: 'x' } } });
    expect(res.status()).toBe(400); // the final step has no values to record
  } finally { await a.dispose(); }
});

test('staff save the values on the matter; the history records them; the client never sees them', async ({ adminPage }) => {
  await adminPage.goto(`tasks/${taskId}`);
  const panel = adminPage.getByTestId('step-recorded-values').filter({ visible: true });
  await expect(panel).toBeVisible({ timeout: 30_000 });
  await expect(adminPage.getByTestId('complete-blocked').filter({ visible: true })).toContainText('PR No. of Salary Filing');
  await panel.getByLabel('Salary Filing Date').fill('2026-07-20');
  await panel.getByLabel('PR No. of Salary Filing').fill('123456789012345');
  await panel.getByRole('button', { name: 'Save values' }).click();
  await expect(adminPage.getByText('Saved.').first()).toBeVisible({ timeout: 20_000 });
  await expect(adminPage.getByTestId('complete-blocked').filter({ visible: true })).toHaveCount(0, { timeout: 20_000 });

  const a = await apiAs('admin');
  try {
    const { data: events } = await (await a.get(`/api/tasks/${taskId}/events`)).json() as { data: { type: string; comment?: string }[] };
    const set = events.filter((e) => e.type === 'VALUES_SET');
    expect(set).toHaveLength(1);
    expect(set[0].comment).toContain('PR No. of Salary Filing: 123456789012345');
  } finally { await a.dispose(); }

  const asClient = await getMatterAs('client', taskId);
  expect(asClient.status).toBe(200);
  const steps = (asClient.body?.steps ?? []) as { recordedValues?: unknown }[];
  expect(steps.every((s) => s.recordedValues === undefined)).toBe(true);
  const c = await apiAs('client');
  try {
    expect((await c.put(`/api/tasks/${taskId}/steps/1/values`, { data: { values: { salary_pr_no: 'x' } } })).status()).toBe(403);
  } finally { await c.dispose(); }
});

test('once saved, the task completes', async () => {
  const a = await apiAs('admin');
  try {
    const res = await a.post(`/api/tasks/${taskId}/transition`, { data: { event: { type: 'COMPLETE_STEP' } } });
    expect(res.ok(), await res.text()).toBeTruthy();
    const m = await (await a.get(`/api/tasks/${taskId}`)).json() as { steps: { stepNumber: number; recordedValues?: Record<string, string> }[] };
    expect(m.steps.find((s) => s.stepNumber === 1)?.recordedValues).toEqual({ salary_filing_date: '2026-07-20', salary_pr_no: '123456789012345' });
    // A completed task's value can still be corrected.
    const fix = await a.put(`/api/tasks/${taskId}/steps/1/values`, { data: { values: { non_salary_pr_no: '999' } } });
    expect(fix.ok(), await fix.text()).toBeTruthy();
  } finally { await a.dispose(); }
});
