import { useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  FileText, Upload, Download, Check, X, Loader2, AlertCircle,
  CheckCircle2, Clock, Archive, Send, Trash2, FilePlus2, Building2, DownloadCloud, Square, CheckSquare, Eye, EyeOff,
} from 'lucide-react';
import {
  getDocuments, uploadDocument, openDocument, reviewDocument,
  submitDocuments, deleteDocument, downloadDocumentsZip, setDocumentVisibility, setDocumentRemarks,
  ALLOWED_DOC_EXT, type TaskDocument, type DocumentStatus,
} from '../../api/documents';
import { useToast } from '../common/toastContext';
import { useConfirm } from '../common/confirmContext';
import { useAuthStore } from '../../store/authStore';
import { MATTER_FULL_RELOAD_MS } from '../../hooks/useMatterChangeWatch';

// #187: one place that maps the stored uploader role to what users see, so the
// badge, the filter and the uploader sort can never disagree. Documents uploaded
// before the role was recorded are treated as internal (the default at the time).
function uploaderLabel(role?: 'client' | 'staff' | null) {
  return role === 'client' ? 'Client' : 'Legal Terminus';
}

// #186: upload date AND time — "when did this arrive" is the whole point, so the
// time matters, not just the day. Returns '' when the timestamp is missing so the
// caller can omit the line entirely rather than render "Invalid Date".
function formatUploadedAt(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
}

/**
 * Documents tab (E-05). Staff review uploads (approve/reject); clients upload and
 * re-upload after rejection. Active documents show first; archived (superseded)
 * versions are listed under a history section so the trail is preserved.
 */
export default function DocumentsPanel({ taskId, isStaff, workflowType }: { taskId: string; isStaff: boolean; workflowType?: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const isAdmin = useAuthStore((s) => s.role) === 'admin';
  const myUid = useAuthStore((s) => s.user?.uid ?? null);
  // #128: the delete icon shows ONLY when a delete is actually allowed — an admin
  // may remove any document; anyone else (incl. the client) may remove only their
  // OWN document while it is still a draft. A submitted document is view/download
  // only. This mirrors the backend rule exactly, so the icon never lies.
  const canDelete = (d: TaskDocument) => isAdmin || (d.uploadedBy === myUid && d.status === 'draft');

  // #127: bulk download — pick documents, get one zip. Only real (uploaded) docs
  // can be downloaded, so selection is limited to those.
  // #186/#187: document list filter + sort (main list only; drafts and version
  // history are short, purpose-specific lists where these would add noise).
  type SortBy = 'newest' | 'oldest' | 'uploader-asc' | 'uploader-desc';
  const [uploaderFilter, setUploaderFilter] = useState<'all' | 'client' | 'staff'>('all');
  const [sortBy, setSortBy] = useState<SortBy>('newest');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [zipping, setZipping] = useState(false);
  const toggleSel = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const queryClient = useQueryClient();
  const { data: docs = [], isLoading, error } = useQuery({
    queryKey: ['documents', taskId],
    queryFn: () => getDocuments(taskId),
    staleTime: 5_000,
    // #431: the matter page's change check reloads this when documents change.
    refetchInterval: MATTER_FULL_RELOAD_MS,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['documents', taskId] });

  const upload = useMutation({
    mutationFn: ({ file, remarks }: { file: File; remarks: string }) => uploadDocument(taskId, file, undefined, undefined, remarks),
    // #113: an upload is now a DRAFT — say so, so the user knows to press Submit.
    onSuccess: () => { invalidate(); toast.success('Document added as a draft — press Submit to send it for review.'); },
    onError: (e: Error) => toast.error(e.message || 'Upload failed.'),
  });

  // #126: upload MANY files in one action. Each file is validated + uploaded
  // individually (a bad one doesn't block the rest) and lands as its own draft.
  const [multiBusy, setMultiBusy] = useState(false);
  const uploadMany = async (files: File[], remarks: string): Promise<boolean> => {
    setMultiBusy(true);
    let ok = 0; const failed: string[] = [];
    for (const file of files) {
      // uploadDocument validates size + type per file and throws on a bad one, so
      // one invalid file is reported but never blocks the others.
      try { await uploadDocument(taskId, file, undefined, undefined, remarks); ok += 1; }
      catch (e) { failed.push(`${file.name}: ${(e as Error).message || 'upload failed'}`); }
    }
    invalidate();
    setMultiBusy(false);
    if (ok) toast.success(ok === 1 ? 'Document added as a draft — press Submit.' : `${ok} documents added as drafts — press Submit.`);
    if (failed.length) toast.error(`${failed.length} file(s) skipped. ${failed.slice(0, 2).join(' · ')}${failed.length > 2 ? '…' : ''}`);
    return ok > 0;
  };

  // #113: submit all drafts for review.
  const submit = useMutation({
    mutationFn: () => submitDocuments(taskId),
    onSuccess: (r) => {
      invalidate();
      toast.success(r.submitted === 1 ? 'Document submitted for review.' : `${r.submitted} documents submitted for review.`);
    },
    onError: (e: Error) => toast.error(e.message || 'Could not submit documents.'),
  });

  // #113: delete a mistaken upload (admin any; uploader's own drafts).
  const remove = useMutation({
    mutationFn: (docId: string) => deleteDocument(taskId, docId),
    onSuccess: () => { invalidate(); toast.success('Document deleted.'); },
    onError: (e: Error) => toast.error(e.message || 'Could not delete the document.'),
  });

  const askDelete = async (doc: TaskDocument) => {
    const ok = await confirm({
      title: 'Delete this document?',
      message: `"${doc.fileName}" will be permanently removed from this matter. This cannot be undone.`,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (ok) remove.mutate(doc.docId);
  };

  // #113: drafts are staged separately from documents already under review.
  const drafts = docs.filter((d) => d.status === 'draft');
  // LT #384: a draft without remarks (uploaded before they were required) must get them first.
  const draftsWithoutRemarks = drafts.filter((d) => !(d.remarks ?? '').trim()).length;
  // #131: every version (approved / re-submitted / rejected / pending) stays in the
  // main list during the matter — shown in CHRONOLOGICAL order so a document's
  // progression reads top-to-bottom. Superseded versions only move to Version
  // History once the matter completes (backend finalizeMatterDocuments).
  // #186/#187: the main list is filterable by uploader and sortable by upload
  // time or uploader. Defaults to NEWEST first — the previous chronological
  // (oldest-first) order buried the document you just uploaded at the bottom.
  const activeAll = docs.filter((d) => d.status !== 'archived' && d.status !== 'draft');
  const active = activeAll
    .filter((d) => uploaderFilter === 'all' || (d.uploaderRole ?? 'staff') === uploaderFilter)
    .sort((a, b) => {
      if (sortBy === 'uploader-asc' || sortBy === 'uploader-desc') {
        // Group by uploader, then keep newest-first within each group so the
        // secondary order is still meaningful rather than arbitrary.
        const av = uploaderLabel(a.uploaderRole), bv = uploaderLabel(b.uploaderRole);
        const cmp = av.localeCompare(bv);
        if (cmp !== 0) return sortBy === 'uploader-asc' ? cmp : -cmp;
        return (b.uploadedAt ?? '').localeCompare(a.uploadedAt ?? '');
      }
      const cmp = (a.uploadedAt ?? '').localeCompare(b.uploadedAt ?? '');
      return sortBy === 'oldest' ? cmp : -cmp;
    });
  const archived = docs.filter((d) => d.status === 'archived');

  // #127: only real (uploaded) documents are downloadable.
  const downloadable = active.filter((d) => d.status !== 'awaiting_upload');
  const allSelected = downloadable.length > 0 && downloadable.every((d) => selected.has(d.docId));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(downloadable.map((d) => d.docId)));
  const downloadSelected = async () => {
    // #187: only ever zip what is VISIBLE. Selecting rows and then changing the
    // uploader filter would otherwise silently include documents the user can no
    // longer see (`downloadable` is already the filtered list, so this holds).
    const picked = downloadable.filter((d) => selected.has(d.docId));
    if (!picked.length) return;
    setZipping(true);
    try {
      const { ok, failed } = await downloadDocumentsZip(
        taskId, picked.map((d) => ({ docId: d.docId, fileName: d.fileName })),
        'documents.zip',
      );
      if (ok) toast.success(`Downloaded ${ok} document${ok > 1 ? 's' : ''} as a zip.`);
      if (failed.length) toast.error(`${failed.length} file(s) could not be added.`);
      setSelected(new Set());
    } catch (e) {
      toast.error((e as Error).message || 'Could not build the download.');
    } finally { setZipping(false); }
  };

  if (isLoading) {
    return (
      <div className="card p-12 flex items-center justify-center text-ink-faint">
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }
  if (error) {
    return <div className="card p-8 text-center text-sm text-red-600">Failed to load documents. {(error as Error).message}</div>;
  }

  return (
    <div className="space-y-5">
      {/* #136: document upload guidelines — shown to BOTH roles so the right
          documents are uploaded and rejections drop. Incorporation-specific. */}
      <UploadGuidelines workflowType={workflowType} />

      {/* Uploader — both roles can add a document (staff on behalf of the client too). */}
      <Uploader onUpload={uploadMany} busy={upload.isPending || multiBusy} isClient={!isStaff} />

      {/* #113: DRAFTS — uploaded but not yet submitted. Viewable + deletable here;
          one Submit sends them all for review. */}
      {drafts.length > 0 && (
        <section className="card p-4 border-brand-200 bg-brand-50/40">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">
                Drafts ({drafts.length}) — not yet submitted
              </p>
              <p className="text-xs text-ink-muted mt-0.5">
                Review them below, then submit. You can delete a draft if it was added by mistake.
              </p>
              {draftsWithoutRemarks > 0 && (
                <p className="text-xs font-medium text-red-600 mt-1" data-testid="drafts-need-remarks">
                  Add remarks to {draftsWithoutRemarks === 1 ? 'the draft' : `${draftsWithoutRemarks} drafts`} below before submitting.
                </p>
              )}
            </div>
            <button
              onClick={() => submit.mutate()}
              disabled={submit.isPending || draftsWithoutRemarks > 0}
              title={draftsWithoutRemarks > 0 ? 'Add remarks to every draft first' : undefined}
              className="btn-primary shrink-0 inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {submit.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Submit {drafts.length > 1 ? `all (${drafts.length})` : ''}
            </button>
          </div>
          <div className="space-y-2.5">
            {drafts.map((d) => (
              <DocumentCard
                key={d.docId}
                doc={d}
                taskId={taskId}
                isStaff={isStaff}
                onChanged={invalidate}
                onDelete={canDelete(d) ? () => askDelete(d) : undefined}
                deleting={remove.isPending}
              />
            ))}
          </div>
        </section>
      )}

      {active.length === 0 && archived.length === 0 && drafts.length === 0 ? (
        <div className="card p-12 text-center">
          <FileText className="w-10 h-10 text-hairline mx-auto mb-3" />
          <p className="text-sm font-medium text-ink">No documents yet</p>
          <p className="text-sm text-ink-muted mt-1">Upload a document above to get started.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* #186/#187: filter by uploader + sort by upload time or uploader.
              Shown once there is more than one document — with a single row
              there is nothing to filter or reorder. The counts make it obvious
              when a filter is hiding something. */}
          {activeAll.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 px-1">
              <label className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                <span className="hidden sm:inline">Uploaded by</span>
                <select
                  className="input-field py-1 px-2 text-xs w-auto"
                  value={uploaderFilter}
                  onChange={(e) => {
                    setUploaderFilter(e.target.value as typeof uploaderFilter);
                    setSelected(new Set()); // #187: don't keep hidden rows selected
                  }}
                  aria-label="Filter by uploader"
                >
                  <option value="all">Everyone ({activeAll.length})</option>
                  <option value="staff">
                    Legal Terminus ({activeAll.filter((d) => (d.uploaderRole ?? 'staff') === 'staff').length})
                  </option>
                  <option value="client">
                    Client ({activeAll.filter((d) => d.uploaderRole === 'client').length})
                  </option>
                </select>
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                <span className="hidden sm:inline">Sort</span>
                <select
                  className="input-field py-1 px-2 text-xs w-auto"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortBy)}
                  aria-label="Sort documents"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="uploader-asc">Uploader (A–Z)</option>
                  <option value="uploader-desc">Uploader (Z–A)</option>
                </select>
              </label>
              {uploaderFilter !== 'all' && (
                <button
                  onClick={() => setUploaderFilter('all')}
                  className="text-xs text-brand-700 hover:underline"
                >
                  Clear filter
                </button>
              )}
            </div>
          )}

          {/* A filter that hides everything must say so, not look like an empty tab. */}
          {activeAll.length > 0 && active.length === 0 && (
            <p className="text-sm text-ink-muted px-1 py-3">
              No documents uploaded by {uploaderLabel(uploaderFilter === 'client' ? 'client' : 'staff')}.{' '}
              <button onClick={() => setUploaderFilter('all')} className="text-brand-700 hover:underline">
                Show all
              </button>
            </p>
          )}

          {/* #127: bulk-download toolbar — Select all + Download selected as a zip. */}
          {downloadable.length > 0 && (
            <div className="flex items-center justify-between gap-3 px-1">
              <button
                onClick={toggleAll}
                className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink"
              >
                {allSelected ? <CheckSquare className="w-4 h-4 text-brand-600" /> : <Square className="w-4 h-4" />}
                Select all
              </button>
              {selected.size > 0 && (
                <button
                  onClick={downloadSelected}
                  disabled={zipping}
                  className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {zipping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <DownloadCloud className="w-3.5 h-3.5" />}
                  Download selected ({selected.size})
                </button>
              )}
            </div>
          )}
          {active.map((d) => (
            <DocumentCard
              key={d.docId}
              doc={d}
              taskId={taskId}
              isStaff={isStaff}
              onChanged={invalidate}
              onReupload={(f, remarks) => upload.mutate({ file: f, remarks })}
              reuploading={upload.isPending}
              // #113/#128: an admin may still remove a submitted doc; a client
              // gets no delete on a submitted document (view/download only).
              onDelete={canDelete(d) ? () => askDelete(d) : undefined}
              deleting={remove.isPending}
              // #127: selectable for bulk download (only uploaded docs).
              selectable={d.status !== 'awaiting_upload'}
              selected={selected.has(d.docId)}
              onToggleSelect={() => toggleSel(d.docId)}
            />
          ))}
        </div>
      )}

      {archived.length > 0 && (
        <details className="card p-4">
          <summary className="text-sm font-medium text-ink-muted cursor-pointer flex items-center gap-2">
            <Archive className="w-4 h-4" /> Version history ({archived.length})
          </summary>
          <div className="mt-3 space-y-2.5">
            {archived.map((d) => (
              <DocumentCard key={d.docId} doc={d} taskId={taskId} isStaff={isStaff} onChanged={invalidate} archived />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

/* ── Upload guidelines (#136) ────────────────────────────────────────────────
   Incorporation-specific advice so the correct documents are uploaded and
   rejections drop. Shown to BOTH the internal team and the client. Collapsible so
   it informs without dominating the tab. Currently only the incorporation
   workflow has guidelines; other workflows render nothing. */
const INCORPORATION_GUIDELINES = [
  'All uploaded documents must be clear, complete, and easily readable.',
  'All Identity and Address Proofs must be self-attested by the respective individual before uploading.',
  'Utility Bills (Electricity/Gas/Water/Telephone, etc.) should not be older than 2 months from the date of upload.',
  'The Rental Agreement must be duly executed and signed by all parties and at least two witnesses. If the tenancy period is up to 11 months, a notarized agreement is generally acceptable. For a tenancy period exceeding 11 months, the agreement should be duly registered with the concerned Sub-Registrar Office.',
];

function UploadGuidelines({ workflowType }: { workflowType?: string }) {
  if (workflowType !== 'company-incorporation') return null;
  return (
    <details className="card p-0 overflow-hidden border-amber-200 bg-amber-50/40" open>
      <summary className="flex items-center gap-2 px-4 py-3 cursor-pointer select-none text-sm font-semibold text-amber-900">
        <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
        Document Upload Guidelines (Incorporation)
      </summary>
      <ul className="px-4 pb-4 pl-10 space-y-1.5 list-disc marker:text-amber-500">
        {INCORPORATION_GUIDELINES.map((g, i) => (
          <li key={i} className="text-sm text-amber-900/90 leading-relaxed">{g}</li>
        ))}
      </ul>
    </details>
  );
}

/* ── Uploader ──────────────────────────────────────────────────────────────── */

/**
 * The upload box. LT #384 (firm, 3 Dec): no Document type; files are chosen
 * first and listed, the REQUIRED Remarks box sits below them, and Upload sends
 * them all with those remarks (each file lands as its own draft).
 */
function Uploader({ onUpload, busy, isClient }: {
  onUpload: (files: File[], remarks: string) => Promise<boolean>; busy: boolean; isClient: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [remarks, setRemarks] = useState('');
  const [tried, setTried] = useState(false);
  const missing = !remarks.trim();
  const send = async () => {
    setTried(true);
    if (!files.length || missing) return;
    const sent = files;
    // Clear only what was sent: a file picked while the upload ran stays chosen.
    if (await onUpload(sent, remarks.trim())) {
      setFiles((now) => now.filter((f) => !sent.includes(f)));
      setRemarks(''); setTried(false);
    }
  };
  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">Upload a document</p>
          <p className="text-xs text-ink-muted mt-0.5">PDF, JPG, PNG, DOCX, Excel, CSV, JSON, TXT, ZIP or RAR · max 10MB · select multiple files at once</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ALLOWED_DOC_EXT}
          multiple
          className="hidden"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            if (picked.length) setFiles((f) => [...f, ...picked]);
            e.target.value = ''; // allow re-picking the same file(s)
          }}
        />
        <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="btn-secondary inline-flex items-center gap-1.5 min-h-11">
          <Upload className="w-4 h-4" /> {files.length ? 'Add more files' : 'Choose file(s)'}
        </button>
      </div>

      {files.length > 0 && (
        <>
          <ul className="space-y-1.5" aria-label="Files to upload">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 rounded-lg bg-surface-soft px-3 py-2 text-sm">
                <span className="flex items-center gap-2 min-w-0"><FileText className="w-4 h-4 text-ink-muted shrink-0" /><span className="truncate">{f.name}</span></span>
                <button type="button" onClick={() => setFiles((list) => list.filter((_, j) => j !== i))} disabled={busy}
                  aria-label={`Remove ${f.name}`} className="min-h-11 min-w-11 flex items-center justify-center text-ink-muted hover:text-ink">
                  <X className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
          <label className="block">
            <span className="text-xs font-medium text-ink">Remarks <span className="text-red-600">*</span>
              <span className="text-ink-faint font-normal">{isClient ? '' : ' · shown with the document, also to the client once shared'}</span></span>
            <textarea
              name="remarks"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="What is this document? e.g. Bank statement for October"
              maxLength={500}
              rows={2}
              required
              aria-invalid={tried && missing}
              className="input-field mt-1 w-full"
            />
            {tried && missing && <span className="block text-xs text-red-600 mt-1">Please add remarks for this document.</span>}
          </label>
          <div className="flex justify-end">
            <button type="button" onClick={send} disabled={busy} className="btn-primary inline-flex items-center gap-1.5 min-h-11">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {busy ? 'Uploading…' : `Upload ${files.length > 1 ? `${files.length} files` : 'file'}`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}


/* ── Document card ───────────────────────────────────────────────────────────── */

const STATUS_META: Record<DocumentStatus, { label: string; cls: string; Icon: typeof Clock }> = {
  awaiting_upload: { label: 'Awaiting upload', cls: 'bg-surface-card text-ink-muted', Icon: Clock },
  draft:           { label: 'Draft',           cls: 'bg-brand-50 text-brand-700',     Icon: FilePlus2 },
  pending_review:  { label: 'Pending review',  cls: 'bg-amber-50 text-amber-700',     Icon: Clock },
  approved:        { label: 'Approved',        cls: 'bg-emerald-50 text-emerald-700', Icon: CheckCircle2 },
  // #125: "Rejected" reads as a dead end; the client is being asked to send a new
  // copy, so the badge says what's needed instead.
  rejected:        { label: 'Re-submission Required', cls: 'bg-red-50 text-red-600',   Icon: AlertCircle },
  archived:        { label: 'Archived',        cls: 'bg-surface-card text-ink-faint', Icon: Archive },
};

function DocumentCard({
  doc, taskId, isStaff, onChanged, archived, onReupload, reuploading, onDelete, deleting,
  selectable, selected, onToggleSelect,
}: {
  doc: TaskDocument;
  taskId: string;
  isStaff: boolean;
  onChanged: () => void;
  archived?: boolean;
  onReupload?: (f: File, remarks: string) => void;
  reuploading?: boolean;
  /** #113: when provided, a Delete action is shown (confirmed by the caller). */
  onDelete?: () => void;
  deleting?: boolean;
  /** #127: bulk-download selection. */
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
}) {
  const toast = useToast();
  const reuploadRef = useRef<HTMLInputElement>(null);
  const [reFile, setReFile] = useState<File | null>(null);
  const [reRemarks, setReRemarks] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [remark, setRemark] = useState('');
  const meta = STATUS_META[doc.status];

  const review = useMutation({
    mutationFn: (vars: { action: 'approve' | 'reject'; remark?: string }) =>
      reviewDocument(taskId, doc.docId, vars.action, vars.remark),
    onSuccess: () => { setRejecting(false); setRemark(''); onChanged(); },
    onError: (e: Error) => toast.error(e.message || 'Could not update the document.'),
  });

  // #125: internal team shares/hides a document from the client.
  const visibility = useMutation({
    mutationFn: (next: boolean) => setDocumentVisibility(taskId, doc.docId, next),
    onSuccess: (_r, next) => { onChanged(); toast.success(next ? 'Shared with the client.' : 'Hidden from the client — internal only.'); },
    onError: (e: Error) => toast.error(e.message || 'Could not change visibility.'),
  });

  const open = useMutation({
    mutationFn: () => openDocument(taskId, doc.docId),
    onError: (e: Error) => toast.error(e.message || 'Could not open the document.'),
  });

  return (
    <div className={`card p-4 ${archived ? 'opacity-70' : ''} ${selected ? 'ring-1 ring-brand-300' : ''}`}>
      {/* #158: on a phone the action cluster (Share/View/delete) used to hold the
          row hostage as shrink-0, collapsing the filename column to ~35px ("Ad…").
          The row now stacks below sm, and the info block claims the space with
          flex-1 min-w-0 so the name ellipsizes properly instead of vanishing. */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {/* #127: selection checkbox for bulk download. */}
          {selectable && (
            <input
              type="checkbox"
              className="h-4 w-4 mt-0.5 shrink-0"
              checked={!!selected}
              onChange={onToggleSelect}
              aria-label={`Select ${doc.fileName}`}
            />
          )}
          <span className="w-9 h-9 rounded-lg bg-surface-soft flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4 text-ink-muted" />
          </span>
          <div className="min-w-0">
            {/* #79: show the document type name (PAN, TAN, …) with the file name as
                secondary. Falls back to just the file name when no type was set. */}
            <p className="text-sm font-medium text-ink truncate">{doc.docType || doc.fileName}</p>
            {doc.docType && <p className="text-[11px] text-ink-faint break-all line-clamp-2 sm:line-clamp-1">{doc.fileName}</p>}
            {/* LT #384: the uploader's note, under the name — highlighted so it is noticed. */}
            {doc.remarks && (
              <p className="mt-1 rounded-md bg-brand-50 px-2 py-1 text-sm font-semibold text-ink whitespace-pre-line break-words" data-testid="doc-remarks">
                <span className="text-ink-muted font-medium">Remarks:</span> {doc.remarks}
              </p>
            )}
            {/* LT #384: a draft from before remarks were required gets them here. */}
            {!doc.remarks && doc.status === 'draft' && <DraftRemarks taskId={taskId} docId={doc.docId} onSaved={onChanged} />}
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className={`badge ${meta.cls} inline-flex items-center gap-1`}>
                <meta.Icon className="w-3 h-3" /> {meta.label}
              </span>
              {/* #125: who uploaded it — Legal Terminus (internal) or the Client. */}
              {doc.uploaderRole && (
                <span className={`badge inline-flex items-center gap-1 ${
                  doc.uploaderRole === 'client' ? 'bg-blue-50 text-blue-700' : 'bg-brand-50 text-brand-700'
                }`}>
                  <Building2 className="w-3 h-3" />
                  {uploaderLabel(doc.uploaderRole)}
                </span>
              )}
              {/* #125: STAFF-ONLY sharing state, so the team can see at a glance
                  which documents the client can view. Hidden from the client (they
                  only ever see docs already shared with them). Not shown on drafts
                  (nothing to share yet) or archived versions. */}
              {isStaff && !archived && doc.status !== 'draft' && doc.status !== 'awaiting_upload' && (
                <span className={`badge inline-flex items-center gap-1 ${
                  doc.clientVisible ? 'bg-emerald-50 text-emerald-700' : 'bg-surface-soft text-ink-muted'
                }`}>
                  {doc.clientVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  {doc.clientVisible ? 'Shared with client' : 'Internal only'}
                </span>
              )}
              {doc.stepNumber != null && <span className="text-[11px] text-ink-faint">Step {doc.stepNumber}</span>}
            </div>
            {/* #186: when the document arrived — date AND time, so uploads on the
                same day are still distinguishable. Omitted when unknown (older
                records) rather than rendering a placeholder. */}
            {formatUploadedAt(doc.uploadedAt) && (
              <p className="text-[11px] text-ink-faint mt-1">
                Uploaded {formatUploadedAt(doc.uploadedAt)}
              </p>
            )}
          </div>
        </div>
        {/* #113: View (open) + Delete actions. Upload is the panel's own control. */}
        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto sm:shrink-0">
          {/* #125: staff share/hide toggle. Only meaningful once a doc exists and is
              past draft; never on archived versions. */}
          {isStaff && !archived && doc.status !== 'draft' && doc.status !== 'awaiting_upload' && (
            <button
              onClick={() => visibility.mutate(!doc.clientVisible)}
              disabled={visibility.isPending}
              title={doc.clientVisible ? 'Hide from the client (internal only)' : 'Share with the client'}
              className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {visibility.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                : doc.clientVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {doc.clientVisible ? 'Make internal' : 'Share'}
            </button>
          )}
          {doc.status !== 'awaiting_upload' && (
            <button
              onClick={() => open.mutate()}
              disabled={open.isPending}
              className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1.5"
            >
              {open.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              View
            </button>
          )}
          {onDelete && (
            <button
              onClick={onDelete}
              disabled={deleting}
              title="Delete this document"
              aria-label={`Delete ${doc.fileName}`}
              className="py-1.5 px-2 text-xs rounded-lg text-red-600 hover:bg-red-50 inline-flex items-center gap-1 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Rejection remark — visible to both roles so the client knows what to fix. */}
      {doc.status === 'rejected' && doc.rejectionRemark && (
        <p className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2 mt-3">{doc.rejectionRemark}</p>
      )}

      {/* Staff review actions (pending only, not on archived). */}
      {isStaff && !archived && doc.status === 'pending_review' && (
        <div className="mt-3">
          {!rejecting ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => review.mutate({ action: 'approve' })}
                disabled={review.isPending}
                className="btn-primary py-1.5 inline-flex items-center gap-1.5"
              >
                {review.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Approve
              </button>
              <button onClick={() => setRejecting(true)} disabled={review.isPending} className="btn-secondary py-1.5 inline-flex items-center gap-1.5">
                <X className="w-4 h-4" /> Reject
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <textarea
                className="input-field text-sm w-full"
                rows={2}
                placeholder="Reason for rejection (shown to the client)…"
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                autoFocus
              />
              <div className="flex items-center gap-2">
                <button
                  onClick={() => review.mutate({ action: 'reject', remark: remark.trim() })}
                  disabled={review.isPending || !remark.trim()}
                  className="btn-primary py-1.5 bg-red-600 hover:bg-red-700 inline-flex items-center gap-1.5"
                >
                  {review.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />} Confirm rejection
                </button>
                <button onClick={() => { setRejecting(false); setRemark(''); }} disabled={review.isPending} className="btn-ghost py-1.5">
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Re-upload after rejection (E05-S03) — available to whoever is viewing.
          LT #384: the new version needs remarks too (the earlier ones are offered). */}
      {!archived && doc.status === 'rejected' && onReupload && (
        <div className="mt-3 space-y-2">
          <input
            ref={reuploadRef}
            type="file"
            accept={ALLOWED_DOC_EXT}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) { setReFile(f); setReRemarks((r) => r || doc.remarks || ''); }
              e.target.value = '';
            }}
          />
          {!reFile ? (
            <button onClick={() => reuploadRef.current?.click()} disabled={reuploading} className="btn-secondary py-1.5 inline-flex items-center gap-1.5">
              <Upload className="w-4 h-4" /> Re-upload
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-ink truncate">{reFile.name}</p>
              <label className="block">
                <span className="text-xs font-medium text-ink">Remarks <span className="text-red-600">*</span></span>
                <textarea value={reRemarks} onChange={(e) => setReRemarks(e.target.value)} rows={2} maxLength={500}
                  className="input-field mt-1 w-full" aria-label="Remarks for the new version" />
              </label>
              <div className="flex gap-2 justify-end">
                <button type="button" className="btn-ghost" onClick={() => { setReFile(null); setReRemarks(''); }} disabled={reuploading}>Cancel</button>
                <button type="button" className="btn-primary inline-flex items-center gap-1.5" disabled={reuploading || !reRemarks.trim()}
                  onClick={() => { onReupload(reFile, reRemarks.trim()); setReFile(null); setReRemarks(''); }}>
                  {reuploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Upload new version
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** LT #384: add remarks to a draft uploaded before they were required. */
function DraftRemarks({ taskId, docId, onSaved }: { taskId: string; docId: string; onSaved: () => void }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const save = useMutation({
    mutationFn: () => setDocumentRemarks(taskId, docId, text.trim()),
    onSuccess: () => { onSaved(); toast.success('Remarks saved.'); },
    onError: (e: Error) => toast.error(e.message || 'Could not save the remarks.'),
  });
  return (
    <div className="mt-2 flex gap-2 items-start">
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={500}
        placeholder="Add remarks (required to submit)" aria-label="Add remarks" className="input-field flex-1 py-1.5 text-sm" />
      <button type="button" className="btn-secondary py-1.5" disabled={!text.trim() || save.isPending} onClick={() => save.mutate()}>
        {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
      </button>
    </div>
  );
}
