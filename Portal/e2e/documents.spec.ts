import { test, expect } from './fixtures';
import { openDocumentsTab, pdfFile, uploadViaPanel } from './helpers';
import { apiAs, createMatter, assignMatter, deleteMatter } from './api';

/**
 * E-05 Document Cycle — on a FRESH matter created for this run (deleted after).
 *   1. Client uploads a document → it lands as a DRAFT (#113) and is submitted.
 *   2. Staff (admin) rejects it with a remark.
 *   3. Client sees the remark and re-uploads (draft → submit again).
 *   4. Staff approves; the reviewed old version is archived.
 *
 * #113 — uploads are drafts until Submit; drafts are deletable.
 * #112 — uploading does NOT archive documents that were never reviewed.
 */
let taskId: string;

test.beforeAll(async () => {
  taskId = await createMatter();
  await assignMatter(taskId, process.env.E2E_TEAM_UID!); // staff owner can review
});
test.afterAll(async () => { await deleteMatter(taskId); });

test.describe.serial('E-05 document cycle', () => {
  test('#113: a client upload lands as a DRAFT, then Submit sends it for review', async ({ clientPage }) => {
    await openDocumentsTab(clientPage, taskId);
    const file = pdfFile('upload');
    await uploadViaPanel(clientPage, file);

    // Draft first — NOT yet pending review.
    await expect(clientPage.getByText(file.name)).toBeVisible();
    await expect(clientPage.getByText('Draft').first()).toBeVisible();
    await expect(clientPage.getByText(/Drafts \(\d+\)/)).toBeVisible();

    // Submit makes it reviewable.
    await clientPage.getByRole('button', { name: /^Submit/ }).click();
    await expect(clientPage.getByText('Pending review').first()).toBeVisible();
  });

  test('staff rejects with a remark', async ({ adminPage }) => {
    await openDocumentsTab(adminPage, taskId);
    await adminPage.getByRole('button', { name: 'Reject' }).first().click();
    const remark = 'E2E: please re-upload a clearer copy.';
    await adminPage.getByPlaceholder(/reason for rejection/i).fill(remark);
    await adminPage.getByRole('button', { name: 'Confirm rejection' }).click();
    // #125: the badge reads "Re-submission Required" (not "Rejected") — it tells
    // the client what's needed rather than sounding like a dead end.
    await expect(adminPage.getByText('Re-submission Required').first()).toBeVisible();
    await expect(adminPage.getByText(remark)).toBeVisible();
  });

  test('client sees the remark and re-uploads (draft → submit)', async ({ clientPage }) => {
    await openDocumentsTab(clientPage, taskId);
    await expect(clientPage.getByText(/please re-upload a clearer copy/i)).toBeVisible();
    const file = pdfFile('reupload');
    await uploadViaPanel(clientPage, file);
    await expect(clientPage.getByText(file.name)).toBeVisible();
    await clientPage.getByRole('button', { name: /^Submit/ }).click();
    await expect(clientPage.getByText('Pending review').first()).toBeVisible();
  });

  // #131: during a matter, EVERY version stays visible — re-uploading no longer
  // archives the prior (already-reviewed) version. Approving the re-uploaded copy
  // therefore leaves the earlier rejected version STILL VISIBLE (not in history);
  // superseded versions collapse into Version History only when the matter
  // completes (covered by doc-versions.spec.ts + a finalize unit check).
  test('#131: approving keeps the earlier reviewed version visible (not archived mid-matter)', async ({ adminPage }) => {
    await openDocumentsTab(adminPage, taskId);
    await adminPage.getByRole('button', { name: 'Approve' }).first().click();
    await expect(adminPage.getByText('Approved').first()).toBeVisible();
    // Nothing has been archived yet — no Version History section appears.
    await expect(adminPage.getByText(/version history/i)).toHaveCount(0);
  });
});

test('#112: multiple submitted documents ALL stay pending review (none auto-archived)', async ({ clientPage, adminPage }) => {
  const t = await createMatter();
  try {
    await assignMatter(t, process.env.E2E_TEAM_UID!);
    await openDocumentsTab(clientPage, t);

    // Upload two documents, then submit them together.
    const a = pdfFile('first');
    const b = pdfFile('second');
    await uploadViaPanel(clientPage, a);
    await expect(clientPage.getByText(a.name)).toBeVisible();
    await uploadViaPanel(clientPage, b);
    await expect(clientPage.getByText(b.name)).toBeVisible();
    await clientPage.getByRole('button', { name: /^Submit/ }).click();

    // BOTH remain pending review — the earlier one is not buried in history.
    await openDocumentsTab(adminPage, t);
    await expect(adminPage.getByText(a.name)).toBeVisible();
    await expect(adminPage.getByText(b.name)).toBeVisible();
    await expect(adminPage.getByText('Pending review')).toHaveCount(2);
  } finally { await deleteMatter(t); }
});

test('#113: a draft can be deleted before submission', async ({ clientPage }) => {
  const t = await createMatter();
  try {
    await openDocumentsTab(clientPage, t);
    const file = pdfFile('mistake');
    await uploadViaPanel(clientPage, file);
    await expect(clientPage.getByText(file.name)).toBeVisible();

    // Delete it (confirm dialog) — it disappears.
    await clientPage.getByRole('button', { name: new RegExp(`Delete ${file.name}`, 'i') }).click();
    const dialog = clientPage.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await expect(clientPage.getByText(file.name)).toHaveCount(0);
  } finally { await deleteMatter(t); }
});

test('LT #384: no Document type; Remarks below the chosen files are required; they show highlighted to both sides', async ({ clientPage, adminPage }) => {
  const t = await createMatter();
  try {
    await openDocumentsTab(clientPage, t);
    await expect(clientPage.getByPlaceholder('Document type')).toHaveCount(0);
    // Files first: the Remarks box appears below them.
    const file = pdfFile('with-remarks');
    await clientPage.locator('input[type="file"]').first().setInputFiles(file);
    await expect(clientPage.getByRole('list', { name: 'Files to upload' })).toContainText(file.name);
    const box = clientPage.getByRole('textbox', { name: /^Remarks/ });
    await expect(box).toBeVisible();
    // Without remarks nothing is uploaded.
    await clientPage.getByRole('button', { name: 'Upload file' }).click();
    await expect(clientPage.getByText('Please add remarks for this document.')).toBeVisible();
    await expect(clientPage.getByTestId('doc-remarks')).toHaveCount(0);
    await box.fill('Bank statement for October only');
    await clientPage.getByRole('button', { name: 'Upload file' }).click();
    const shown = clientPage.getByTestId('doc-remarks').filter({ hasText: 'Bank statement for October only' });
    await expect(shown).toBeVisible({ timeout: 20_000 });
    await expect(shown).toHaveClass(/font-semibold/);

    // The server refuses an upload without remarks too.
    const api = await apiAs('client');
    const res = await api.post(`/api/tasks/${t}/documents/signed-upload-url`, { data: { fileName: 'x.pdf', contentType: 'application/pdf' } });
    expect(res.status()).toBe(400);
    await api.dispose();

    // Staff see it, and their own uploads need remarks too.
    await openDocumentsTab(adminPage, t);
    await expect(adminPage.getByTestId('doc-remarks').filter({ hasText: 'Bank statement for October only' })).toBeVisible({ timeout: 20_000 });
    await uploadViaPanel(adminPage, pdfFile('staff-note'), 'Working copy, checked against GSTR-2B');
    await expect(adminPage.getByTestId('doc-remarks').filter({ hasText: 'Working copy, checked against GSTR-2B' })).toBeVisible({ timeout: 20_000 });
  } finally { await deleteMatter(t); }
});
