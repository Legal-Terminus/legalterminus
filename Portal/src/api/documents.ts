import { apiFetch } from './client';
import { auth } from '../lib/firebase';
import { getIdToken } from 'firebase/auth';
import { openBlobNative, shareBlobNative } from '../lib/native';
import { whileBusy } from '../lib/updateGuard';
import { isTallyBackupName, TALLY_BACKUP_CONTENT_TYPE } from '@shared/documents/tallyBackup.js';

/**
 * Document Cycle API (E-05). Upload is a two-step signed-URL flow: ask the backend
 * for a signed PUT URL, PUT the bytes straight to storage, then confirm. Review +
 * download issue short-lived signed URLs too — bytes never route through our API.
 */
export type DocumentStatus =
  // #113: `draft` = uploaded but not yet submitted (viewable/deletable by the
  // uploader). Only Submit flips drafts to `pending_review`.
  | 'awaiting_upload' | 'draft' | 'pending_review' | 'approved' | 'rejected' | 'archived';

export interface TaskDocument {
  docId: string;
  taskId: string;
  stepNumber: number | null;
  fileName: string;
  docType: string | null; // #79: e.g. PAN, TAN, Address proof
  /** LT #384: the uploader's optional note, shown with the document. */
  remarks?: string | null;
  contentType: string;
  status: DocumentStatus;
  rejectionRemark: string | null;
  uploadedBy: string | null;
  /** #125: who uploaded — labels the doc 'Legal Terminus' or 'Client'. */
  uploaderRole?: 'client' | 'staff' | null;
  /** #125: whether the client can see this doc. Staff uploads default internal-only;
   *  client uploads default visible. Staff toggle this via setDocumentVisibility. */
  clientVisible?: boolean;
  uploadedAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  expiresAt: string | null;
  archivedAt: string | null;
  /** #113: when the draft was submitted for review. */
  submittedAt?: string | null;
}

/** Allowed upload types (mirrors the backend allow-list) + max size. */
export const ALLOWED_DOC_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx (#77)
  'application/vnd.ms-excel', // .xls (#77)
  'text/csv', 'application/json', 'text/plain', 'application/zip', // #219
  'application/vnd.rar', // #373
];
// LT #373: Tally backups end .001, .002 … — the picker lists those; the name check is below.
export const ALLOWED_DOC_EXT = '.pdf,.jpg,.jpeg,.png,.docx,.xlsx,.xls,.csv,.json,.txt,.zip,.rar,.001,.002,.003,.004,.005';
export const MAX_DOC_BYTES = 10 * 1024 * 1024;

/** MIME by extension — the fallback when the browser gives an empty/wrong
 *  file.type (common for legacy .xls). */
const EXT_TO_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  json: 'application/json',
  txt: 'text/plain',
  zip: 'application/zip',
  rar: 'application/vnd.rar', // #373
};

/** #219: browsers disagree on these (Windows reports a .csv as Excel and a .zip
 *  as application/x-zip-compressed), so they are always typed by extension.
 *  #373: .rar too — browsers report it as application/x-rar-compressed, as
 *  application/vnd.rar, or not at all. */
const TYPED_BY_EXTENSION = new Set(['csv', 'json', 'txt', 'zip', 'rar']);

/** Prefer the browser's MIME if it's on the allow-list; otherwise resolve from
 *  the file extension. Returns '' when neither is recognized. */
export function effectiveContentType(file: File): string {
  // LT #373: a Tally backup (by its name) goes up as a plain binary.
  if (isTallyBackupName(file.name)) return TALLY_BACKUP_CONTENT_TYPE;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (TYPED_BY_EXTENSION.has(ext)) return EXT_TO_MIME[ext];
  if (ALLOWED_DOC_TYPES.includes(file.type)) return file.type;
  return EXT_TO_MIME[ext] ?? file.type ?? '';
}

export const getDocuments = (taskId: string) =>
  apiFetch<{ data: TaskDocument[] }>(`/api/tasks/${taskId}/documents`).then((r) => r.data);

interface SignedUploadResponse {
  docId: string;
  signedUrl: string;
  expiresInMs: number;
  maxBytes: number;
}

/**
 * Full upload: request a signed URL, PUT the file to storage, then confirm.
 * Returns the confirmed document. Throws with a friendly message on failure.
 */
export function uploadDocument(
  taskId: string,
  file: File,
  stepNumber?: number,
  docType?: string,
  remarks?: string,
): Promise<TaskDocument> {
  // An upload in flight holds off the app's automatic new-version reload (lib/updateGuard.ts).
  return whileBusy(() => uploadDocumentNow(taskId, file, stepNumber, docType, remarks));
}

async function uploadDocumentNow(
  taskId: string,
  file: File,
  stepNumber?: number,
  docType?: string,
  remarks?: string,
): Promise<TaskDocument> {
  if (file.size > MAX_DOC_BYTES) {
    throw new Error('File is too large (max 10MB).');
  }
  // Some browsers report an empty/incorrect MIME for legacy .xls — resolve an
  // effective content type from the extension so those still upload (#77).
  const contentType = effectiveContentType(file);
  if (!ALLOWED_DOC_TYPES.includes(contentType) && !(contentType === TALLY_BACKUP_CONTENT_TYPE && isTallyBackupName(file.name))) {
    throw new Error('Unsupported file type. Allowed: PDF, JPG, PNG, DOCX, XLSX, XLS, CSV, JSON, TXT, ZIP, RAR, and Tally backups (TBK / TDBK).');
  }

  // Step 1 — signed PUT URL + a pre-created metadata doc.
  const { docId, signedUrl } = await apiFetch<SignedUploadResponse>(
    `/api/tasks/${taskId}/documents/signed-upload-url`,
    { method: 'POST', body: JSON.stringify({ stepNumber, fileName: file.name, contentType, docType: docType?.trim() || undefined, remarks: remarks?.trim() || undefined }) },
  );

  // Step 2 — PUT the bytes straight to storage (no backend bandwidth). The
  // Content-Type must match what was signed, or the PUT is rejected.
  // A blocked or dropped connection makes fetch throw the browser's own text ("Load failed" on iPhone,
  // "Failed to fetch" elsewhere). Show a plain sentence instead of that.
  let put: Response;
  try {
    put = await fetch(signedUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: file,
    });
  } catch {
    throw new Error('The file could not be uploaded. Check your connection and try again.');
  }
  if (!put.ok) throw new Error('Upload failed. Please try again.');

  // Step 3 — confirm; backend stores it as a DRAFT (#113). It becomes reviewable
  // only when the user presses Submit (submitDocuments).
  return apiFetch<TaskDocument>(
    `/api/tasks/${taskId}/documents/${docId}/confirm`,
    { method: 'POST', body: JSON.stringify({ uploaded: true }) },
  );
}

/**
 * Download/open a document by STREAMING it through the authenticated backend —
 * the browser never receives a Google Storage signed URL (nothing replayable).
 * Fetches the bytes as a blob with the auth header, then opens an object URL.
 */
async function fetchDocumentBlob(taskId: string, docId: string): Promise<Blob> {
  const base = import.meta.env.VITE_API_BASE_URL ?? '';
  const headers: Record<string, string> = {};
  if (auth.currentUser) headers.Authorization = `Bearer ${await getIdToken(auth.currentUser)}`;
  const res = await fetch(`${base}/api/tasks/${taskId}/documents/${docId}/download`, { headers });
  if (!res.ok) {
    const msg = await res.json().catch(() => ({ message: 'Failed to fetch document' }));
    throw new Error((msg as { message?: string }).message ?? 'Failed to fetch document');
  }
  return res.blob();
}

export async function openDocument(taskId: string, docId: string): Promise<void> {
  const blob = await fetchDocumentBlob(taskId, docId);
  if (await openBlobNative(blob, `document-${docId}`)) return;
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  // Revoke shortly after so the tab has time to load it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Staff approve/reject a pending document. Reject requires a remark. */
export const reviewDocument = (
  taskId: string,
  docId: string,
  action: 'approve' | 'reject',
  remark?: string,
) =>
  apiFetch<TaskDocument>(`/api/tasks/${taskId}/documents/${docId}/review`, {
    method: 'POST',
    body: JSON.stringify({ action, remark }),
  });

/**
 * #113: submit the caller's DRAFT documents for review (optionally scoped to a
 * step). Drafts are viewable/deletable until this is called.
 */
export const submitDocuments = (taskId: string, stepNumber?: number | null) =>
  apiFetch<{ success: boolean; submitted: number }>(`/api/tasks/${taskId}/documents/submit`, {
    method: 'POST',
    body: JSON.stringify(stepNumber == null ? {} : { stepNumber }),
  });

/**
 * #125: staff share/hide a document from the client. Staff-only on the server.
 */
export const setDocumentVisibility = (taskId: string, docId: string, clientVisible: boolean) =>
  apiFetch<{ success: boolean; document: TaskDocument }>(`/api/tasks/${taskId}/documents/${docId}/visibility`, {
    method: 'PATCH',
    body: JSON.stringify({ clientVisible }),
  });

/**
 * #113: delete a document. An admin may delete any; the uploader may delete their
 * own while it is still a draft.
 */
export const deleteDocument = (taskId: string, docId: string) =>
  apiFetch<{ success: boolean; id: string }>(`/api/tasks/${taskId}/documents/${docId}`, {
    method: 'DELETE',
  });

/**
 * #127 — bulk download. Fetches the selected documents (each streamed through the
 * authenticated backend, same as a single open — no signed URLs) and packages
 * them into ONE .zip in the browser, then triggers a download. Client-side zipping
 * keeps the backend unchanged and reuses the existing per-file auth.
 */
export async function downloadDocumentsZip(
  taskId: string,
  docs: { docId: string; fileName: string }[],
  zipName = 'documents.zip',
): Promise<{ ok: number; failed: string[] }> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  const failed: string[] = [];
  const used = new Set<string>();
  let ok = 0;

  for (const d of docs) {
    try {
      const blob = await fetchDocumentBlob(taskId, d.docId);
      // De-dupe identical file names so nothing is silently overwritten in the zip.
      let name = d.fileName || `${d.docId}`;
      if (used.has(name)) {
        const dot = name.lastIndexOf('.');
        const base = dot > 0 ? name.slice(0, dot) : name;
        const ext = dot > 0 ? name.slice(dot) : '';
        let i = 2;
        while (used.has(`${base} (${i})${ext}`)) i += 1;
        name = `${base} (${i})${ext}`;
      }
      used.add(name);
      zip.file(name, blob);
      ok += 1;
    } catch (e) {
      failed.push(`${d.fileName}: ${(e as Error).message || 'failed'}`);
    }
  }

  if (ok > 0) {
    const content = await zip.generateAsync({ type: 'blob' });
    if (await shareBlobNative(content, zipName)) return { ok, failed };
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return { ok, failed };
}
