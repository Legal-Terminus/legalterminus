import { z } from "zod";
import { MESSAGE_MAX_INPUT_CHARS } from "../../../shared/richText/limits.js";

/**
 * Task schemas. Validation for the task endpoints (create/assign, list filters,
 * updates). Mirrors the Zod-on-write convention used across the API.
 */

const shortText = z.string().trim().min(1).max(200);

// POST /api/tasks — assign a service workflow to a client.
// #51: payment status is chosen at creation. For part/full payment, amount fields
// are captured and mirrored into the matter's payment module. 'not_paid' routes
// the matter to admin approval (handled in the controller) rather than going live.
export const taskCreateSchema = z.object({
  clientUid: shortText,
  serviceKey: shortText,
  serviceName: z.string().trim().max(200).optional(),
  // #104: per-matter organisation name (entered at creation), used in email subjects.
  organisation: z.string().trim().max(200).optional(),
  // #149: additional email addresses for THIS matter. The client's own address
  // stays the To recipient; these are CC'd on every automated email.
  ccEmails: z.array(z.string().trim().toLowerCase().email().max(254)).max(20).optional(),
  paymentStatus: z.enum(['not_paid', 'part_paid', 'fully_paid']).default('not_paid'),
  totalCost: z.number().min(0).max(1e9).optional(),
  amountReceived: z.number().min(0).max(1e9).optional(),
  paymentMode: z.string().trim().max(60).optional(),
  // #147: free-text note on how the payment arrived — for payments split across
  // several modes (e.g. "₹1,000 via UPI and ₹500 in Cash"). Optional.
  paymentDescription: z.string().trim().max(1000).optional(),
  // #85: optional handling professional (a staff user UID). Validated in controller.
  // #181: ADDITIONAL professionals on this matter, by email. Each gets the same
  // view-only access as the named `professionalUid` — access is granted PER
  // MATTER, so nobody inherits a professional's whole book of work.
  additionalProfessionalEmails: z.array(z.string().trim().toLowerCase().email().max(254)).max(20).optional(),
  professionalUid: z.string().trim().max(200).nullable().optional(),
  // #167: mark the matter as recurring. A due schedule auto-creates the next
  // matter via the sweep in tasks.controller.js (runRecurringSweep).
  recurrence: z.enum(['monthly', 'quarterly']).nullable().optional(),
  // E35: the real-world date a workflow's deadlines hang off — an AGM date, a
  // notice date. Required only when the chosen service's definition references
  // it, which the controller checks. The schema is .strict(), so without this
  // the field would be silently stripped and every such deadline would fall
  // back to a duration.
  anchorDate: z.string().trim().max(30).optional(),
  // LT #385: start a GST return client's matters from an earlier period — a
  // period key ('2026-07' monthly, '2026-27-Q1' quarterly). The server checks it
  // against the periods it offers; one matter is created per period up to now.
  gstStartPeriod: z.string().trim().regex(/^\d{4}-(\d{2}|\d{2}-Q[1-4])$/, 'Choose a starting period from the list.').optional(),
}).strict().refine(
  (b) => b.paymentStatus === 'not_paid' || typeof b.amountReceived === 'number',
  { message: 'amountReceived is required for part/full payment', path: ['amountReceived'] },
).refine(
  // #117: "Full payment" must actually BE full — reject it while a balance is due.
  // (totalCost omitted → nothing to compare against, so don't block.)
  (b) => b.paymentStatus !== 'fully_paid'
    || typeof b.totalCost !== 'number'
    || (b.amountReceived ?? 0) >= b.totalCost,
  {
    message: 'Payment Status cannot be set to "Full Payment" because an outstanding balance exists. '
      + 'Please either receive the full amount or change the Payment Status to "Part Payment".',
    path: ['paymentStatus'],
  },
);

// PATCH /api/tasks/:taskId — currently only isUrgent is writable here.
export const taskUpdateSchema = z.object({
  isUrgent: z.boolean().optional(),
  // #153: the organisation name is correctable at ANY time — during an active
  // matter and after it completes. It is a label, not workflow state: changing it
  // touches no steps, payments, documents or history.
  organisation: z.string().trim().max(200).nullable().optional(),
  // #149: add / edit / remove the matter's CC recipients at any time. An empty
  // array clears them; an absent key leaves them untouched.
  ccEmails: z.array(z.string().trim().toLowerCase().email().max(254)).max(20).optional(),
  // Assign the whole matter to a staff user (UID), or null/'' to unassign.
  assignedTo: z.string().trim().max(200).nullable().optional(),
  // #181: ADDITIONAL professionals on this matter, by email. Each gets the same
  // view-only access as the named `professionalUid` — access is granted PER
  // MATTER, so nobody inherits a professional's whole book of work.
  additionalProfessionalEmails: z.array(z.string().trim().toLowerCase().email().max(254)).max(20).optional(),
  // #85: set/clear the handling professional (a staff user UID). Validated in controller.
  professionalUid: z.string().trim().max(200).nullable().optional(),
  // #167: set/change the cadence, or null to STOP recurring.
  recurrence: z.enum(['monthly', 'quarterly']).nullable().optional(),
  // #167: pin the next occurrence to an exact date. Statutory deadlines are
  // calendar-fixed (GST returns fall on the 11th/20th), not "a month after
  // someone clicked", so the schedule must be alignable.
  recurrenceNextDueAt: z.string().datetime({ offset: true }).optional(),
}).strict().refine((b) => Object.keys(b).length > 0, {
  message: 'No updatable fields provided',
});

// PATCH /api/tasks/:taskId/payment — edit payment details after creation (#78).
// Admin/manager.
// #202: the amount paid and the status are NOT accepted — both follow from the
// payment history — so `.strict()` rejects them.
export const taskPaymentUpdateSchema = z.object({
  totalCost: z.number().min(0).max(1e9).optional(),
  paymentMode: z.string().trim().max(60).nullable().optional(),
  // #147: editable after creation alongside the other payment details.
  paymentDescription: z.string().trim().max(1000).nullable().optional(),
  // #220: whether the client sees Pay Now for the amount due on this matter.
  onlinePaymentEnabled: z.boolean().optional(),
}).strict().refine((b) => Object.keys(b).length > 0, {
  message: 'No payment fields provided',
});

// POST /api/tasks/:taskId/payments — record ONE payment against a matter (#148).
// Payments accumulate in a subcollection; the task doc keeps amountPaid/amountDue
// as rollups recomputed from the ledger, so instalments never overwrite each other.
export const paymentCreateSchema = z.object({
  amount: z.number().positive().max(1e9),
  mode: z.string().trim().min(1).max(60),
  // Defaults to "now" when omitted; back-dating a received payment is allowed.
  paidAt: z.string().trim().max(40).optional(),
  reference: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(1000).optional(),
}).strict();

// PATCH /api/tasks/:taskId/payments/:paymentId — correct a recorded payment.
export const paymentUpdateSchema = z.object({
  amount: z.number().positive().max(1e9).optional(),
  mode: z.string().trim().min(1).max(60).optional(),
  paidAt: z.string().trim().max(40).optional(),
  reference: z.string().trim().max(200).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
}).strict().refine((b) => Object.keys(b).length > 0, {
  message: 'No payment fields provided',
});

// POST /api/tasks/:taskId/transition — fire a workflow event (intent).
const WORKFLOW_EVENTS = [
  'COMPLETE_STEP', 'RECORD_PAYMENT', 'ADMIN_OVERRIDE_PAYMENT', 'BRANCH_DECISION',
  'CLIENT_APPROVE', 'CLIENT_REJECT', 'GOVT_APPROVE', 'GOVT_REJECT', 'RESUBMIT', 'REJECT_DOCUMENT',
  'REWORK', // #56: staff "Reject / Need Correction" — reverts to a prior step
];
export const taskTransitionSchema = z.object({
  event: z.object({
    type: z.enum(WORKFLOW_EVENTS),
    // Event-specific optional fields (validated loosely; controller/engine enforce semantics).
    newStatus: z.enum(['not_paid', 'part_paid', 'fully_paid']).optional(),
    branch: z.string().trim().max(40).optional(),
    // #122: comments may be rich text (HTML), so the cap is generous — the
    // controller sanitises and re-caps to 8000 chars of CLEAN markup.
    remark: z.string().trim().max(200000).optional(),
    amount: z.number().optional(),
    mode: z.string().trim().max(40).optional(),
    reason: z.string().trim().max(500).optional(),
    // #115: staff opt-in to share this step comment with the client (default off).
    commentClientVisible: z.boolean().optional(),
  }).passthrough(),
}).strict();

// POST /api/tasks/:taskId/reject — reject a matter pending approval (reason required).
export const taskRejectSchema = z.object({
  reason: z.string().trim().min(1).max(500),
}).strict();

// POST /api/tasks/:taskId/stop — stop/cancel an in-flight matter (reason required, #41).
export const taskStopSchema = z.object({
  reason: z.string().trim().min(1).max(500),
}).strict();

// ─── Document cycle (E-05) ─────────────────────────────────────────────────
// POST /api/tasks/:taskId/documents/signed-upload-url
export const signedUploadUrlSchema = z.object({
  stepNumber: z.coerce.number().int().min(0).optional(),
  fileName: z.string().trim().min(1).max(200),
  contentType: z.string().trim().min(1).max(120),
  docType: z.string().trim().max(100).optional(), // #79: e.g. PAN, TAN, Address proof
  // LT #384 (firm, 3 Dec): remarks are REQUIRED with every upload (they were optional).
  remarks: z.string().trim().min(1, 'Please add remarks for this document.').max(500),
}).strict();

// LT #384: add or change the remarks of a draft (one uploaded before remarks were required).
export const documentRemarksSchema = z.object({
  remarks: z.string().trim().min(1, 'Please add remarks for this document.').max(500),
}).strict();

// POST /api/tasks/:taskId/documents/:docId/confirm
export const confirmUploadSchema = z.object({
  uploaded: z.boolean().optional(),
}).strip();

// POST /api/tasks/:taskId/documents/:docId/review
export const reviewDocumentSchema = z.object({
  action: z.enum(['approve', 'reject']),
  remark: z.string().trim().max(1000).optional(),
}).strict().refine((b) => b.action === 'approve' || (b.remark && b.remark.trim().length > 0), {
  message: 'A rejection remark is required.',
  path: ['remark'],
});

// #125: PATCH document visibility — staff share/hide a doc from the client.
export const documentVisibilitySchema = z.object({
  clientVisible: z.boolean(),
}).strict();

// GET /api/tasks list filters (+ pagination merged in route).
export const taskListQuerySchema = z.object({
  status: z.enum([
    'pending', 'active', 'completed', 'cancelled', 'on_hold',
    'pending_admin_approval', 'rejected', 'archived',
  ]).optional(),
  assignedTo: z.string().trim().max(200).optional(),
  isUrgent: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).max(1500).optional(),
}).strip();

// PATCH /api/tasks/:taskId/steps/:stepId — admin/manager. Urgency and who owns
// the step. #192 (reopened 2026-11-18): `assignedToUids` sets SEVERAL owners at
// once (the matter screen's step-owner picker); `assignedTo` alone still means
// "exactly this one person". Each uid is checked against the user record in the
// controller (staff only).
export const stepPatchSchema = z.object({
  isUrgent: z.boolean().optional(),
  assignedTo: z.string().trim().max(200).nullable().optional(),
  assignedToUids: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
}).strict();

// #105: staff "Note to client" on a step — comment-only, no transition.
export const stepNoteSchema = z.object({
  // #194: sized for the RAW rich text of a 1,000-word note. It was 8,000, which
  // refused a note well inside the word limit with a bare "Validation failed".
  // The real limits (words, then sanitised size) are enforced by prepareRichText.
  note: z.string().trim().min(1).max(200000),
}).strict();

// POST /api/tasks/:taskId/internal-reminders — #198. Recipients are resolved
// server-side from the step's assignees; the caller names only the step.
export const internalReminderSchema = z.object({
  stepNumber: z.number().int().positive(),
  note: z.string().trim().max(1000).optional(),
}).strict();

// POST /api/tasks/:taskId/messages — the discussion thread (#123). Mentions
// (#200) are parsed from the body server-side, never sent as a list.
// #295: a message may be 5,000 words, so its raw cap is the message cap from
// shared/richText/limits.js (the word limit itself is applied by prepareRichText).
export const messageCreateSchema = z.object({
  body: z.string().max(MESSAGE_MAX_INPUT_CHARS),
  clientVisible: z.boolean().optional(),
}).strict();

// Editing a chat message changes its text only — never who can see it.
export const messageUpdateSchema = z.object({
  body: z.string().max(MESSAGE_MAX_INPUT_CHARS),
}).strict();

// PUT /api/tasks/:taskId/steps/:stepNumber/filed-on — #294: staff save the
// date a GSTR-1 / GSTR-3B return was filed. A real calendar date, or null to
// remove the saved date. The matter decides the allowed range
// (not before its period ended, not in the future) — checked in the handler.
// LT #369: the admin's remark on a matter (Master Sheet). Blank clears it.
export const adminRemarksSchema = z.object({
  adminRemarks: z.string().trim().max(2000, 'Keep the remarks under 2,000 characters.'),
}).strict();

// LT #368: mark a matter Audited (true) or Un-audited (false).
export const auditSchema = z.object({ audited: z.boolean() }).strict();

// LT #386: stop (false) or resume (true) the automatic creation of the client's GST return matters.
export const gstAutoCreationSchema = z.object({ on: z.boolean() }).strict();

export const filedOnCorrectionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date as YYYY-MM-DD.")
    .refine((v) => {
      const [y, m, d] = v.split("-").map(Number);
      const t = new Date(Date.UTC(y, m - 1, d));
      return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
    }, "Enter a valid date.")
    .nullable(),
}).strict();

// Story 48.9 (LT #398, 12 Dec): PUT /api/tasks/:taskId/steps/:stepNumber/values.
// Shape only; which keys a task takes and what a date must be are checked
// against the task's recordFields (shared/workflows/recordFields.js).
export const recordedValuesSchema = z.object({
  values: z.record(z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), z.string().max(100).nullable())
    .refine((v) => Object.keys(v).length >= 1 && Object.keys(v).length <= 6, 'Send one to six values.'),
}).strict();
