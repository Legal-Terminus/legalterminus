import { apiFetch } from './client';
import type { Task, PaymentStatus } from '../types/task';
import { fetchAllPages } from './pagination';

export interface TasksPage {
  data: Task[];
  nextCursor: string | null;
}

/** Paginated list. Returns { data, nextCursor }. */
export const getTasksPage = (params?: Record<string, string>) => {
  const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
  return apiFetch<TasksPage>(`/api/tasks${qs}`);
};

/**
 * EVERY matter the caller can see, following the cursor to the end.
 *
 * #275: this returned only the first page — the 25 most recently updated
 * matters — and the Matters page filtered that in the browser. Once a firm had
 * more than 25 matters, a completed one dropped off the list as soon as 25
 * others were touched after it, and "Status: Completed" could only find the few
 * still inside the first page. The dashboard's counts had the same blind spot.
 */
export const getTasks = (params?: Record<string, string>): Promise<Task[]> =>
  fetchAllPages(
    (cursor) => getTasksPage({ ...params, limit: '100', ...(cursor ? { cursor } : {}) }),
    (t) => t.id,
  );
export const getTask = (id: string) => apiFetch<Task>(`/api/tasks/${id}`);

/** A workflow event (intent) sent to the backend-authoritative transition endpoint. */
export interface WorkflowEventInput {
  type:
    | 'COMPLETE_STEP' | 'RECORD_PAYMENT' | 'ADMIN_OVERRIDE_PAYMENT' | 'BRANCH_DECISION'
    | 'CLIENT_APPROVE' | 'CLIENT_REJECT' | 'GOVT_APPROVE' | 'GOVT_REJECT'
    | 'REWORK'; // #56: staff "Reject / Need Correction"
  newStatus?: 'not_paid' | 'part_paid' | 'fully_paid';
  branch?: string;
  remark?: string;
  reason?: string;
  /** #115: share THIS step comment with the client (staff opt-in; default false). */
  commentClientVisible?: boolean;
}

/** Advance a task by firing a workflow event. Backend enforces guards. */
export const advanceTask = (taskId: string, event: WorkflowEventInput) =>
  apiFetch<Task>(`/api/tasks/${taskId}/transition`, {
    method: 'POST',
    body: JSON.stringify({ event }),
  });
export const createTask = (body: Partial<Task>) =>
  apiFetch<Task>('/api/tasks', { method: 'POST', body: JSON.stringify(body) });

/** Assign a service's workflow to a client → creates a task. */
export const assignServiceToClient = (input: {
  clientUid: string;
  serviceKey: string;
  serviceName?: string;
  organisation?: string; // #104: per-matter organisation (used in email subjects)
  /** #149: extra recipients CC'd on every email for this matter. */
  ccEmails?: string[];
  // #51: payment captured at creation. 'not_paid' routes the matter to admin
  // approval; part/full capture amounts that mirror into the Payment module.
  paymentStatus?: 'not_paid' | 'part_paid' | 'fully_paid';
  totalCost?: number;
  amountReceived?: number;
  paymentMode?: string;
  paymentDescription?: string; // #147: note on how the payment was received
  professionalUid?: string; // #85: optional handling professional (staff UID)
  recurrence?: 'monthly' | 'quarterly'; // #167 (on a GST return service: the client's GST schedule, LT #386)
  /** LT #385: GST return service only — create one matter per period from this one up to now. */
  gstStartPeriod?: string;
}) =>
  apiFetch<Task & { created?: { id: string; period: string; status: string }[]; skipped?: string[]; message?: string }>(
    '/api/tasks', { method: 'POST', body: JSON.stringify(input) });

/** Set/clear the handling professional on a matter (#85). Admin/manager, or the
 *  matter's assigned member. Pass null to clear. */
export const setMatterProfessional = (id: string, professionalUid: string | null) =>
  apiFetch<{ success: boolean }>(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ professionalUid }),
  });
/** #153: correct a matter's organisation name at any time — during an active
 *  matter and after completion. Admin/manager. Pass null/'' to clear it. */
export const setMatterOrganisation = (id: string, organisation: string | null) =>
  apiFetch<{ success: boolean }>(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ organisation }),
  });

/** #149: replace a matter's CC recipients. Admin/manager. [] clears them. */
export const setMatterCcEmails = (id: string, ccEmails: string[]) =>
  apiFetch<{ success: boolean }>(`/api/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ ccEmails }),
  });
export const updateTask = (id: string, body: Partial<Task>) =>
  apiFetch<Task>(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
export const deleteTask = (id: string) =>
  apiFetch<void>(`/api/tasks/${id}`, { method: 'DELETE' });

/** Edit a matter's payment details after creation (GitHub #78). Admin/manager.
 *  #202: the amount paid and the status are not sent — both follow from the
 *  payment history, and the backend rejects them. */
export interface PaymentUpdate {
  totalCost?: number;
  paymentMode?: string | null;
  paymentDescription?: string | null; // #147
  /** #220: whether the client sees Pay Now for the amount due. */
  onlinePaymentEnabled?: boolean;
}
export const updatePayment = (id: string, body: PaymentUpdate) =>
  apiFetch<{ success: boolean } & Required<PaymentUpdate> & { amountPaid: number; paymentStatus: PaymentStatus; amountDue: number }>(
    `/api/tasks/${id}/payment`,
    { method: 'PATCH', body: JSON.stringify(body) },
  );

/** Approve a matter pending admin approval (E03-S04) → it goes active. Admin only. */
export const approveTask = (id: string) =>
  apiFetch<{ success: boolean; status: string }>(`/api/tasks/${id}/approve`, { method: 'POST' });

/** Reject a matter pending admin approval with a reason (E03-S04). Admin only. */
export const rejectTask = (id: string, reason: string) =>
  apiFetch<{ success: boolean; status: string }>(`/api/tasks/${id}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });

/** Stop/cancel an in-flight matter when a client discontinues (GitHub #41).
 *  Admin-only (GitHub #70). Requires a reason. */
export const stopTask = (id: string, reason: string) =>
  apiFetch<{ success: boolean; status: string }>(`/api/tasks/${id}/stop`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });

/** Restart a previously stopped matter, resuming from where it left off (GitHub #71).
 *  Admin-only. The matter goes back to `active` at its saved current step. */
export const restartTask = (id: string) =>
  apiFetch<{ success: boolean; status: string }>(`/api/tasks/${id}/restart`, { method: 'POST' });

/** Archive a matter — non-destructive alternative to delete (admin-only delete).
 *  Admin-only (GitHub #70). Preserves data; removes it from active lists. */
export const archiveTask = (id: string) =>
  apiFetch<{ success: boolean; status: string }>(`/api/tasks/${id}/archive`, { method: 'POST' });

/** An entry in a matter's activity thread (from the events audit subcollection). */
export interface TaskEvent {
  /** #431: present from the API since the `since` reads; used to merge them. */
  id?: string;
  type: string;
  comment: string | null;
  fromStep: number | null;
  toStep: number | null;
  byRole: string | null;
  byName: string;
  at: string | null;
}

/** Activity thread for a matter — who did what, when, with comments. */
export const getTaskEvents = async (taskId: string, since?: string): Promise<TaskEvent[]> =>
  (await apiFetch<{ data: TaskEvent[] }>(
    `/api/tasks/${taskId}/events${since ? `?since=${encodeURIComponent(since)}` : ''}`,
  )).data;

/**
 * #431: the history is append-only, so after the first load only entries from the
 * newest one on are read (`since`, inclusive) and merged by id. Falls back to a
 * full read when the cache has no ids or no times.
 */
export async function getTaskEventsIncremental(taskId: string, cached: TaskEvent[] | undefined): Promise<TaskEvent[]> {
  const last = cached?.length ? cached[cached.length - 1] : undefined;
  if (!cached || !last?.at || cached.some((e) => !e.id)) return getTaskEvents(taskId);
  const fresh = await getTaskEvents(taskId, last.at);
  const seen = new Set(cached.map((e) => e.id));
  const added = fresh.filter((e) => e.id && !seen.has(e.id));
  return added.length ? [...cached, ...added] : cached;
}

/** Assign (or clear, with null) a whole matter to a staff user. Routes its active step too. */
export const assignMatter = (taskId: string, assignedTo: string | null) =>
  apiFetch<void>(`/api/tasks/${taskId}`, {
    method: 'PATCH',
    body: JSON.stringify({ assignedTo }),
  });

/** Toggle urgent flag on a whole task */
export const setTaskUrgent = (taskId: string, isUrgent: boolean) =>
  apiFetch<void>(`/api/tasks/${taskId}`, {
    method: 'PATCH',
    body: JSON.stringify({ isUrgent }),
  });

/** Toggle urgent flag on a specific step */
export const setStepUrgent = (taskId: string, stepId: string, isUrgent: boolean) =>
  apiFetch<void>(`/api/tasks/${taskId}/steps/${stepId}`, {
    method: 'PATCH',
    body: JSON.stringify({ isUrgent }),
  });

/** A row in the cross-matter "My Tasks" worklist (the active step of an open matter). */
export interface MyStepRow {
  taskId: string;
  clientName: string;
  serviceName: string;
  isUrgent: boolean;
  updatedAt: string | null;
  stepNumber: number;
  stepTitle: string;
  assignedRole: string | null;
  assignedTo: string | null;
  // Due date of the active step (E13-S03); null when the step has no ETA.
  dueAt: string | null;
  // #50: My Tasks only ever holds my own steps or the unassigned pickup pool.
  bucket: 'assigned' | 'unassigned';
}

/** A matter awaiting the current user's approval (E11-S04). */
export interface MyApprovalRow {
  taskId: string;
  clientName: string;
  serviceName: string;
  createdByName: string;
  isUrgent: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

/** Full "My Tasks" payload: the active-step worklist + matters awaiting my approval. */
export interface MyStepsResponse {
  data: MyStepRow[];
  approvals: MyApprovalRow[];
}

/** Consolidated step worklist + approvals for the current staff user across all matters. */
export const getMySteps = (): Promise<MyStepsResponse> =>
  apiFetch<MyStepsResponse>('/api/tasks/my-steps');

/**
 * Assign (or clear, with null) a specific step to a staff user. Direct + immediate
 * (no acceptance handshake); the backend records the change in the activity thread.
 */
export const assignStep = (taskId: string, stepNumber: number, assignedTo: string | null) =>
  apiFetch<void>(`/api/tasks/${taskId}/steps/${stepNumber}`, {
    method: 'PATCH',
    body: JSON.stringify({ assignedTo }),
  });

/**
 * #192: set EVERY owner of a step at once (an empty list unassigns it). The
 * first uid becomes the primary. Any one of them may complete the step.
 */
export const setStepAssignees = (taskId: string, stepNumber: number, assignedToUids: string[]) =>
  apiFetch<void>(`/api/tasks/${taskId}/steps/${stepNumber}`, {
    method: 'PATCH',
    body: JSON.stringify({ assignedToUids }),
  });

/** #116: reopen a completed step — ADMIN only. Rewinds the workflow to that step
 *  (later steps revert to pending). Returns the new current step. */
export const reopenStep = (taskId: string, stepNumber: number, reason?: string) =>
  apiFetch<{ success: boolean; status: string; currentStepNumber: number }>(
    `/api/tasks/${taskId}/steps/${stepNumber}/reopen`,
    { method: 'POST', body: JSON.stringify(reason ? { reason } : {}) },
  );

/** #105: staff post a client-visible note onto a step WITHOUT advancing it —
 *  fills the client's read-only info box on approval steps. */
export const postStepNote = (taskId: string, stepNumber: number, note: string) =>
  apiFetch<{ success: boolean; at: string }>(
    `/api/tasks/${taskId}/steps/${stepNumber}/note`,
    { method: 'POST', body: JSON.stringify({ note }) },
  );

/** #294: staff save (or change) the date a GSTR-1 / GSTR-3B return was filed;
 *  `null` removes it. The server checks the range and who may. */
export const saveFilingDate = (taskId: string, stepNumber: number, date: string | null) =>
  apiFetch<{ stepNumber: number; form: string; date: string | null; previous?: string | null; changed: boolean }>(
    `/api/tasks/${taskId}/steps/${stepNumber}/filed-on`,
    { method: 'PUT', body: JSON.stringify({ date }) },
  );

/** LT #369: the admin's remarks on a matter (Master Sheet). Blank clears them. */
export const saveAdminRemarks = (taskId: string, adminRemarks: string) =>
  apiFetch<{ taskId: string; adminRemarks: string | null; adminRemarksAt: string }>(
    `/api/tasks/${taskId}/admin-remarks`,
    { method: 'PUT', body: JSON.stringify({ adminRemarks }) },
  );

/** LT #368: mark a matter Audited (only once fully paid) or Un-audited. Admin only. */
export const saveAudit = (taskId: string, audited: boolean) =>
  apiFetch<{ taskId: string; auditStatus: 'audited' | 'unaudited'; auditedAt?: string | null; auditedByName?: string | null; changed: boolean }>(
    `/api/tasks/${taskId}/audit`,
    { method: 'PUT', body: JSON.stringify({ audited }) },
  );

/* ── #167: recurring matters ──────────────────────────────────────────────── */

export type Recurrence = 'monthly' | 'quarterly';

export interface RecurringDueRow {
  id: string;
  serviceName: string;
  clientName: string;
  organisation: string | null;
  recurrence: Recurrence;
  recurrenceNextDueAt: string;
  recurrenceEndsAt: string | null;
}

/** Matters whose next occurrence is due or overdue (admin/manager). */
export const getRecurringDue = () =>
  apiFetch<{ data: RecurringDueRow[] }>('/api/tasks/recurring/due').then((r) => r.data);

/**
 * Create the next occurrence from an existing matter and roll its schedule
 * forward one period. Payment is not copied — the new period is charged on its
 * own terms.
 */
export const duplicateTask = (taskId: string) =>
  apiFetch<{ id: string }>(`/api/tasks/${taskId}/duplicate`, { method: 'POST' });

/** Who owns a board card's current step. Same union as `OwnerType` in
 *  workflowDefinitions — named separately because the board's read model is
 *  server-shaped and must not drift with the editor's type. */
export type BoardOwner = 'team' | 'client' | 'govt';

export interface BoardCard {
  /** Story 31.2 + board fix: progress by step POSITION, not stepNumber. */
  stepPosition?: number | null;
  stepTotal?: number | null;
  progressPct?: number | null;
  id: string;
  clientName: string;
  organisation: string;
  serviceName: string;
  stepTitle: string;
  stepNumber: number | null;
  owner: BoardOwner;
  phaseId: string;
  isUrgent: boolean;
  assignedTo: string | null;
  assignedToName: string | null;
  daysInStep: number | null;
}

export interface BoardLane {
  defId: string;
  name: string;
  total: number;
  columns: { id: string; name: string; cards: BoardCard[] }[];
}

/**
 * The board's read model: phases and step ownership joined server-side, because
 * neither lives on the task document and the definitions list returns summaries
 * only. Read-only — the board never moves a matter.
 */
export const getMattersBoard = () => apiFetch<{ lanes: BoardLane[] }>('/api/matters/board');

/** Form steps (ported from Ambyflow, Story 34.3). */
export interface FormField {
  key: string;
  label: string;
  type: 'text' | 'longtext' | 'number' | 'date' | 'select' | 'yesno';
  required?: boolean;
  help?: string | null;
  options?: string[];
  /** Staff-only; the server omits these from the client view. */
  internalNote?: string;
  mapsTo?: string;
}

export interface StepForm {
  title?: string | null;
  description?: string | null;
  fields: FormField[];
}

export interface FormStepState {
  form: StepForm;
  answers: Record<string, unknown>;
  status: 'empty' | 'draft' | 'submitted';
  submittedAt: string | null;
}

export const getFormStep = (taskId: string, stepNumber: number) =>
  apiFetch<FormStepState>(`/api/tasks/${taskId}/form/${stepNumber}`);

/** `submit: false` saves a partial draft; `true` enforces required fields. */
export const saveFormStep = (
  taskId: string,
  stepNumber: number,
  answers: Record<string, unknown>,
  submit: boolean,
) =>
  apiFetch<{ status: string; answers: Record<string, unknown>; profileUpdated?: string[] }>(
    `/api/tasks/${taskId}/form/${stepNumber}`,
    { method: 'PUT', body: JSON.stringify({ answers, submit }) },
  );

/** LT #386: stop (false) or resume (true) automatic creation of the client's GST return matters. Admin / manager. */
/** Story 48.9 (LT #398): save values staff record on a task; null removes one. */
export const saveRecordedValues = (taskId: string, stepNumber: number, values: Record<string, string | null>) =>
  apiFetch<{ stepNumber: number; values: Record<string, string>; changed: boolean }>(
    `/api/tasks/${taskId}/steps/${stepNumber}/values`,
    { method: 'PUT', body: JSON.stringify({ values }) },
  );

export const setGstAutoCreation = (taskId: string, on: boolean) =>
  apiFetch<{ gstAutoCreation: 'monthly' | 'quarterly' | null }>(
    `/api/tasks/${taskId}/gst-auto-creation`,
    { method: 'PUT', body: JSON.stringify({ on }) },
  );

/** #431: opaque fingerprints of a matter's parts; a part is reloaded only when its value changes. */
export interface TaskVersion {
  matter: string;
  events: string;
  documents: string;
  messages: string;
}

export const getTaskVersion = (taskId: string) => apiFetch<TaskVersion>(`/api/tasks/${taskId}/version`);
