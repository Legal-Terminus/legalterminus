import { test, expect } from './fixtures';
import { apiAs, createMatter, deleteMatter, advanceUntil, advanceSteps, getMatter } from './api';

/**
 * #189 — the matters list reported progress as `min(currentStepNumber, totalSteps)`,
 * treating a step's IDENTITY number as a flow position (see #117/#55). A matter on
 * step 32 of a 20-step workflow clamped to 20 and showed "20/20 complete" with 9
 * steps actually done; others under-reported. Progress is now the COUNT of finished
 * steps, denormalised onto the task as `completedStepCount`.
 */
test('#189: completedStepCount tracks actual finished steps, not the step number', async () => {
  const taskId = await createMatter();
  try {
    const before = await getMatter(taskId);
    const total = (before.totalSteps ?? 0) as number;
    expect(total, 'matter has steps').toBeGreaterThan(0);
    // Not necessarily zero: a workflow that OPENS on a payment gate passes it at
    // creation for a paid matter (#94). What must hold is that the counter
    // already equals the steps really finished — whatever the workflow's shape.
    const doneAtStart = ((before.steps ?? []) as Array<{ status: string }>)
      .filter((s) => s.status === 'completed' || s.status === 'skipped').length;
    expect(before.completedStepCount, 'counter matches the finished steps at creation').toBe(doneAtStart);

    // Advance a few steps, then compare the counter with the real statuses.
    await advanceSteps(taskId, 5);
    const after = await getMatter(taskId);
    const steps = (after.steps ?? []) as Array<{ status: string }>;
    const reallyDone = steps.filter((s) => s.status === 'completed' || s.status === 'skipped').length;

    expect(after.completedStepCount, 'counter equals the real finished count').toBe(reallyDone);
    expect(after.completedStepCount as number, 'progress never exceeds the total').toBeLessThanOrEqual(total);

    // The regression: the current step's NUMBER must not drive progress.
    const cur = after.currentStepNumber as number;
    if (cur > reallyDone) {
      expect(after.completedStepCount, 'counter is not the step number').not.toBe(Math.min(cur, total));
    }
  } finally { await deleteMatter(taskId); }
});

test('#189: the matters list never shows a full bar before the work is done', async ({ adminPage }) => {
  // Its own name, so the check reads ITS row: QA also holds finished matters
  // whose rows rightly say "40/40".
  const name = `E2E Progress ${Date.now()}`;
  const taskId = await createMatter({ serviceName: name });
  try {
    await advanceSteps(taskId, 5);
    const m = await getMatter(taskId);
    const total = m.totalSteps as number;
    const done = m.completedStepCount as number;
    expect(done, 'this matter is mid-flow, not finished').toBeLessThan(total);

    await adminPage.goto('tasks');
    await adminPage.getByPlaceholder(/^Search by client/).fill(name);
    // The search leaves only this matter in the grid (its rows are divs, not <tr>).
    await expect(adminPage.getByText(name).first()).toBeVisible({ timeout: 20_000 });
    const grid = adminPage.locator('div.card.overflow-hidden').filter({ hasText: name }).first();
    const text = await grid.innerText();
    // The truthful fraction is present, and no "n/n" full-completion claim is.
    expect(text).toContain(`${done}/${total}`);
    expect(text, 'no false 100% fraction').not.toContain(`${total}/${total}`);
  } finally { await deleteMatter(taskId); }
});
