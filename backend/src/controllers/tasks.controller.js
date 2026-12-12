import { createActor } from 'xstate';
import { FieldPath } from 'firebase-admin/firestore';
import { db, getBucket } from '../config/firebase.js';
import { logger } from "../config/logger.js";
import { emitWebhook } from "../services/webhookEmit.service.js";
import { getCompiledForServiceKey, getCompiledById } from '../services/workflowDefinitions.service.js';
import { loadPhaseAssignments } from './workflowDefinitions.controller.js';
import { createNotification, resolveNotificationsForTask } from './notifications.controller.js';
import { finalizeMatterDocuments } from './documents.controller.js';
import { publicSiteUrl, sendTemplatedEmail } from '../services/emailService.js';
import { renderTemplate, completionMarketingBlock } from '../services/emailTemplates.service.js';
import { prepareRichText, richTextToPlain } from '../services/richText.service.js';
import { resolveCommentImages, shareCommentImages } from '../services/commentImages.service.js';
import { compileDefinition } from '../../../shared/workflows/compileDefinition.js';
import { validateDefinition, deriveOwnerType, CLIENT_ASSIGNEE, materialisableSteps, isTerminalStep, removedStepNumbers, isDeclaredStay } from '../../../shared/workflows/definitionSchema.js';
import { resolveDueDate, definitionNeedsAnchorDate } from '../../../shared/workflows/dueRules.js';
import { evaluateCondition, describeSkipReason } from '../../../shared/workflows/conditions.js';
import { deriveProfile } from '../services/clientProfile.service.js';
import { deriveRollup, sumLedger, openingBalanceRow, creationPaymentRow } from '../services/paymentLedger.service.js';
import { getOverrides, makeStatutoryResolver } from '../services/statutoryCalendar.service.js';
import { clientDisplayName } from '../services/clientName.service.js';
import { logValue } from '../utils/sanitize.js';
import { announceStepAssignment } from '../services/stepAssignmentNotice.service.js';
import { stepAssigneeList, requestedStepOwners, assertStaffOwners } from '../services/stepAssignees.service.js';
import { STAFF_ROLES } from '../config/roles.js';
import { isPaymentLedgerEvent } from '../../../shared/payments/ledgerEvents.js';

// #148: the roles that may see a matter's payment figures.
const PAYMENT_VIEW_ROLES = ['admin', 'manager'];
import { gstReturnServiceKeys } from '../services/gstMatterTags.service.js';
import { withAuthoredOrder } from '../services/gstReturnSheet.service.js';
import { backPeriods, claimGstRun, GST_RUNS } from '../services/gstSchedule.service.js';
import {
  familyForServiceKey, familyOfTask, isRecurringTask, recurringFamilies, setSubscription,
} from '../services/recurringFamilies.service.js';
import {
  annotateRecurringMatter, attachRecurringPeriods, firstEmailOf, recurringFilingDateMissing, recurringFrequencyOf,
} from '../services/recurringMatters.service.js';
import { periodObjectOf } from '../services/gstReturnSheet.service.js';
import { indiaDate } from '../../../shared/workflows/gstReturns.js';
import { noteReads } from '../middleware/readMeter.middleware.js';
import { missingRecordedValues } from '../../../shared/workflows/recordFields.js';

// ─── ETA / due-date helpers (E13-S02) ──────────────────────────────────────
// Add `days` (may be fractional) to an ISO instant, returning an ISO string.
function addDaysIso(iso, days) {
  if (days == null || !Number.isFinite(days)) return null;
  return new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();
}

// Default ETA (days) applied to any step whose definition doesn't set one, so
// every step — and therefore every matter — has a projected due date.
const DEFAULT_STEP_ETA_DAYS = 2;

// A step's ETA in days. Uses the definition's `typicalDurationDays` when present,
// otherwise falls back to the 2-day default.
function etaDaysOf(stepDef) {
  return typeof stepDef?.typicalDurationDays === 'number'
    ? stepDef.typicalDurationDays
    : DEFAULT_STEP_ETA_DAYS;
}

/**
 * The ONE place a step's due date is decided (ported from Ambyflow, E01-S35-1).
 *
 * A `dueRule` (date-anchored, possibly BACKWARD — "5 days before filing") wins
 * where it resolves; otherwise the duration ETA applies exactly as before.
 * Falling back rather than failing is deliberate: a matter created without an
 * anchor date still gets a sensible deadline instead of none, so no existing
 * workflow changes behaviour.
 *
 * Returns an ISO instant, because that is what `dueAt` has always held and the
 * SLA report and the reminder sweep both parse it.
 */
function resolveStepDueAt(stepDef, { nowIso, matterStart, anchorDate, resolveStatutory }) {
  const ruled = resolveDueDate(stepDef?.dueRule, {
    matterStart: matterStart ?? nowIso,
    stepStart: nowIso,
    anchorDate,
    resolveStatutory,
  });
  // End of the due DAY: a deadline of "the 11th" is not missed at 00:00 on the
  // 11th, which is what a bare date would mean once parsed as an instant.
  if (ruled) return `${ruled}T23:59:59.999Z`;
  return addDaysIso(nowIso, etaDaysOf(stepDef));
}

// Projected whole-matter completion: `from` + the sum of ETAs of the steps that
// still lie ahead (current step included). Every step has an ETA (its configured
// value or the 2-day default), so this always projects a date.
function projectMatterDueAt(stepDefs, fromStepNumber, fromIso) {
  // #140/#55: `stepDefs` arrives in the definition's AUTHORED (flow) order —
  // "remaining work" = the current step and everything AFTER it in that order.
  // Identity numbers aren't flow-ordered, so a numeric comparison over- or
  // under-counted the remaining ETAs. Falls back to the numeric filter only if
  // the current step isn't in the definition (legacy/defensive).
  let total = 0;
  let any = false;
  let reached = false;
  const present = stepDefs.some((s) => s.stepNumber === fromStepNumber);
  for (const s of stepDefs) {
    if (present) {
      if (s.stepNumber === fromStepNumber) reached = true;
      if (!reached) continue;
    } else if (s.stepNumber < fromStepNumber) continue;
    total += etaDaysOf(s);
    any = true;
  }
  return any ? addDaysIso(fromIso, total) : null;
}

// ─── Assignee name resolution (#48) ─────────────────────────────────────────
// Resolve a set of user UIDs → display names in one batched pass (deduped). The
// frontend showed "Unassigned" for team members because it derived the name from
// a staff list it only fetches for admins/managers; returning the name from the
// API removes that client-side dependency entirely.
/**
 * #149: clean a matter's CC list. Lowercases, trims, de-duplicates and drops the
 * primary (To) address, so a recipient can never appear as both To and CC.
 * Returns [] for an empty/absent list — the stored shape is always an array.
 */
function dedupeCcEmails(list, primaryEmail) {
  const primary = String(primaryEmail ?? '').trim().toLowerCase();
  const seen = new Set();
  const out = [];
  for (const raw of list ?? []) {
    const addr = String(raw ?? '').trim().toLowerCase();
    if (!addr || addr === primary || seen.has(addr)) continue;
    seen.add(addr);
    out.push(addr);
  }
  return out;
}

// #431: the matter page asks for the same few names on every poll. Each user's
// name fields are kept for 60 s per backend instance, so re-reading a matter or
// its history within that time costs no user reads. A rename shows within a minute.
const USER_NAME_TTL_MS = 60_000;
const userNameCache = new Map(); // uid -> { d: {displayName,name,fullName,email} | null, at }

export function clearUserNameCache() { userNameCache.clear(); }

/** The user's name fields (or null when the user does not exist), cached 60 s. Throws on a read error. */
async function userNameFields(uid) {
  const now = Date.now();
  const hit = userNameCache.get(uid);
  if (hit && now - hit.at < USER_NAME_TTL_MS) return hit.d;
  const u = await db.collection('users').doc(uid).get();
  const raw = u.exists ? u.data() : null;
  const d = raw ? { displayName: raw.displayName, name: raw.name, fullName: raw.fullName, email: raw.email } : null;
  if (userNameCache.size > 5000) userNameCache.clear(); // bound memory
  userNameCache.set(uid, { d, at: now });
  return d;
}

export async function resolveUserNames(uids) {
  const unique = [...new Set(uids.filter(Boolean))];
  const byUid = {};
  await Promise.all(unique.map(async (uid) => {
    try {
      const d = await userNameFields(uid);
      byUid[uid] = d ? (d.displayName || d.name || d.fullName || d.email || 'User') : null;
    } catch { byUid[uid] = null; }
  }));
  return byUid;
}

// #164: `clientName` is a SNAPSHOT written at creation, so a matter created
// before the field existed (or whose client was renamed/removed since) carries an
// empty name and the list rendered the literal "Unknown client". Backfill the
// missing ones live from `clientUid` in one batched pass; genuinely unresolvable
// clients keep an empty name so the UI can show its own placeholder.
async function backfillClientNames(rows) {
  const missing = rows.filter((t) => !t.clientName && t.clientUid);
  if (missing.length === 0) return rows;
  const byUid = await resolveUserNames(missing.map((t) => t.clientUid));
  for (const t of missing) {
    const name = byUid[t.clientUid];
    if (name) t.clientName = name;
  }
  return rows;
}

// #201: the client's phone and email on each matter row, for staff. Looked up
// live from the client profile rather than copied onto the matter: a profile is
// edited from several places, and a copy on the matter document would go stale
// and be readable by a professional granted that matter. Batched `in` lookups
// (≤30 ids each), so the cost follows the page, not the client book.
async function attachClientContacts(rows) {
  const uids = [...new Set(rows.map((t) => t.clientUid).filter(Boolean))];
  if (uids.length === 0) return rows;
  const chunks = [];
  for (let i = 0; i < uids.length; i += 30) chunks.push(uids.slice(i, i + 30));
  const byUid = new Map();
  const snaps = await Promise.all(chunks.map((chunk) =>
    db.collection('users').where(FieldPath.documentId(), 'in', chunk).get()
      .catch((err) => {
        logger.warn({ err }, 'attachClientContacts: chunk lookup failed');
        return { docs: [] };
      })));
  for (const snap of snaps) for (const d of snap.docs) byUid.set(d.id, d.data());
  for (const t of rows) {
    const u = byUid.get(t.clientUid);
    t.clientEmail = u ? (u.email || (Array.isArray(u.emailIds) ? u.emailIds[0] : null) || null) : null;
    t.clientPhone = u ? (u.phone || u.mobile || null) : null;
  }
  return rows;
}

// ─── Notifications (E07-S01) ────────────────────────────────────────────────
// Fire-and-forget in-app notification. NEVER let a notification failure break the
// workflow action that triggered it — we log and move on. Skips self-notification
// (don't ping someone for their own action) and empty recipients.
async function notify({ recipientUid, actorUid, type = 'info', title, message, taskId, stepNumber, emailAppendix }) {
  try {
    if (!recipientUid || recipientUid === actorUid) return;
    // #293: a system actor (`system:gst-returns`) is recorded as a matter's
    // creator but is nobody's inbox — "Matter approved" to it was a dead write.
    if (String(recipientUid).startsWith('system:')) return;
    await createNotification({ recipientUid, type, title, message, taskId, stepNumber, emailAppendix });
  } catch (err) {
    logger.warn({ err: err?.message }, 'notify: failed to create notification');
  }
}

// #293: the "step is now yours" notice — creation, approval and transitions all
// go through announceStepAssignment so the three can never drift apart again.
const assignmentNoticeDeps = { createNotification, renderTemplate, logger };

// All admin UIDs — recipients for "needs approval" notifications. Best-effort.
async function adminUids() {
  try {
    const snap = await db.collection('users').where('role', '==', 'admin').get();
    return snap.docs.map((d) => d.id);
  } catch (err) {
    logger.warn({ err: err?.message }, 'adminUids lookup failed');
    return [];
  }
}

// ─── Client-view projection (E12) ──────────────────────────────────────────
// Clients must never receive INTERNAL operational data: who on our team owns a
// matter/step, internal-only activity, or actor names of staff. We strip this
// server-side (defense in depth — not just hiding it in the UI) so the API
// cannot leak it regardless of the caller. Staff get the full payload unchanged.

// Internal step fields a client should never see (assignment/audit metadata).
// #137/#115: `remark` mirrors the completing transition's comment. The EVENT feed
// masks comments that aren't client-visible (fail closed), but the raw remark on
// the step record bypassed that — so it must never reach the client either. The
// client sees a comment only via the (filtered) event feed.
// #294: filingDate / filedOnCorrection carry who saved a filing date — staff detail; the client sees the date (filedOn).
// Story 48.9: recordedValues (PR numbers, filing dates staff record) are staff detail too.
const CLIENT_STEP_HIDDEN = ['assignedTo', 'assignedToUids', 'assignedRole', 'completedBy', 'isUrgent', 'remark', 'filedOnCorrection', 'filingDate', 'recordedValues'];

/**
 * #166 — the client identity a request acts as.
 *
 * A client organisation can have several logins (a partner, a team member). Each
 * gets its OWN Firebase Auth account so passwords and audit trails stay separate,
 * with `primaryClientUid` pointing at the account that owns the matters. Matter
 * ownership is always keyed on that primary uid, so every `clientUid` comparison
 * must go through here rather than using `req.user.uid` directly.
 *
 * A primary client has no `primaryClientUid` and simply resolves to itself.
 */
/**
 * #188 — a matter's "Additional client email addresses" (ccEmails) now grant
 * PORTAL ACCESS to that matter, not just an email copy.
 *
 * The field stores plain emails, not uids: whoever is listed may not have an
 * account yet. So access is matched on email at read time — if they already have
 * a login they see the matter immediately, and if they sign up later with that
 * address it appears automatically, with no invite flow to run or keep in sync.
 *
 * Access is per-MATTER: being cc'd on one matter grants nothing on the client's
 * others. Comparison is lowercased both sides (the schema lowercases on write,
 * but older rows and auth emails may not be).
 */
export function clientCanSeeMatter(user, task) {
  if (!task) return false;
  if (task.clientUid === clientScopeUid(user)) return true;
  const email = String(user?.email ?? '').trim().toLowerCase();
  if (!email) return false;
  return (task.ccEmails ?? []).some((e) => String(e).trim().toLowerCase() === email);
}

/**
 * #191 — resolve each matter's CURRENT STEP NAME for the list view.
 *
 * The list stores only `currentStepNumber`; the human name lives in the matter's
 * pinned workflow definition. Definitions are cached in memory and shared across
 * matters (a page is typically 1-2 distinct workflows), so this adds no
 * meaningful cost — and doing it server-side keeps the client from having to
 * fetch a definition per row.
 *
 * Staff see the internal step title. Never throws: a matter whose definition is
 * missing simply carries no name rather than failing the whole list.
 */
async function attachCurrentStepNames(rows) {
  const ids = [...new Set(rows.map((t) => t.workflowDefinitionId).filter(Boolean))];
  const titlesByDef = new Map();
  await Promise.all(ids.map(async (id) => {
    try {
      const compiled = await getCompiledById(id);
      const steps = compiled?.definition?.steps;
      if (Array.isArray(steps)) {
        titlesByDef.set(id, new Map(steps.map((x) => [x.stepNumber, x.title])));
      }
    } catch { /* leave this definition unresolved */ }
  }));
  for (const t of rows) {
    const byNum = titlesByDef.get(t.workflowDefinitionId);
    t.currentStepTitle = byNum?.get(t.currentStepNumber) ?? null;
  }
  return rows;
}

/**
 * #189 — the matters list showed progress as `min(currentStepNumber, totalSteps)`,
 * i.e. it treated the step's IDENTITY NUMBER as a position. Since step numbers are
 * identity only and not flow-ordered (see #117/#55), a matter sitting on step 32 of
 * a 20-step workflow clamped to 20 and reported "20/20 complete" with 9 steps done;
 * others under-reported for the same reason.
 *
 * Progress is now the COUNT of finished steps. The list endpoint can't afford a
 * steps-subcollection read per row, so the count is denormalised onto the task doc
 * and refreshed after any step-status change via this helper. Recomputing (rather
 * than incrementing at each of the ~8 write sites) means the number cannot drift
 * out of sync, and it self-heals for matters created before the field existed.
 *
 * Returns the count, or null if it could not be read (never throws — progress is
 * display data and must not fail a transition).
 */
//
// #215: given the service's steps as they are now, records of steps deleted from
// it — and never started on this matter — are DELETED rather than counted. They
// could never be reached, so they would hold the matter short of 100% and list
// "pending" work that does not exist. Records with history stay.
export async function refreshCompletedStepCount(taskRef, serviceSteps = null) {
  try {
    const snap = await taskRef.collection('steps').get();
    let docs = snap.docs;
    if (serviceSteps) {
      const removed = new Set(removedStepNumbers(docs.map((d) => d.data()), serviceSteps));
      if (removed.size) {
        const batch = db.batch();
        docs.filter((d) => removed.has(d.data().stepNumber)).forEach((d) => batch.delete(d.ref));
        await batch.commit();
        docs = docs.filter((d) => !removed.has(d.data().stepNumber));
      }
    }
    const completedStepCount = docs.filter((d) => {
      const st = d.data().status;
      return st === 'completed' || st === 'skipped';
    }).length;
    await taskRef.set({ completedStepCount, totalSteps: docs.length }, { merge: true });
    return completedStepCount;
  } catch (err) {
    logger.warn({ err: err?.message }, 'refreshCompletedStepCount failed (non-fatal)');
    return null;
  }
}

export function clientScopeUid(user) {
  return user?.primaryClientUid || user?.uid;
}

/**
 * #168 — may this professional see this matter?
 *
 * Access is the matter's OWN `professionalUid` (#85) — the professional assigned
 * to this matter, and nothing else. Being the client's referrer, or handling
 * another matter for the same client, grants nothing: a professional named on
 * Matter 2 cannot reach Matters 1, 3 or 4.
 */
/* ── #167: recurring matters (reminder + one-click duplicate) ──────────────
 *
 * There is no scheduler in this backend, so nothing is created automatically.
 * A recurring matter carries a NEXT DUE date; staff are reminded when it falls
 * due and duplicate the matter in one click, which rolls the schedule forward.
 * The cycle stops after a year (per the issue) or when an admin/manager clears
 * the recurrence.
 */
const RECURRENCE_MONTHS = { monthly: 1, quarterly: 3 };
const RECURRENCE_YEAR_MS = 365 * 86_400_000;

/** Add whole months, clamping to month end (31 Jan + 1 month → 28/29 Feb). */
export function addMonthsIso(iso, months) {
  const d = new Date(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.toISOString();
}

/** The recurrence fields to stamp when (re)arming a schedule from `fromIso`. */
export function recurrenceFields(recurrence, fromIso, endsAtIso) {
  if (!recurrence) return { recurrence: null, recurrenceNextDueAt: null, recurrenceEndsAt: null };
  const months = RECURRENCE_MONTHS[recurrence];
  return {
    recurrence,
    recurrenceNextDueAt: addMonthsIso(fromIso, months),
    // Stops on its own after a year so an abandoned matter cannot nag forever.
    recurrenceEndsAt: endsAtIso ?? new Date(new Date(fromIso).getTime() + RECURRENCE_YEAR_MS).toISOString(),
  };
}

export function professionalCanSee(task, uid) {
  if (!uid) return false;
  // #85: the named professional on the matter.
  if (task?.professionalUid === uid) return true;
  // #181: additional professionals granted access to THIS matter. Stored as
  // resolved uids (not emails) so a later email change cannot silently transfer
  // or revoke access.
  return Array.isArray(task?.additionalProfessionalUids)
    && task.additionalProfessionalUids.includes(uid);
}

/**
 * #181 — resolve additional-professional EMAILS to uids.
 *
 * Staff type email addresses (they know the person, not their uid), but access
 * is stored by uid: emails are mutable and re-assignable, so keying access on
 * them would let an address change hand someone else's access away.
 *
 * Every address must already belong to a `professional` account. An unknown
 * address is a 400 rather than a silent no-op — otherwise a typo looks like a
 * successful grant and nobody discovers it until the professional complains
 * they cannot see the matter.
 */
async function resolveAdditionalProfessionals(emails) {
  if (emails === undefined) return { skip: true };
  const unique = [...new Set((emails ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (!unique.length) return { uids: [], emails: [] };

  const found = new Map();
  // Firestore `in` takes 30 values per query; chunk to stay within it.
  for (let i = 0; i < unique.length; i += 30) {
    const snap = await db.collection('users').where('email', 'in', unique.slice(i, i + 30)).get();
    snap.docs.forEach((d) => found.set(d.data().email, { uid: d.id, role: d.data().role }));
  }

  const missing = unique.filter((e) => !found.has(e));
  if (missing.length) {
    return { error: `No account found for: ${missing.join(', ')}. Add them as a Professional user first.` };
  }
  const wrongRole = unique.filter((e) => found.get(e).role !== 'professional');
  if (wrongRole.length) {
    return { error: `Not a Professional account: ${wrongRole.join(', ')}.` };
  }
  return { uids: unique.map((e) => found.get(e).uid), emails: unique };
}


// Strip internal ownership/assignment from a task + its steps for a client, and
// (when a visibility set is supplied) DROP steps the workflow marks as not
// client-visible (`clientVisible === false` on the definition step). When no set
// is given, all steps are kept (back-compat / staff projection).
function projectTaskForClient(task, view = null) {
  const visibleStepNumbers = view?.visible ?? null;
  // #149: ccEmails is staff configuration (who gets copied on this matter's mail)
  // — not the client's to enumerate, so it is stripped alongside the other
  // internal fields.
  // #201: client contact details are a staff aid — stripped here too, so a
  // professional (an outside party) never receives them even if a row has them.
  // LT #369 / #368: the admin's remarks and the audit mark are internal review notes.
  const { assignedTo, createdBy, isUrgent, adminOverride, ccEmails, clientEmail, clientPhone,
    adminRemarks, adminRemarksAt, adminRemarksBy, auditStatus, auditedAt, auditedBy, auditedByName, ...safe } = task;
  if (Array.isArray(safe.steps)) {
    safe.steps = safe.steps
      .filter((s) => !visibleStepNumbers || visibleStepNumbers.has(s.stepNumber))
      // #90: admin-approval steps (assignedRole === 'admin') are internal controls —
      // never surface them to the client.
      .filter((s) => s.assignedRole !== 'admin')
      .map((s) => {
        const copy = { ...s };
        // #204: the assignee is stripped below, but the client must still know
        // a step is THEIRS to complete — a boolean, never the uid.
        const owners = Array.isArray(s.assignedToUids) && s.assignedToUids.length
          ? s.assignedToUids : (s.assignedTo ? [s.assignedTo] : []);
        if (task.clientUid && owners.includes(task.clientUid)) copy.assignedToClient = true;
        // #103: the client sees the client-facing step name when one is set,
        // falling back to the internal title. clientTitle itself is then dropped.
        if (copy.clientTitle) copy.title = copy.clientTitle;
        delete copy.clientTitle;
        for (const k of CLIENT_STEP_HIDDEN) delete copy[k];
        return copy;
      });
  }
  // #139: while the matter sits on a step hidden from the client ("Show to
  // Client" off), the client keeps seeing the LAST visible step before it (in
  // AUTHORED order) as the current, in-progress step — until the flow reaches the
  // next visible one. `currentStepFallback` tells the UI to render that step
  // without action buttons (it is not truly actionable).
  // #141: NEVER on a finished matter — presenting the last visible step as
  // "active" after completion showed the final step as In Progress forever. On a
  // terminal status every step keeps its real (completed) state.
  const terminal = ['completed', 'cancelled', 'archived', 'rejected'].includes(safe.status);
  if (
    !terminal
    && visibleStepNumbers && Array.isArray(view?.authored)
    && typeof safe.currentStepNumber === 'number'
    && !visibleStepNumbers.has(safe.currentStepNumber)
  ) {
    const idx = view.authored.indexOf(safe.currentStepNumber);
    if (idx !== -1) {
      // #144: if NOTHING client-visible remains ahead, the client's journey is
      // genuinely over — only internal wrap-up (e.g. the final master-sheet
      // update) is left. Reactivating the last visible step here would show it
      // as "In Progress" forever, which is exactly the #141 symptom arriving
      // through a different door. Leave every step in its real (completed)
      // state so the client's timeline simply ends.
      const moreVisibleAhead = view.authored
        .slice(idx + 1)
        .some((n) => visibleStepNumbers.has(n));
      if (moreVisibleAhead) {
        for (let i = idx - 1; i >= 0; i--) {
          const n = view.authored[i];
          if (visibleStepNumbers.has(n)) {
            safe.currentStepNumber = n;
            safe.currentStepFallback = true;
            if (Array.isArray(safe.steps)) {
              safe.steps = safe.steps.map((s) =>
                s.stepNumber === n ? { ...s, status: 'active' } : s);
            }
            break;
          }
        }
      }
    }
  }
  return safe;
}

// Build the set of client-visible step numbers for a task's pinned workflow.
// A step is visible unless its definition explicitly sets clientVisible === false
// (default-visible preserves behavior for workflows authored before the flag).
// Returns null if the definition can't be loaded (→ caller keeps all steps).
async function clientVisibleStepSet(task) {
  try {
    const compiled = await getCompiledById(task.workflowDefinitionId);
    const steps = compiled?.definition?.steps;
    if (!Array.isArray(steps)) return null;
    return {
      visible: new Set(steps.filter((s) => s.clientVisible !== false).map((s) => s.stepNumber)),
      // #139: authored (flow) order — used to fall back to the LAST visible step
      // while the matter sits on a hidden one.
      authored: steps.map((s) => s.stepNumber),
    };
  } catch {
    return null;
  }
}

// Which activity events a client may see, and how each reads in client-facing
// language. Internal-only events (assignment, approval gate, override) are NOT
// in this whitelist and are dropped entirely. Actor names are masked to the
// generic "Our team" so we never expose individual staff identities.
const CLIENT_EVENT_WHITELIST = new Set([
  'COMPLETE_STEP',
  'BRANCH_DECISION',
  'CLIENT_APPROVE',
  'CLIENT_REJECT',
  'GOVT_APPROVE',
  'GOVT_REJECT',
  'RECORD_PAYMENT',
  'STEP_NOTE', // #105: a client-visible note the team posted onto a step
]);

// Task IDs in which this user is assigned at least one STEP, across all matters.
// Firestore can't OR a task-doc field with a subcollection field in one query, so
// a team member's visible set = matters task-assigned to them ∪ matters where a
// step is assigned to them. This resolves the second half via a collection-group
// query on `steps` (needs the steps/assignedTo collection-group index).
async function taskIdsWithStepAssignedTo(uid) {
  const ids = new Set();
  try {
    // #192: a step can have several assignees. `assignedTo` is the primary and
    // `assignedToUids` holds everyone, so BOTH are queried — otherwise a
    // secondary assignee would see the step in My Tasks but not the matter in
    // their Matters list. Each needs its own collection-group field override
    // (see firestore.indexes.json); they are unioned into the same id set.
    // Settled, not all: one missing index must not wipe out the other query's hits.
    const results = await Promise.allSettled([
      db.collectionGroup('steps').where('assignedTo', '==', uid).get(),
      db.collectionGroup('steps').where('assignedToUids', 'array-contains', uid).get(),
    ]);
    for (const r of results) {
      if (r.status !== 'fulfilled') {
        logger.warn({ err: r.reason?.message }, 'taskIdsWithStepAssignedTo: one query failed (index missing?)');
        continue;
      }
      r.value.forEach((d) => {
        const parent = d.ref.parent.parent; // tasks/{taskId}/steps/{n} → tasks/{taskId}
        if (parent) ids.add(parent.id);
      });
    }
  } catch (err) {
    // Most likely the steps/assignedTo collection-group index isn't deployed yet
    // (FAILED_PRECONDITION). Degrade gracefully: team members still see matters
    // assigned to them at the task level; step-only delegations appear once the
    // index is live. Don't 500 the whole list.
    logger.warn({ err: err?.message }, 'taskIdsWithStepAssignedTo: collection-group query failed (index missing?)');
  }
  return ids;
}

/**
 * LT #385 — GST return matters from an earlier period up to the period being
 * filed now: one matter per period, oldest first, none skipped, none twice.
 *
 *  - The periods offered are the GST sheet's (24 months / 8 quarters back); a
 *    period the client already has a GST return matter for is left out.
 *  - The FIRST is created exactly as asked (its payment, its "Repeats"); it
 *    follows the usual approval rule. The rest are created already approved
 *    (#383: only a client's first GST matter needs approval) and unpaid.
 *  - Each period is recorded as opened, so the GST schedule never opens it again.
 * Returns 201 { id: the first matter, created: [{ id, period, status }], skipped }.
 */
async function createGstBackPeriods(req, res) {
  const { gstStartPeriod, ...body } = req.body;
  const keys = await gstReturnServiceKeys();
  // LT #398–#402: any recurring service; GST (#385) exactly as before.
  const families = await recurringFamilies({ gstLinked: keys });
  const family = await familyForServiceKey(body.serviceKey, families);
  if (!family) {
    return res.status(400).json({ message: 'A starting period can be chosen only for a GST return service or another service that repeats.' });
  }
  const clientSnap = await db.collection('users').doc(body.clientUid).get();
  if (!clientSnap.exists) return res.status(404).json({ message: 'Client not found' });
  const client = clientSnap.data();
  const freqOf = (t) => family.frequencyOf(t, client);
  const frequency = freqOf({ serviceKey: body.serviceKey, serviceName: body.serviceName, recurrence: body.recurrence ?? null });
  const periods = backPeriods(frequency, gstStartPeriod, indiaDate());
  if (!periods) {
    return res.status(400).json({
      message: frequency === 'quarterly' ? 'Choose a starting quarter from the list.' : 'Choose a starting month from the list.',
      code: 'GST_START_PERIOD',
    });
  }

  // Periods this client already has a matter for, for THIS organisation (a
  // client may file for several): hand-opened ones (period taken from when they
  // were opened) and, for the client's own organisation, the GST schedule's.
  const norm = (o) => String(o ?? '').trim().toLowerCase();
  const org = norm(body.organisation || client.organisation);
  const ownOrg = org === norm(client.organisation) || !norm(client.organisation);
  const taken = new Set();
  const mine = await db.collection('tasks').where('clientUid', '==', body.clientUid).get();
  for (const d of mine.docs) {
    const t = d.data();
    if (!family.isMatter(t) || ['rejected', 'cancelled'].includes(t.status)) continue;
    if (norm(t.organisation || client.organisation) !== org) continue;
    const p = periodObjectOf(t, freqOf(t));
    if (p?.key) taken.add(p.key);
  }
  // A run record counts only while its matter exists: a deleted matter's
  // period can be created again (its stale record is replaced on claim).
  const stale = new Set();
  if (ownOrg) {
    const runs = await db.getAll(...periods.map((p) => db.collection(GST_RUNS).doc(family.runId(body.clientUid, p))));
    const withTask = runs.map((r, i) => ({ r, p: periods[i] })).filter((x) => x.r.exists);
    const matters = withTask.length
      ? await db.getAll(...withTask.map((x) => db.collection('tasks').doc(String(x.r.data().taskId || '_none_'))))
      : [];
    withTask.forEach((x, i) => {
      const m = matters[i];
      if (m.exists && !['rejected', 'cancelled'].includes(m.data().status)) taken.add(x.p.key);
      else stale.add(x.p.key);
    });
  }
  const todo = periods.filter((p) => !taken.has(p.key));
  if (!todo.length) {
    return res.status(409).json({
      message: `${body.organisation || 'This client'} already has a ${family.kindLabel} matter for every period from ${periods[0].title} to ${periods[periods.length - 1].title}.`,
      code: 'GST_PERIODS_EXIST',
    });
  }

  const created = [];
  for (const [i, period] of todo.entries()) {
    const first = i === 0;
    let out = null;
    const fakeRes = {
      status(code) { this._code = code; return this; },
      json(payload) { out = { code: this._code ?? 200, payload }; return this; },
    };
    await createTask({
      user: req.user,
      body: first ? body : {
        clientUid: body.clientUid, serviceKey: body.serviceKey,
        ...(body.serviceName ? { serviceName: body.serviceName } : {}),
        ...(body.organisation ? { organisation: body.organisation } : {}),
        ...(body.ccEmails ? { ccEmails: body.ccEmails } : {}),
        ...(body.professionalUid ? { professionalUid: body.professionalUid } : {}),
        ...(body.additionalProfessionalEmails ? { additionalProfessionalEmails: body.additionalProfessionalEmails } : {}),
        paymentStatus: 'not_paid',
      },
      gstFilingPeriod: {
        frequency: period.frequency, key: period.key, month: period.month, title: period.title, label: period.label,
        ...family.periodFields(),
      },
      gstAutoApprove: !first,
    }, fakeRes);
    if (!out || out.code >= 400 || !out.payload?.id) {
      if (first) return res.status(out?.code ?? 500).json(out?.payload ?? { message: 'Failed to create the matter' });
      logger.error({ clientUid: body.clientUid, period: period.key, code: out?.code }, 'LT #385 a back-period GST matter could not be created');
      break;
    }
    // The GST schedule opens matters for the client's own organisation: only
    // those periods are recorded, so another organisation's back periods never
    // stop the client's own from opening.
    if (ownOrg) {
      await claimGstRun(body.clientUid, period, out.payload.id, db, {
        replace: stale.has(period.key), id: family.runId(body.clientUid, period), family: family.runFields().family ?? null,
      }).catch((err) =>
        logger.warn({ err: err?.message, period: period.key }, 'LT #385 could not record the period as opened'));
    }
    created.push({ id: out.payload.id, period: period.title, status: out.payload.status });
  }
  logger.info({ clientUid: body.clientUid, count: created.length, from: todo[0].key }, 'LT #385 GST return matters created from an earlier period');
  res.status(201).json({
    id: created[0].id, created,
    skipped: periods.filter((p) => taken.has(p.key)).map((p) => p.title),
    ...(created.length < todo.length ? { message: `${created.length} of ${todo.length} matters were created. Please try again for the rest.` } : {}),
  });
}

// ─── POST /api/tasks ───────────────────────────────────────────────────────
// Assign a service's workflow to a client → create a task. Admin/manager only.
// Body: { clientUid, serviceKey, serviceName? }
//
// The workflow comes from a DATA definition (workflowDefinitions), compiled at
// runtime. The task pins workflowDefinitionId + version (immutable per task), so
// later edits to the definition never alter in-flight tasks. We persist only
// per-step INSTANCE state; transition rules stay in the (versioned) definition.
export async function createTask(req, res) {
  try {
    const { role } = req.user;
    if (role !== 'admin' && role !== 'manager') {
      return res.status(403).json({ message: 'Forbidden: admin or manager required' });
    }
    // LT #385: GST return matters from an earlier period up to now, one per period.
    if (req.body?.gstStartPeriod) return await createGstBackPeriods(req, res);

    // Body validated by taskCreateSchema (incl. #51 payment fields).
    const { clientUid, serviceKey, serviceName, organisation, ccEmails,
            paymentStatus: chosenPaymentStatus = 'not_paid', totalCost, amountReceived, paymentMode, paymentDescription,
            professionalUid, additionalProfessionalEmails, recurrence, anchorDate } = req.body;
    // #51 payment capture: mirror the chosen amounts into the matter's payment
    // fields (which the Payment module reads). amountDue = totalCost − received.
    const received = typeof amountReceived === 'number' ? amountReceived : 0;
    const cost = typeof totalCost === 'number' ? totalCost : received;
    const amountDue = Math.max(0, cost - received);
    // LT #367: the status follows from the figures, by the ledger's own rule —
    // "Part Payment" chosen with the whole amount received is fully paid. Only
    // a matter created with no total cost keeps the status as chosen.
    const paymentStatus = typeof totalCost === 'number'
      ? deriveRollup(cost, received).paymentStatus
      : chosenPaymentStatus;
    // #219: the GST period a matter opened by the GST sweep is for. Set ONLY by
    // that sweep on the request object it builds — never read from the body, so
    // no caller can stamp one.
    const filingPeriod = req.gstFilingPeriod ?? null;
    // LT #398–#402: the recurring service (GST or another) this matter is of, if any.
    const families = await recurringFamilies();
    const family = familyOfTask({ serviceKey, filingPeriod }, families);
    const repeat = family && (recurrence === 'monthly' || recurrence === 'quarterly') ? recurrence : null;

    const compiled = await getCompiledForServiceKey(serviceKey);
    if (!compiled) {
      return res.status(400).json({ message: `No workflow configured for service '${serviceKey}'` });
    }
    const { definition } = compiled;

    // E35: a service whose deadlines hang off a real-world date (an AGM, a
    // notice) cannot compute them without it. Refuse with a message that says
    // WHAT is missing, rather than letting every such step fall back to a
    // duration and quietly miss its real deadline.
    if (definitionNeedsAnchorDate(definition) && !anchorDate) {
      return res.status(400).json({
        message: 'This service schedules its deadlines from a key date (for example the AGM or notice date). Please provide one.',
        code: 'ANCHOR_DATE_REQUIRED',
      });
    }

    // Config sync guard (E10-S02): never instantiate a structurally-broken
    // definition (dangling transitions/gates, bad phaseIds) — it would create a
    // matter that can't advance. Block with 409 so the admin fixes the workflow.
    const defErrors = validateDefinition(definition);
    if (defErrors.length) {
      return res.status(409).json({
        message: 'This service\'s workflow is misconfigured and cannot be used until fixed.',
        code: 'WORKFLOW_OUT_OF_SYNC',
        errors: defErrors,
      });
    }

    // Verify the client exists and resolve a display name.
    const clientDoc = await db.collection('users').doc(clientUid).get();
    if (!clientDoc.exists) return res.status(404).json({ message: 'Client not found' });
    const c = clientDoc.data();
    // #277: one rule for the name, shared with the rename sync in clientName.service.
    const clientName = clientDisplayName(c);

    // #85: optional handling professional — must be a STAFF user (never a client).
    // Snapshot the name for display/exports; store the UID as the stable ref.
    // #181: additional professionals for THIS matter (resolved email -> uid).
    const extraPros = await resolveAdditionalProfessionals(additionalProfessionalEmails);
    if (extraPros.error) return res.status(400).json({ message: extraPros.error });

    let professional = { professionalUid: null, professionalName: null };
    if (professionalUid) {
      const pDoc = await db.collection('users').doc(professionalUid).get();
      if (!pDoc.exists) return res.status(400).json({ message: 'Professional not found' });
      const p = pDoc.data();
      // #168: a professional may be a staff member OR a `professional` account
      // (the latter then gets view-only portal access to this matter). Never a client.
      if (p.role === 'client') return res.status(400).json({ message: 'A client cannot be the matter professional' });
      professional = { professionalUid, professionalName: p.name || p.fullName || p.email || null };
    }

    const firstStep = definition.initialStep;

    // Per-phase default assignees (E11-S02): pre-route each step to the person
    // configured for its phase, so work lands in the right "My Tasks" with no
    // manual assignment. Map is phaseId → uid; steps in unconfigured phases stay
    // in the shared pool. Validation (staff-only, phase exists) happened on write.
    // A step's own `defaultAssigneeUid` (configured in Workflow Settings) wins
    // over the phase-level default; steps with neither stay in the shared pool.
    const phaseAssignees = await loadPhaseAssignments(definition.id);
    // #46: resolve a step's default assignee. The CLIENT_ASSIGNEE sentinel (set on
    // the step or its phase) resolves to THIS matter's client. As a fallback, any
    // client-owned step (e.g. CLIENT_APPROVE) with no explicit assignee auto-routes
    // to the client too. Otherwise: step default → phase default → unassigned.
    const assigneeForStep = (s) => {
      const configured = s.defaultAssigneeUid || (s.phaseId && phaseAssignees[s.phaseId]) || null;
      if (configured === CLIENT_ASSIGNEE) return clientUid;
      if (configured) return configured;
      if (deriveOwnerType(s) === 'client') return clientUid; // auto-assign client steps
      return null;
    };
    // #192: a step can have SEVERAL default assignees. `assignedTo` stays the
    // primary (so My Tasks routing, the matters filter and the steps/assignedTo
    // collection-group index are untouched) and `assignedToUids` carries everyone.
    // The sentinel resolves per-entry, so a mixed client+staff list still works.
    const assigneesForStep = (s) => {
      // stepAssigneeList ignores a list that disagrees with the primary (written
      // by a screen that only knew the single field), so that edit wins.
      const list = stepAssigneeList(s);
      const resolved = [...new Set(list.map((u) => (u === CLIENT_ASSIGNEE ? clientUid : u)))];
      if (resolved.length > 1) return resolved;
      const single = assigneeForStep(s);
      return single ? [single] : [];
    };

    // Approval gate: matter creation does NOT require admin approval in general
    // (#47 — the old manager-created-needs-approval rule from E03-S04 is removed).
    // The ONE remaining case that still routes to the admin approval box is a matter
    // created with NO PAYMENT (#51): admin can override-approve or keep it on hold.
    // Any paid matter (manager- or admin-created) activates immediately. While
    // pending, the first step is held `pending` so no work starts / it stays out of
    // "My Tasks" until approved.
    const noPaymentNeedsApproval = paymentStatus === 'not_paid';
    // LT #383: a GST return matter for a client whose GST matters are already
    // approved is opened approved. Set only by the GST schedule and the
    // back-period creation, on the request object — never read from the body.
    const autoApproved = noPaymentNeedsApproval && req.gstAutoApprove === true;
    const needsApproval = noPaymentNeedsApproval && !autoApproved;
    const initialStatus = needsApproval ? 'pending_admin_approval' : 'pending';

    // #94: if the FIRST step is a payment gate and the matter is created already
    // (part- or fully-)paid, the gate's `always` transition should pass on creation
    // — otherwise the matter is stranded on step 1 "Waiting for payment to be
    // recorded" until someone manually re-records payment. Creation previously
    // hard-wrote `definition.initialStep`; instead RUN the compiled machine with
    // the initial payment status in context and take the SETTLED step (the `always`
    // gates fire on actor.start()). Only applies to active (not approval-pending)
    // matters; a no-payment matter stays pending_admin_approval on step 1 as before.
    let resolvedFirstStep = firstStep;
    if (!needsApproval) {
      try {
        const machine = compileDefinition(definition);
        const actor = createActor(machine, {
          input: {
            taskId: null,
            clientUid,
            workflowType: definition.id,
            paymentStatus,
            currentStepNumber: firstStep,
            completedSteps: [],
            activeParallelGroup: null,
            branchDecision: null,
            iterationCount: {},
            adminOverride: false,
          },
        });
        actor.start();
        const settled = actor.getSnapshot().context.currentStepNumber;
        actor.stop();
        if (typeof settled === 'number') resolvedFirstStep = settled;
      } catch (e) {
        logger.warn({ err: e?.message }, 'createTask: initial gate resolution skipped (using initialStep)');
      }
    }

    // Per-step INSTANCE state, built from the definition's EXPLICIT step identity
    // (no regex parsing). Stored in a SUBCOLLECTION (tasks/{id}/steps/{stepNumber})
    // so independent step updates never race on a whole-array overwrite.
    const stepDefs = materialisableSteps(definition.steps);

    const now = new Date().toISOString();
    // Due-date projection (E13-S02). Only start the clock when work actually
    // starts: an admin-created matter is active now; a manager-created one waits
    // for approval, so its due dates are stamped at approval time instead. Project
    // from the RESOLVED step (#94) — a payment gate that auto-passes on creation
    // leaves the matter on a later step.
    const firstStepDef = stepDefs.find((s) => s.stepNumber === resolvedFirstStep);
    // E35: the statutory table is read ONCE per matter creation, not per step —
    // it is cached anyway, but a step loop should not re-enter the service.
    const statutoryResolver = makeStatutoryResolver(await getOverrides(db));
    const firstStepDueAt = resolveStepDueAt(firstStepDef, {
      nowIso: now,
      matterStart: now,
      anchorDate: anchorDate ?? null,
      // #219: a GST matter's due dates come from its PERIOD (opened on 1 Oct for
      // September, so GSTR-1 is due 11 Oct), not from the day it was created.
      resolveStatutory: (key) => statutoryResolver(key, { anchorDate: anchorDate ?? null, month: filingPeriod?.month }),
    });
    const matterDueAt = needsApproval ? null : projectMatterDueAt(stepDefs, resolvedFirstStep, now);

    const task = {
      ...(filingPeriod ? { filingPeriod } : {}),
      ...(autoApproved ? { autoApprovedAt: now, autoApprovedReason: 'gst_schedule' } : {}),
      // Workflow identity: definition + pinned version (NOT the service key).
      workflowDefinitionId: definition.id,
      workflowVersion: definition.version ?? 1,
      // E35: the real-world date this matter's deadlines hang off (AGM, notice
      // date). Stored date-only — a deadline is a calendar fact, and carrying a
      // time through the arithmetic lands it a day early or late by timezone.
      anchorDate: anchorDate ? String(anchorDate).slice(0, 10) : null,
      workflowType: definition.id, // back-compat for reports/list display
      serviceKey,
      serviceName: serviceName || definition.name || serviceKey,
      clientUid,
      clientName,
      // #104: organisation is entered per-matter at creation (a client can have
      // several orgs). Stored ON the matter and used in all its email subjects.
      // Falls back to the client profile's organisation when not supplied.
      organisation: (organisation && organisation.trim()) || c.organisation || null,
      // #149: additional recipients for this matter. The client's own address is
      // always the To; these ride along as CC on every automated email. The
      // client's own address is filtered out so nobody is both To and CC.
      ccEmails: dedupeCcEmails(ccEmails, c.email),
      assignedTo: null,
      // #167: recurrence is armed from creation time; null when not recurring.
      // LT #383/#386: never on a GST return matter — its "Repeats" switches the
      // client's GST schedule on instead (gstRepeat, below), so the two
      // schedules can never both create the same month's matter.
      ...recurrenceFields(repeat ? null : (recurrence ?? null), now),
      professionalUid: professional.professionalUid, // #85
      professionalName: professional.professionalName, // #85 (snapshot for display/reports)
      // #181: uids drive access; emails are kept only to render the field back.
      additionalProfessionalUids: extraPros.uids ?? [],
      additionalProfessionalEmails: extraPros.emails ?? [],
      status: initialStatus,
      paymentStatus,
      amountPaid: received,
      amountDue,
      totalCost: cost,
      paymentMode: paymentMode ?? null,
      // #147: how the payment arrived, when split across modes. Free text, optional.
      paymentDescription: paymentDescription || null,
      // #51: matters created with no payment require admin approval before going live.
      createdWithoutPayment: noPaymentNeedsApproval,
      isUrgent: false,
      currentStepNumber: resolvedFirstStep, // #94: after any creation-time gate auto-pass
      totalSteps: stepDefs.length, // denormalized count for list/report display
      matterDueAt, // projected completion (E13-S02); null while pending approval/untracked
      createdAt: now,
      updatedAt: now,
      createdBy: req.user.uid ?? null,
    };
    // #219 (firm, 16 Nov): a GST return matter keeps the frequency it was created
    // with — "Repeats: Quarterly" (or a quarterly service, or the client's setting),
    // or for a copy the frequency of the matter it copies (`req.gstFrequency`, set
    // only by duplicateMatterCore, never from the body). Frozen here so the tag,
    // every email subject and the sheet row keep saying the same period even after
    // the client's setting or the matter's "Repeats" changes, or its series ends.
    if (!filingPeriod && family) {
      // `recurrence` is passed although a recurring matter no longer stores it:
      // the "Repeats" picked still says which frequency the matter is.
      task.gstFrequency = family.frequencyOf({ ...task, recurrence: recurrence ?? null, gstFrequency: req.gstFrequency ?? null }, c);
    }

    // Atomically create the task doc + its step subcollection.
    const ref = db.collection('tasks').doc();
    const batch = db.batch();
    batch.set(ref, task);
    // #202: a payment taken at creation is the first entry in the payment
    // history — the team must not record the same money a second time, and the
    // matter's paid figure must be the sum of its history from day one.
    const creationPayment = creationPaymentRow({
      amount: received, mode: paymentMode, description: paymentDescription,
      actorUid: req.user.uid, actorName: await actorDisplayName(db, req.user.uid), now,
    });
    if (creationPayment) batch.set(ref.collection('payments').doc(), creationPayment);
    if (autoApproved) {
      batch.set(ref.collection('events').doc(), {
        type: 'TASK_APPROVED', fromStep: resolvedFirstStep, toStep: resolvedFirstStep,
        comment: 'Approved automatically: this client\'s GST return matters are already approved.',
        byUid: null, byRole: 'system', at: now,
      });
    }
    // Step statuses at creation:
    //  - pending approval → every step stays `pending` (no work starts);
    //  - #94: any step the creation-time gate AUTO-PASSED (authored BEFORE the
    //    resolved step) is marked `completed` (e.g. the step-1 payment gate on a
    //    part/fully-paid matter), so the matter opens cleanly on the resolved step;
    //  - the resolved step is `active`; later steps `pending`.
    //
    // #195: "before the resolved step" means EARLIER IN AUTHORED ORDER, not a
    // lower step NUMBER. Step numbers are identity — a step added later keeps a
    // high id, and a re-ordered workflow can start at step 45 with steps 6, 8
    // and 23 still ahead of it. Comparing numbers marked all of those completed
    // the instant the matter was created (11 of them on the Trademark
    // workflow, Payment and TM-A Prepared among them). Same defect family as
    // #117 / #55 / #189.
    const authoredPos = new Map(stepDefs.map((s, i) => [s.stepNumber, i]));
    const firstPos = authoredPos.get(resolvedFirstStep) ?? 0;
    /** Is this step genuinely behind the resolved start, in FLOW order? */
    const isAutoPassed = (n) => {
      const pos = authoredPos.get(n);
      return pos != null && pos < firstPos;
    };
    const statusForStep = (n) => {
      if (needsApproval) return 'pending';
      if (isAutoPassed(n)) return 'completed';
      if (n === resolvedFirstStep) return 'active';
      return 'pending';
    };
    for (const s of stepDefs) {
      const isActive = s.stepNumber === resolvedFirstStep && !needsApproval;
      batch.set(ref.collection('steps').doc(String(s.stepNumber)), {
        stepNumber: s.stepNumber,
        title: s.title,
        // #103: separate client-facing step name (falls back to the internal title
        // when unset). Stamped at creation so the client's matter shows it.
        clientTitle: s.clientTitle ?? null,
        assignedRole: s.assignedRole ?? null,
        // #192: primary + full list. Keeping `assignedTo` as list[0] means every
        // existing query keeps working while any listed member can act.
        assignedTo: assigneesForStep(s)[0] ?? null,
        assignedToUids: assigneesForStep(s),
        status: statusForStep(s.stepNumber),
        ...(isAutoPassed(s.stepNumber) && !needsApproval ? { completedAt: now } : {}),
        // ETA clock (E13-S02): only the active resolved step gets a running due date.
        ...(isActive ? { startedAt: now, dueAt: firstStepDueAt } : {}),
      });
    }
    await batch.commit();
    await refreshCompletedStepCount(ref); // #189
    // LT #386: "Repeats" on a GST return matter switches the client's GST
    // schedule on (or to this frequency). Best-effort: the matter exists either way.
    if (repeat) {
      await setSubscription(clientUid, family, repeat, db).catch((e) =>
        logger.warn({ err: e?.message, clientUid }, 'createTask: could not switch the client GST schedule on'));
    }

    // Notifications (E07-S01). A manager-created matter pings admins to approve;
    // an active matter pings the first step's pre-assigned owner that work is theirs.
    // #109: internal notification copy comes from EDITABLE templates.
    if (needsApproval) {
      const admins = await adminUids();
      const t = await renderTemplate('approval_needed', {
        clientName, organisation: task.organisation ?? '', serviceName: task.serviceName,
      });
      await Promise.all(admins.map((a) => notify({
        recipientUid: a, actorUid: req.user.uid, type: 'warning',
        title: t?.subject || 'Matter awaiting your approval',
        message: t?.body || `${clientName} · ${task.serviceName} was created and needs admin approval.`,
        taskId: ref.id,
      })));
    } else {
      const firstAssignee = assigneeForStep(firstStepDef ?? {});
      // #106/#103: when the FIRST step is client-owned the recipient is the
      // client — use the step's custom client prompt (and client-facing name),
      // not internal staff wording.
      const firstIsClientOwned = firstAssignee === clientUid;
      if (firstIsClientOwned) {
        const title = (firstStepDef?.clientPromptTitle ?? '').trim() || 'Action needed on your service';
        const message = (firstStepDef?.clientPromptMessage ?? '').trim()
          || `${task.serviceName}: ${firstStepDef?.clientTitle || firstStepDef?.title || `Step ${resolvedFirstStep}`}`;
        await notify({ recipientUid: firstAssignee, actorUid: req.user.uid, type: 'info', title, message, taskId: ref.id });
      } else {
        // #109: internal "step assigned" copy from the editable template.
        // #293: EVERYONE on the first step (#192), not only its primary assignee.
        await announceStepAssignment(db, {
          taskId: ref.id, task, stepNumber: resolvedFirstStep,
          stepTitle: firstStepDef?.title ?? `Step ${resolvedFirstStep}`,
          step: { assignedTo: assigneesForStep(firstStepDef ?? {})[0] ?? null, assignedToUids: assigneesForStep(firstStepDef ?? {}) },
          actorUid: req.user.uid,
        }, assignmentNoticeDeps);
      }
    }

    // #108: send the CLIENT a "matter created" confirmation email (editable
    // template). Fire-and-forget; never blocks creation. Uses the matter's
    // organisation + service in the subject.
    // #219: a GST matter sends its own GST email instead (one email, not two).
    try {
      const clientEmail = c.email || (Array.isArray(c.emailIds) ? c.emailIds[0] : null);
      if (clientEmail && !req.suppressCreatedEmail) {
        // #219 (firm, 11 Nov): a GST return matter opened by hand (or copied) sends
        // the GST data-request email as its FIRST email — "<Company> - GST Return -
        // <period>", subject kept exactly, still threaded — instead of "matter
        // created". One email either way; the sweep's matters never reach here.
        const gst = family ? firstEmailOf({ id: ref.id, ...task }, c, family) : null;
        const gstRendered = gst ? await renderTemplate(gst.templateKey, await family.emailVars(gst.client, gst.period)) : null;
        const rendered = gstRendered ?? await renderTemplate('matter_created', {
          clientName, organisation: task.organisation ?? '', serviceName: task.serviceName,
          portalUrl: `${publicSiteUrl()}/portal/`,
        });
        if (rendered) {
          await sendTemplatedEmail({
            to: clientEmail,
            cc: task.ccEmails, // #149: additional recipients for this matter
            subject: rendered.subject, body: rendered.body,
            taskId: ref.id, serviceName: task.serviceName, organisation: task.organisation ?? undefined,
            keepSubject: !!gstRendered,
          });
        }
      }
    } catch (e) {
      logger.warn({ err: e?.message }, '[EMAIL] matter-created email failed');
    }

    const steps = stepDefs.map((s) => ({
      stepNumber: s.stepNumber,
      title: s.title,
      status: statusForStep(s.stepNumber),
    }));
    // E21-S04: post-commit, fire-and-forget (see webhookEmit.service.js).
    emitWebhook(db, 'matter.created', { matterId: ref.id, clientId: task.clientUid ?? null });
    res.status(201).json({ id: ref.id, ...task, steps });
  } catch (err) {
    logger.error({ err }, 'createTask error:');
    res.status(500).json({ message: 'Failed to create task' });
  }
}

// ─── POST /api/tasks/:taskId/approve ───────────────────────────────────────
// Admin approves a matter that is `pending_admin_approval` (E03-S04). The matter
// goes `active` and its first step is activated, so normal execution begins and
// it appears in worklists. Records the approval in the events thread.
export async function approveTask(req, res) {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: admin required' });
    }
    const taskRef = db.collection('tasks').doc(req.params.taskId);
    const snap = await taskRef.get();
    if (!snap.exists) return res.status(404).json({ message: 'Matter not found' });
    const task = snap.data();
    if (task.status !== 'pending_admin_approval') {
      return res.status(409).json({ message: 'Matter is not pending approval' });
    }

    const now = new Date().toISOString();

    // Start the ETA clock now (E13-S02): approval is when a manager-created matter
    // actually begins, so the first step's due date and the matter projection are
    // stamped here (they were deferred at creation). Best-effort: if the pinned
    // definition can't be loaded, fall back to no due dates rather than failing.
    let matterDueAt = null;
    let firstDueAt = null;
    // #293: the first step's definition, kept for the assignment notice below.
    let firstDef = null;
    try {
      const compiled = await getCompiledById(task.workflowDefinitionId);
      if (compiled) {
        const stepDefs = materialisableSteps(compiled.definition.steps);
        firstDef = stepDefs.find((s) => s.stepNumber === task.currentStepNumber) ?? null;
        // #219: the same resolution creation uses, so a first step due on a
        // statutory date (a GSTR filing) gets that date — for the matter's own
        // GST period — instead of only its typical duration.
        const approvalStatutory = makeStatutoryResolver(await getOverrides(db));
        firstDueAt = resolveStepDueAt(firstDef, {
          nowIso: now,
          matterStart: now,
          anchorDate: task.anchorDate ?? null,
          resolveStatutory: (key) => approvalStatutory(key, { anchorDate: task.anchorDate ?? null, month: task.filingPeriod?.month }),
        });
        matterDueAt = projectMatterDueAt(stepDefs, task.currentStepNumber, now);
      }
    } catch (e) {
      logger.warn({ err: e?.message }, 'approveTask: ETA stamping skipped (definition unavailable)');
    }

    const batch = db.batch();
    batch.set(taskRef, { status: 'active', updatedAt: now, matterDueAt }, { merge: true });
    // Activate the current (first) step so work can begin, and start its clock.
    batch.set(
      taskRef.collection('steps').doc(String(task.currentStepNumber)),
      { status: 'active', startedAt: now, ...(firstDueAt ? { dueAt: firstDueAt } : {}) },
      { merge: true },
    );
    batch.set(taskRef.collection('events').doc(), {
      type: 'TASK_APPROVED',
      fromStep: task.currentStepNumber,
      toStep: task.currentStepNumber,
      comment: null,
      byUid: req.user.uid ?? null,
      byRole: req.user.role ?? null,
      at: now,
    });
    await batch.commit();

    // Notify the creator their matter was approved and is now live (E07-S01).
    await notify({
      recipientUid: task.createdBy, actorUid: req.user.uid, type: 'success',
      title: 'Matter approved',
      message: `${task.clientName ?? ''} · ${task.serviceName ?? ''} was approved and is now active.`,
      taskId: req.params.taskId,
    });

    // #293 ROOT CAUSE: approval is when a no-payment matter's first step goes
    // live, but only the creator was told. The people the step is assigned to
    // (the GST team member, for every sweep-opened GST matter) never got the
    // "New step assigned to you" email. Tell them now — the same notice a paid
    // matter's first step gets at creation. A client step is skipped: the
    // client was already written to when the matter was opened.
    await announceStepAssignment(db, {
      taskId: req.params.taskId, task, stepNumber: task.currentStepNumber,
      stepTitle: firstDef?.title,
      clientOwned: firstDef ? deriveOwnerType(firstDef) === 'client' : false,
      actorUid: req.user.uid,
    }, assignmentNoticeDeps);

    res.json({ success: true, status: 'active' });
  } catch (err) {
    logger.error({ err }, 'approveTask error:');
    res.status(500).json({ message: 'Failed to approve matter' });
  }
}

// ─── POST /api/tasks/:taskId/reject ────────────────────────────────────────
// Admin rejects a matter pending approval (E03-S04). Requires a reason, which is
// recorded on the events thread so the creator can see why. The matter moves to
// `rejected` (terminal for now); re-creation is the path forward.
export async function rejectTask(req, res) {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: admin required' });
    }
    const { reason } = req.body; // validated non-empty by taskRejectSchema
    const taskRef = db.collection('tasks').doc(req.params.taskId);
    const snap = await taskRef.get();
    if (!snap.exists) return res.status(404).json({ message: 'Matter not found' });
    const task = snap.data();
    if (task.status !== 'pending_admin_approval') {
      return res.status(409).json({ message: 'Matter is not pending approval' });
    }

    const now = new Date().toISOString();
    const comment = reason.toString().trim().slice(0, 500);
    const batch = db.batch();
    batch.set(taskRef, { status: 'rejected', rejectionReason: comment, updatedAt: now }, { merge: true });
    batch.set(taskRef.collection('events').doc(), {
      type: 'TASK_REJECTED',
      fromStep: task.currentStepNumber,
      toStep: task.currentStepNumber,
      comment,
      byUid: req.user.uid ?? null,
      byRole: req.user.role ?? null,
      at: now,
    });
    await batch.commit();

    // Notify the creator their matter was rejected, with the reason (E07-S01).
    await notify({
      recipientUid: task.createdBy, actorUid: req.user.uid, type: 'error',
      title: 'Matter rejected',
      message: `${task.clientName ?? ''} · ${task.serviceName ?? ''} was rejected: ${comment}`,
      taskId: req.params.taskId,
    });

    res.json({ success: true, status: 'rejected' });
  } catch (err) {
    logger.error({ err }, 'rejectTask error:');
    res.status(500).json({ message: 'Failed to reject matter' });
  }
}

// ─── POST /api/tasks/:taskId/stop ──────────────────────────────────────────
// Stop/cancel an in-flight matter when a client discontinues the service midway
// (GitHub #41). Admin-only (GitHub #70). Requires a reason, recorded on the
// activity thread. The matter moves to `cancelled` (terminal) and its active
// step is marked cancelled so it leaves worklists. Already-finished matters
// (completed/cancelled/rejected) can't be stopped.
export async function stopTask(req, res) {
  try {
    const { role, uid } = req.user;
    if (role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: admin only' });
    }
    const { reason } = req.body; // validated non-empty by taskStopSchema
    const taskRef = db.collection('tasks').doc(req.params.taskId);
    const snap = await taskRef.get();
    if (!snap.exists) return res.status(404).json({ message: 'Matter not found' });
    const task = snap.data();
    if (['completed', 'cancelled', 'rejected'].includes(task.status)) {
      return res.status(409).json({ message: `Matter is already ${task.status} and cannot be stopped.` });
    }

    const now = new Date().toISOString();
    const comment = reason.toString().trim().slice(0, 500);
    const batch = db.batch();
    batch.set(taskRef, { status: 'cancelled', cancelledReason: comment, updatedAt: now }, { merge: true });
    // Take the active step out of worklists.
    const activeSnap = await taskRef.collection('steps').where('status', '==', 'active').limit(1).get();
    if (!activeSnap.empty) {
      batch.set(activeSnap.docs[0].ref, { status: 'cancelled' }, { merge: true });
    }
    batch.set(taskRef.collection('events').doc(), {
      type: 'TASK_STOPPED',
      fromStep: task.currentStepNumber,
      toStep: task.currentStepNumber,
      comment,
      byUid: uid ?? null,
      byRole: role ?? null,
      at: now,
    });
    await batch.commit();

    // A stopped matter shouldn't leave stale "action needed" alerts — resolve them.
    await resolveNotificationsForTask(req.params.taskId);

    // Notify the matter owner + client that the service was stopped (E07-S01).
    const ctx = `${task.clientName ?? ''} · ${task.serviceName ?? task.workflowType ?? ''}`;
    await notify({ recipientUid: task.assignedTo, actorUid: uid, type: 'warning', title: 'Matter stopped', message: `${ctx}: ${comment}`, taskId: req.params.taskId });

    res.json({ success: true, status: 'cancelled' });
  } catch (err) {
    logger.error({ err }, 'stopTask error:');
    res.status(500).json({ message: 'Failed to stop matter' });
  }
}

// ─── POST /api/tasks/:taskId/restart ───────────────────────────────────────
// Restart a previously stopped (`cancelled`) matter (GitHub #71). Admin-only.
// The matter resumes from where it left off: `currentStepNumber` was preserved
// on stop, so we re-activate that step and the matter goes back to `active`.
// The full history is retained — stop/restart are appended as events, nothing is
// overwritten. Only stopped matters can be restarted; archived matters are out of
// scope (#71). The ETA clock restarts now, mirroring approve (E13-S02).
export async function restartTask(req, res) {
  try {
    const { role, uid } = req.user;
    if (role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: admin only' });
    }
    const taskRef = db.collection('tasks').doc(req.params.taskId);
    const snap = await taskRef.get();
    if (!snap.exists) return res.status(404).json({ message: 'Matter not found' });
    const task = snap.data();
    if (task.status !== 'cancelled') {
      return res.status(409).json({ message: `Only a stopped matter can be restarted (this one is ${task.status}).` });
    }

    const now = new Date().toISOString();

    // Restart the ETA clock from the resumed step, best-effort (as in approveTask):
    // if the pinned definition can't be loaded, resume without due dates rather
    // than failing the restart.
    let matterDueAt = null;
    let stepDueAt = null;
    try {
      const compiled = await getCompiledById(task.workflowDefinitionId);
      if (compiled) {
        const stepDefs = materialisableSteps(compiled.definition.steps);
        const currentDef = stepDefs.find((s) => s.stepNumber === task.currentStepNumber);
        stepDueAt = addDaysIso(now, etaDaysOf(currentDef));
        matterDueAt = projectMatterDueAt(stepDefs, task.currentStepNumber, now);
      }
    } catch (e) {
      logger.warn({ err: e?.message }, 'restartTask: ETA stamping skipped (definition unavailable)');
    }

    const batch = db.batch();
    // Clear the stopped marker and go back to active.
    batch.set(taskRef, { status: 'active', cancelledReason: null, updatedAt: now, matterDueAt }, { merge: true });
    // Re-activate the step that was active when stopped — its assignment and other
    // fields were preserved (stop only flipped `status` to cancelled).
    batch.set(
      taskRef.collection('steps').doc(String(task.currentStepNumber)),
      { status: 'active', startedAt: now, ...(stepDueAt ? { dueAt: stepDueAt } : {}) },
      { merge: true },
    );
    batch.set(taskRef.collection('events').doc(), {
      type: 'TASK_RESTARTED',
      fromStep: task.currentStepNumber,
      toStep: task.currentStepNumber,
      comment: null,
      byUid: uid ?? null,
      byRole: role ?? null,
      at: now,
    });
    await batch.commit();

    // Notify the matter owner that work has resumed (E07-S01).
    const ctx = `${task.clientName ?? ''} · ${task.serviceName ?? task.workflowType ?? ''}`;
    await notify({ recipientUid: task.assignedTo, actorUid: uid, type: 'info', title: 'Matter restarted', message: `${ctx} was restarted and is active again.`, taskId: req.params.taskId });

    res.json({ success: true, status: 'active' });
  } catch (err) {
    logger.error({ err }, 'restartTask error:');
    res.status(500).json({ message: 'Failed to restart matter' });
  }
}

// ─── POST /api/tasks/:taskId/steps/:stepNumber/reopen ──────────────────────
// #116 — REOPEN a completed step (ADMIN ONLY, per the stakeholder's decision:
// "Option A — Rewind Workflow, with Admin approval").
//
// Semantics chosen (rewind, not edit-in-place): the workflow moves BACK to the
// chosen step. That step becomes `active` again; every step AFTER it that had
// already been done reverts to `pending` so the work is re-done in order. This
// keeps the engine consistent (exactly one active step) and leaves a clear audit
// trail, rather than allowing two "active" steps at once (which is where state
// corruption lives). A completed matter is reactivated in the process.
export async function reopenStep(req, res) {
  try {
    const { role, uid } = req.user;
    if (role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: only an admin can reopen a completed step.' });
    }
    const { taskId } = req.params;
    const target = Number(req.params.stepNumber);
    if (!Number.isInteger(target)) return res.status(400).json({ message: 'Invalid step number.' });

    const taskRef = db.collection('tasks').doc(taskId);
    const snap = await taskRef.get();
    if (!snap.exists) return res.status(404).json({ message: 'Matter not found' });
    const task = snap.data();

    // Only a live or completed matter can be rewound. A stopped/rejected/archived
    // matter must go through its own restart path first.
    if (!['active', 'pending', 'completed'].includes(task.status)) {
      return res.status(409).json({
        message: `This matter is ${task.status} and cannot have a step reopened.`,
        code: 'MATTER_NOT_REOPENABLE',
      });
    }
    // Can't reopen the current or a future step — there's nothing to rewind to.
    // "Before" is the definition's AUTHORED order, like #143 below: identity
    // numbers are not flow-ordered (a step inserted later gets max+1 yet sits
    // early in the flow), so comparing numbers refused to reopen completed
    // steps such as 45/46 that come before step 6. Numbers are only the
    // fallback for a step the definition no longer lists.
    const authoredOrder = (await getCompiledById(task.workflowDefinitionId).catch(() => null))
      ?.definition?.steps?.map((s) => s.stepNumber) ?? [];
    const tPos = authoredOrder.indexOf(target);
    const cPos = authoredOrder.indexOf(task.currentStepNumber);
    const notBeforeCurrent = tPos !== -1 && cPos !== -1 ? tPos >= cPos : target >= task.currentStepNumber;
    if (task.status !== 'completed' && notBeforeCurrent) {
      return res.status(409).json({
        message: 'Only a step BEFORE the current one can be reopened.',
        code: 'STEP_NOT_BEFORE_CURRENT',
      });
    }

    const targetRef = taskRef.collection('steps').doc(String(target));
    const targetSnap = await targetRef.get();
    if (!targetSnap.exists) return res.status(404).json({ message: 'Step not found on this matter.' });
    if (!['completed', 'skipped'].includes(targetSnap.data().status)) {
      return res.status(409).json({ message: 'Only a completed step can be reopened.', code: 'STEP_NOT_COMPLETED' });
    }

    const now = new Date().toISOString();
    const comment = (req.body?.reason || '').toString().trim().slice(0, 500) || null;
    const batch = db.batch();

    // Target step → active again.
    batch.set(targetRef, { status: 'active', startedAt: now, completedAt: null, reopenedAt: now }, { merge: true });

    // Every step AFTER the target that was already done reverts to pending, so the
    // remaining workflow is worked through again in order.
    // #143: "after" is measured in the definition's AUTHORED order — identity
    // numbers are not flow-ordered, so `stepNumber > target` also reset steps that
    // come BEFORE the target in the flow but happen to carry higher numbers
    // (e.g. 45/46/47 sit between steps 5 and 6). Those must stay completed.
    const laterNums = await (async () => {
      try {
        const compiled = await getCompiledById(task.workflowDefinitionId);
        const authored = compiled?.definition?.steps?.map((s) => s.stepNumber);
        if (Array.isArray(authored)) {
          const i = authored.indexOf(target);
          if (i !== -1) return new Set(authored.slice(i + 1));
        }
      } catch { /* fall through to the numeric fallback */ }
      return null;
    })();
    const laterDone = await taskRef.collection('steps').get();
    laterDone.forEach((d) => {
      const { stepNumber, status: st } = d.data();
      const isLater = laterNums ? laterNums.has(stepNumber) : stepNumber > target;
      if (!isLater) return;
      if (st === 'completed' || st === 'skipped' || st === 'active') {
        batch.set(d.ref, { status: 'pending', completedAt: null, startedAt: null }, { merge: true });
      }
    });

    // Re-project the matter's due date from the reopened step; reactivate a
    // completed matter.
    let matterDueAt = null;
    try {
      const compiled = await getCompiledById(task.workflowDefinitionId);
      if (compiled) {
        const etaStepDefs = materialisableSteps(compiled.definition.steps);
        matterDueAt = projectMatterDueAt(etaStepDefs, target, now);
      }
    } catch (e) {
      logger.warn({ err: e?.message }, 'reopenStep: ETA re-projection skipped');
    }

    batch.set(taskRef, {
      status: 'active',
      currentStepNumber: target,
      matterDueAt,
      updatedAt: now,
    }, { merge: true });

    // Audit trail.
    batch.set(taskRef.collection('events').doc(), {
      type: 'STEP_REOPENED',
      fromStep: task.currentStepNumber,
      toStep: target,
      comment: comment ? `Step reopened: ${comment}` : 'Step reopened by admin.',
      commentClientVisible: false, // internal action
      byUid: uid ?? null,
      byRole: role ?? null,
      at: now,
    });

    await batch.commit();
    await refreshCompletedStepCount(taskRef); // #189

    res.json({ success: true, status: 'active', currentStepNumber: target });
  } catch (err) {
    logger.error({ err }, 'reopenStep error:');
    res.status(500).json({ message: 'Failed to reopen the step' });
  }
}

// ─── POST /api/tasks/:taskId/steps/:stepNumber/note ────────────────────────
// #105 — staff post a CLIENT-VISIBLE note onto a step WITHOUT advancing it.
// A comment normally rides along with a step action, but a client-approval step
// the matter LANDS on has no incoming comment — so the team had no way to put
// the review info ("proposed names & objects…") in front of the client. This
// records a comment-only STEP_NOTE event (always client-visible: sharing is the
// point) that the step's info box surfaces, and pings the client.
export async function postStepNote(req, res) {
  try {
    const { taskId } = req.params;
    const stepNumber = Number(req.params.stepNumber);
    const snap = await db.collection('tasks').doc(taskId).get();
    if (!snap.exists) return res.status(404).json({ message: 'Matter not found' });
    const task = snap.data();

    // #194: check the cap on the UNTRUNCATED text — the 8000-char cap below would
    // otherwise cut an over-long note under the word limit and save it silently.
    // #194 (reopened): stored whole or refused with a reason — never cut. The old
    // 8,000-char truncation kept about 800 of a 1,000-word note.
    const preparedNote = prepareRichText((req.body?.note ?? '').toString(), { what: 'note' });
    if (!preparedNote.ok) {
      return res.status(preparedNote.status).json({ message: preparedNote.message, code: preparedNote.code });
    }
    // #122 follow-up: keep only image references to THIS matter's images.
    const { html: clean, ids: noteImageIds } = await resolveCommentImages(
      db, taskId, preparedNote.html, { role: req.user.role, uid: req.user.uid },
    );
    if (!richTextToPlain(clean)) {
      return res.status(400).json({ message: 'The note is empty.' });
    }

    const now = new Date().toISOString();
    await db.collection('tasks').doc(taskId).collection('events').add({
      type: 'STEP_NOTE',
      fromStep: stepNumber,
      toStep: stepNumber,
      comment: clean,
      commentClientVisible: true, // sharing with the client IS the intent
      byUid: req.user.uid ?? null,
      byRole: req.user.role ?? null,
      at: now,
    });
    // The note is client-visible, so are the images in it.
    await shareCommentImages(db, taskId, noteImageIds);

    // Ping the client — the note is information they should review.
    try {
      if (task.clientUid) {
        await createNotification({
          recipientUid: task.clientUid,
          type: 'info',
          title: 'New information on your service',
          message: `${task.serviceName ?? task.workflowType ?? 'Your service'}: our team shared details for your review.`,
          taskId,
          stepNumber,
        });
      }
    } catch (e) {
      logger.warn({ err: e?.message }, 'postStepNote: client notification failed');
    }

    res.status(201).json({ success: true, at: now });
  } catch (err) {
    logger.error({ err }, 'postStepNote error:');
    res.status(500).json({ message: 'Failed to save the note' });
  }
}

// ─── GET /api/tasks ────────────────────────────────────────────────────────
// Paginated + role-scoped. Filters (status/assignedTo/isUrgent) combined with
// orderBy(updatedAt) require composite indexes — see firestore.indexes.json.
// Returns { data, nextCursor }.

/**
 * E20-S01 — annotate rows with `awaitingClient`, resolving each matter's pinned
 * definition once per definition (not once per row).
 *
 * A missing or unreadable definition means "unknown", never a wrong "needs you":
 * telling a client to act when they need not is worse than telling them nothing.
 */
async function annotateAwaitingClient(rows) {
  const defIds = [...new Set(rows.map((t) => t.workflowDefinitionId).filter(Boolean))];
  const defs = new Map();
  await Promise.all(defIds.map(async (id) => {
    try {
      const compiled = await getCompiledById(id);
      if (compiled?.definition) defs.set(id, compiled.definition);
    } catch {
      // A missing definition means "unknown", never a wrong "needs you".
    }
  }));
  return rows.map((t) => markAwaitingClient(t, t.workflowDefinitionId ? defs.get(t.workflowDefinitionId) : null));
}

/**
 * Pure half of the above, so the rule is testable without Firestore.
 *
 * A matter awaits the CLIENT when it is active and its current step is
 * client-owned. `currentStepFallback` (#139) means the real current step is
 * hidden from the client, so the number points at the last VISIBLE step — the
 * matter is not genuinely waiting on them, and must not be flagged as such.
 */
export function markAwaitingClient(task, definition) {
  if (task.status !== 'active' || task.currentStepFallback) return { ...task, awaitingClient: false };
  const step = definition?.steps?.find((s) => s.stepNumber === task.currentStepNumber);
  return { ...task, awaitingClient: !!step && deriveOwnerType(step) === 'client' };
}

export async function listTasks(req, res) {
  try {
    const { isUrgent, status, assignedTo, limit = 25, cursor } = req.query;
    const { role, uid } = req.user;

    // Team members see matters task-assigned to them ∪ matters where a STEP is
    // assigned to them. Firestore can't OR those in one query, so fetch both,
    // merge, filter and sort in memory. (Volumes per member are small; this also
    // means cursor pagination doesn't apply to the team-member view.)
    if (role === 'team_member') {
      const [byTask, stepTaskIds] = await Promise.all([
        db.collection('tasks').where('assignedTo', '==', uid).get(),
        taskIdsWithStepAssignedTo(uid),
      ]);
      const byId = new Map(byTask.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
      // Add step-assigned matters not already captured by task-level assignment.
      const missing = [...stepTaskIds].filter((id) => !byId.has(id));
      await Promise.all(missing.map(async (id) => {
        const d = await db.collection('tasks').doc(id).get();
        if (d.exists) byId.set(id, { id: d.id, ...d.data() });
      }));
      let rows = [...byId.values()];
      if (status) rows = rows.filter((t) => t.status === status);
      if (isUrgent === 'true') rows = rows.filter((t) => t.isUrgent === true);
      rows.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
      await backfillClientNames(rows); // #164
      await attachCurrentStepNames(rows); // #191
      await attachClientContacts(rows); // #201
      await attachRecurringPeriods(rows, await recurringFamilies()); // #292
      return res.json({ data: rows, nextCursor: null });
    }

    let query = db.collection('tasks');
    // Clients see their own matters PLUS any matter they were added to as an
    // additional client contact (#188). Firestore cannot OR two fields in one
    // query, so fetch both and merge — the same approach the team_member and
    // professional branches use.
    if (role === 'client') {
      const email = String(req.user?.email ?? '').trim().toLowerCase();
      const [own, cc] = await Promise.all([
        db.collection('tasks').where('clientUid', '==', clientScopeUid(req.user)).get(),
        email
          ? db.collection('tasks').where('ccEmails', 'array-contains', email).get()
          : Promise.resolve({ docs: [] }),
      ]);
      const byId = new Map();
      for (const d of [...own.docs, ...cc.docs]) byId.set(d.id, { id: d.id, ...d.data() });
      let rows = [...byId.values()];
      if (status) rows = rows.filter((t) => t.status === status);
      if (isUrgent === 'true') rows = rows.filter((t) => t.isUrgent === true);
      rows.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
      await backfillClientNames(rows); // #164
      await attachRecurringPeriods(rows, await recurringFamilies()); // #292: the client sees the Filing Month too
      // E20-S01: the client cockpit needs to know which matters await THEM.
      const projected = await annotateAwaitingClient(rows.map(projectTaskForClient));
      return res.json({ data: projected, nextCursor: null });
    }
    // #168: a professional sees ONLY the matters they are assigned to as the
    // matter's professional (#85) — never the rest of that client's book.
    // #181: a professional's matters are those they are NAMED on (#85) plus
    // those they were added to as an additional professional. Firestore cannot
    // OR two fields in one query, so fetch both and merge — the same approach
    // the team_member branch above uses. Volumes per professional are small.
    if (role === 'professional') {
      // LT #393: plus the matters raised in the professional's own name (#179),
      // where they are the client — those open with the client's access.
      const [named, extra, own] = await Promise.all([
        db.collection('tasks').where('professionalUid', '==', uid).get(),
        db.collection('tasks').where('additionalProfessionalUids', 'array-contains', uid).get(),
        db.collection('tasks').where('clientUid', '==', uid).get(),
      ]);
      const byId = new Map();
      for (const snap of [named, extra, own]) {
        snap.docs.forEach((d) => byId.set(d.id, { id: d.id, ...d.data() }));
      }
      let rows = [...byId.values()];
      if (status) rows = rows.filter((r) => r.status === status);
      if (isUrgent === 'true') rows = rows.filter((r) => r.isUrgent === true);
      rows.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
      await backfillClientNames(rows);
      await attachRecurringPeriods(rows, await recurringFamilies()); // #292
      // E20-S01: same annotation for the client's own list.
      const projected = await annotateAwaitingClient(rows.map(projectTaskForClient));
      return res.json({ data: projected, nextCursor: null });
    }

    if (status)           query = query.where('status', '==', status);
    if (assignedTo)       query = query.where('assignedTo', '==', assignedTo);
    if (isUrgent === 'true') query = query.where('isUrgent', '==', true);

    query = query.orderBy('updatedAt', 'desc').limit(limit);
    if (cursor) {
      const cursorDoc = await db.collection('tasks').doc(cursor).get();
      if (cursorDoc.exists) query = query.startAfter(cursorDoc);
    }

    const snap = await query.get();
    let data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const nextCursor = data.length === limit ? snap.docs[snap.docs.length - 1].id : null;
    await backfillClientNames(data); // #164
    // E12-S01: strip internal ownership from the client's own matter list.
    // #168: a professional gets the same external-facing projection — they are
    // an outside party, so internal assignment/urgency must not leak either.
    if (role === 'client' || role === 'professional') data = data.map(projectTaskForClient);
    else await attachClientContacts(data); // #201: staff only
    await attachCurrentStepNames(data); // #191
    await attachRecurringPeriods(data, await recurringFamilies()); // #292
    res.json({ data, nextCursor });
  } catch (err) {
    logger.error({ err: err }, 'listTasks error:');
    res.status(500).json({ message: 'Failed to list tasks' });
  }
}

// Can this user approve a matter that is awaiting approval? Role-derived, NOT
// hardcoded — today only an admin approves a `pending_admin_approval` matter
// (the manager→admin gate, E03-S04). Extend here as approval rules grow (e.g. a
// manager approving team-member-created matters) without touching call sites.
function canApprove(user, matter) {
  if (matter.status === 'pending_admin_approval') return user.role === 'admin';
  return false;
}

// ─── GET /api/tasks/my-steps ───────────────────────────────────────────────
// Consolidated, cross-matter STEP worklist for a staff user ("My Tasks"). A
// Matter (task) has many steps; at any time one step is `active`. This returns
// the active step of every OPEN matter the caller is involved in, enriched with
// matter context (client, service, urgency, age) so staff get a single to-do
// inbox instead of opening matters one by one.
//
// "Mine" is phased:
//   • Per-person assignment (step.assignedTo == me)  → bucket 'assigned'
//   • Unassigned active steps                        → bucket 'unassigned'
// The frontend groups by bucket so a user sees their own queue first, plus the
// shared pool they can pick up. Admin/manager see all open matters; team members
// see matters assigned to them (task-level assignedTo) OR steps assigned to them.
/**
 * #50 / #192: a step belongs in my My Tasks basket when it is assigned to me (as
 * primary or one of several) or to nobody (the shared pickup pool).
 */
export function inMyBasket(step, uid) {
  const list = Array.isArray(step.assignedToUids) && step.assignedToUids.length
    ? step.assignedToUids
    : (step.assignedTo ? [step.assignedTo] : []);
  return list.length === 0 || list.includes(uid);
}

export async function listMySteps(req, res) {
  try {
    const { role, uid } = req.user;
    if (role === 'client') return res.status(403).json({ message: 'Forbidden' });

    // Resolve the set of OPEN matters in scope.
    const openByDoc = new Map(); // taskId → task data
    const preloaded = new Map(); // taskId → its active step doc, when already read (#431)
    if (role === 'team_member') {
      // Team members: matters task-assigned to them ∪ matters where a step is
      // assigned to them. Merge both, keep only open ones.
      const [byTask, stepTaskIds] = await Promise.all([
        db.collection('tasks')
          .where('status', 'in', ['pending', 'active'])
          .where('assignedTo', '==', uid).get(),
        taskIdsWithStepAssignedTo(uid),
      ]);
      byTask.docs.forEach((d) => openByDoc.set(d.id, d.data()));
      const missing = [...stepTaskIds].filter((id) => !openByDoc.has(id));
      await Promise.all(missing.map(async (id) => {
        const d = await db.collection('tasks').doc(id).get();
        const data = d.exists ? d.data() : null;
        if (data && (data.status === 'pending' || data.status === 'active')) openByDoc.set(id, data);
      }));
    } else {
      // #431: one collection-group query for every ACTIVE step, then read only the
      // matters whose active step belongs in this basket (mine or unassigned).
      // This used to read every open matter and then run one step query per
      // matter, every 15 s, for every admin and manager with My Tasks open.
      try {
        const activeSteps = await db.collectionGroup('steps').where('status', '==', 'active').get();
        for (const d of activeSteps.docs) {
          const taskRef = d.ref.parent.parent;
          if (taskRef?.parent?.id !== 'tasks' || preloaded.has(taskRef.id)) continue;
          if (!inMyBasket(d.data(), uid)) continue;
          preloaded.set(taskRef.id, d);
        }
        const refs = [...preloaded.keys()].map((id) => db.collection('tasks').doc(id));
        const matters = refs.length ? await db.getAll(...refs) : [];
        for (const m of matters) {
          const data = m.exists ? m.data() : null;
          if (data && (data.status === 'pending' || data.status === 'active')) openByDoc.set(m.id, data);
        }
      } catch (err) {
        // Fail safe to the old full read (e.g. an index still building).
        logger.warn({ err: err?.message }, 'listMySteps: active-step query failed; reading every open matter');
        preloaded.clear();
        const snap = await db.collection('tasks').where('status', 'in', ['pending', 'active']).get();
        snap.docs.forEach((d) => openByDoc.set(d.id, d.data()));
      }
    }

    noteReads(req, openByDoc.size + preloaded.size);
    const rows = [];
    await Promise.all(
      [...openByDoc.entries()].map(async ([taskId, t]) => {
        let stepDoc = preloaded.get(taskId);
        if (!stepDoc) noteReads(req, 1);
        if (!stepDoc) {
          const active = await db.collection('tasks').doc(taskId).collection('steps')
            .where('status', '==', 'active').limit(1).get();
          if (active.empty) return;
          stepDoc = active.docs[0];
        }
        const step = stepDoc.data();
        // #164: a step record can be missing its denormalised title (and even its
        // stepNumber — the doc id IS the step number). Resolve the title from the
        // pinned workflow DEFINITION first, then the doc id, so the row never
        // renders the literal "Step undefined".
        const stepNumber = step.stepNumber ?? Number(stepDoc.id);
        const hasStepNumber = Number.isFinite(stepNumber);
        let stepTitle = step.title;
        if (!stepTitle && hasStepNumber) {
          try {
            const compiled = await getCompiledById(t.workflowDefinitionId);
            stepTitle = compiled?.definition?.steps?.find((x) => x.stepNumber === stepNumber)?.title;
          } catch { /* definition unavailable — fall through to the generic label */ }
        }
        if (!stepTitle) stepTitle = hasStepNumber ? `Step ${stepNumber}` : 'Untitled step';
        const assignedTo = step.assignedTo ?? null;
        // #192: with several assignees, the step belongs in the basket of EVERY
        // one of them — not just the primary. Falls back to the single field for
        // steps created before the list existed.
        const assignedList = Array.isArray(step.assignedToUids) && step.assignedToUids.length
          ? step.assignedToUids
          : (assignedTo ? [assignedTo] : []);
        // #50: "My Tasks" shows only steps that are MINE or UNASSIGNED (the shared
        // pickup pool) — for EVERY staff role, incl. admin/manager. Steps assigned
        // to someone ELSE never belong in my basket (admins still see all work via
        // Matters / Reports). This drops the old "Elsewhere" bucket.
        if (assignedList.length && !assignedList.includes(uid)) return;
        // A team member also reaches this list through ANY step assigned to them on
        // the matter, but may advance the active step only if they own it or the
        // matter (transitionTask). Don't call a step Available that would be refused.
        if (role === 'team_member' && !assignedList.includes(uid) && t.assignedTo !== uid) return;
        rows.push({
          taskId,
          clientName: t.clientName ?? '', // #164: backfilled below when empty
          clientUid: t.clientUid ?? null,
          serviceName: t.serviceName ?? t.workflowType ?? '',
          // Effective urgency (E11-S03): the matter is urgent OR its active step is.
          // An urgent step flags the row even if the matter itself isn't.
          isUrgent: !!t.isUrgent || !!step.isUrgent,
          updatedAt: t.updatedAt ?? null,
          stepNumber: hasStepNumber ? stepNumber : null,
          stepTitle,
          assignedRole: step.assignedRole ?? null,
          assignedTo,
          // Due date of the active step (E13-S03) — drives the lateness column.
          dueAt: step.dueAt ?? null,
          // After the #50 filter only 'assigned' (mine) or 'unassigned' (pool) remain.
          // #192: a secondary assignee owns the step just as much as the primary,
          // so it belongs in their own queue — not the shared pickup pool.
          bucket: assignedList.includes(uid) ? 'assigned' : 'unassigned',
        });
      })
    );

    // Resolve assignee names for the rows (#48) in one batched pass.
    await backfillClientNames(rows); // #164
    for (const r of rows) delete r.clientUid; // helper-only; not part of the payload
    const stepNames = await resolveUserNames(rows.map((r) => r.assignedTo));
    rows.forEach((r) => { r.assigneeName = r.assignedTo ? (stepNames[r.assignedTo] ?? null) : null; });

    // Urgent first, then most recently updated matter.
    rows.sort((a, b) => {
      if (a.isUrgent !== b.isUrgent) return a.isUrgent ? -1 : 1;
      return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
    });

    // Approvals as worklist items (E11-S04): matters awaiting THIS user's approval.
    // A `pending_admin_approval` matter has no active step, so it never appears in
    // `rows` — but approving it IS a to-do for the approver. Surface it separately,
    // enriched with creator + age. Approver is role-derived via canApprove().
    let approvals = [];
    try {
      const pendSnap = await db.collection('tasks')
        .where('status', '==', 'pending_admin_approval').get();
      const pending = pendSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((m) => canApprove(req.user, m));
      // Resolve creator display names in one batched pass.
      const creatorUids = [...new Set(pending.map((m) => m.createdBy).filter(Boolean))];
      const nameByUid = {};
      await Promise.all(creatorUids.map(async (u) => {
        const data = await userNameFields(u); // #431: cached 60 s
        nameByUid[u] = data ? (data.name || data.fullName || data.email || 'User') : 'User';
      }));
      approvals = pending.map((m) => ({
        taskId: m.id,
        clientName: m.clientName ?? '',
        serviceName: m.serviceName ?? m.workflowType ?? '',
        createdByName: m.createdBy ? (nameByUid[m.createdBy] ?? 'User') : 'Unknown',
        isUrgent: !!m.isUrgent,
        createdAt: m.createdAt ?? null,
        updatedAt: m.updatedAt ?? null,
      }));
      approvals.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    } catch (err) {
      logger.warn({ err: err?.message }, 'listMySteps: approvals lookup failed');
    }

    res.json({ data: rows, approvals });
  } catch (err) {
    logger.error({ err }, 'listMySteps error:');
    res.status(500).json({ message: 'Failed to load your tasks' });
  }
}

// ─── GET /api/tasks/:taskId ────────────────────────────────────────────────
/**
 * E34 — does the CURRENT step apply to this client?
 *
 * A RECOMMENDATION, never an action: a person confirms every skip. Evaluated
 * here rather than in the Portal so it matches the engine exactly.
 *
 * Fails OPEN — an evaluation problem must never hide a step or break the page.
 *
 * Ported from Ambyflow (Story 34.2); `getCompiledById` takes only the
 * definition id here, and `db` is the module handle.
 */
async function evaluateCurrentStepCondition(task) {
  try {
    const stepDef = (await getCompiledById(task.workflowDefinitionId))
      ?.definition?.steps?.find((s) => s.stepNumber === task.currentStepNumber);
    if (!stepDef?.condition) return null;

    const clientSnap = task.clientUid ? await db.collection('users').doc(task.clientUid).get() : null;
    const profile = clientSnap?.exists ? deriveProfile(clientSnap.data()) : null;
    if (evaluateCondition(stepDef.condition, profile)) return null;

    return {
      stepNumber: task.currentStepNumber,
      applies: false,
      reason: describeSkipReason(stepDef.condition),
    };
  } catch (err) {
    logger.warn({ err: err?.message, taskId: task.id }, 'step condition evaluation failed');
    return null;
  }
}

export async function getTask(req, res) {
  try {
    const doc = await db.collection('tasks').doc(req.params.taskId).get();
    if (!doc.exists) return res.status(404).json({ message: 'Task not found' });

    const data = doc.data();
    // Clients can only see their own task (#166: via the primary client uid, so
    // additional logins on the same organisation resolve to the same matters).
    if (req.user.role === 'client' && !clientCanSeeMatter(req.user, data)) { // #188
      return res.status(403).json({ message: 'Forbidden' });
    }
    // #168: a professional reaches ONLY the matters they are named on. Direct URL
    // access to any other matter — including another matter of the same client —
    // must 403, which is the isolation the issue asks for.
    if (req.user.role === 'professional' && !professionalCanSee(data, req.user.uid)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    // Steps live in a subcollection; attach them ordered by stepNumber.
    const stepsSnap = await doc.ref.collection('steps').orderBy('stepNumber').get();
    noteReads(req, 1 + Math.max(1, stepsSnap.size));
    let steps = stepsSnap.empty
      ? (data.steps ?? []) // back-compat: legacy tasks stored steps inline
      : stepsSnap.docs.map((s) => s.data());
    // #215: a step deleted from the service after this matter began, and never
    // started on it, is not part of the matter any more — it can never be
    // reached. Hidden here so a matter nobody touches again (a completed one)
    // shows the same list as one the engine has since tidied. Best effort:
    // without the service to compare, the list is shown as stored.
    let definitionSteps = null; // #279: the authored order the GST filing tasks are matched in
    try {
      const compiledForView = await getCompiledById(data.workflowDefinitionId);
      definitionSteps = compiledForView?.definition?.steps ?? null;
      if (compiledForView) {
        const removed = new Set(removedStepNumbers(steps, compiledForView.definition.steps));
        if (removed.size) steps = steps.filter((s) => !removed.has(s.stepNumber));
      }
    } catch (e) {
      logger.warn({ err: e?.message, taskId: doc.id }, 'getTask: could not compare steps with the service');
    }

    const full = { id: doc.id, ...data, steps };
    // #292 / #294: Filing Month on a GST return matter, "Filed on" on its GSTR-1 /
    // GSTR-3B filing tasks. Matched on the INTERNAL task names, so before the
    // client's projection (which swaps in client-facing names).
    await annotateRecurringMatter(full, await recurringFamilies(), { definitionSteps });
    // E12-S01: clients get a projection with internal ownership/assignment removed,
    // plus steps the workflow marks as not client-visible (clientVisible === false)
    // are dropped from the client's step list.
    if (req.user.role === 'client') {
      const visible = await clientVisibleStepSet(full);
      // LT #393: tell the Portal a professional is viewing their own matter as its client.
      return res.json({ ...projectTaskForClient(full, visible), ...(req.user.actingAsClient ? { viewerRole: 'client' } : {}) });
    }
    // Staff view (#48): resolve assignee UIDs → names server-side so EVERY staff
    // role (incl. team members, who don't fetch the user list) sees the real
    // assignee instead of a false "Unassigned".
    // #192: resolve names for EVERY assignee, not just the primary, so the step
    // can show "A, B and C" rather than one name plus a silent remainder.
    const names = await resolveUserNames([
      data.assignedTo,
      ...steps.flatMap((s) => [s.assignedTo, ...(s.assignedToUids ?? [])]),
    ]);
    full.assignedToName = data.assignedTo ? (names[data.assignedTo] ?? null) : null;
    // LT #386: on a GST return matter, whether the client's future GST matters
    // are created automatically ('monthly' / 'quarterly') or stopped (null).
    if (full.gstFrequency) {
      try {
        const fam = familyOfTask(full, await recurringFamilies());
        const cSnap = await db.collection('users').doc(data.clientUid).get();
        full.gstAutoCreation = cSnap.exists && fam ? fam.autoCreationOf(cSnap.data()) : null;
        if (fam) {
          full.recurringService = { id: fam.id, label: fam.label, fixedFrequency: fam.frequency === 'client' ? null : fam.frequency };
        }
      } catch { full.gstAutoCreation = null; }
    }
    // Map over full.steps, not the raw `steps`: annotateGstMatter above has
    // added `filedOn` to the GSTR-1 / GSTR-3B tasks, and rebuilding from the raw
    // list dropped it for staff (clients, served earlier, kept it) — #294.
    full.steps = full.steps.map((s) => {
      const list = Array.isArray(s.assignedToUids) && s.assignedToUids.length
        ? s.assignedToUids
        : (s.assignedTo ? [s.assignedTo] : []);
      return {
        ...s,
        assigneeName: s.assignedTo ? (names[s.assignedTo] ?? null) : null,
        assigneeNames: list.map((u) => names[u] ?? null).filter(Boolean),
      };
    });

    // E34: does the current step apply to this client? Staff only, and a
    // recommendation rather than an action — a person confirms every skip.
    if (req.user.role !== 'client') {
      full.stepCondition = await evaluateCurrentStepCondition(full);
    }

    res.json(full);
  } catch (err) {
    logger.error({ err: err }, 'getTask error:');
    res.status(500).json({ message: 'Failed to get task' });
  }
}

// ─── GET /api/tasks/:taskId/events ─────────────────────────────────────────
// The matter's activity thread: who did what, when, with their comment. Reads
// the `events` audit subcollection and enriches each entry with the actor's
// display name. Clients may read their own matter's thread (it's their history).
/**
 * #431: `since` for incremental reads. Returns null when absent, the ISO string
 * when valid, and undefined when present but not a time (the caller answers 400).
 * ISO strings sort chronologically, so a string bound is a time bound.
 */
export function parseSince(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string' || raw.length > 40) return undefined;
  const t = Date.parse(raw);
  if (Number.isNaN(t) || !/^\d{4}-\d{2}-\d{2}T/.test(raw)) return undefined;
  return new Date(t).toISOString();
}

export async function listTaskEvents(req, res) {
  try {
    const taskRef = db.collection('tasks').doc(req.params.taskId);
    const taskSnap = await taskRef.get();
    if (!taskSnap.exists) return res.status(404).json({ message: 'Task not found' });
    if (req.user.role === 'professional' && !professionalCanSee(taskSnap.data(), req.user.uid)) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    if (req.user.role === 'client' && !clientCanSeeMatter(req.user, taskSnap.data())) { // #188
      return res.status(403).json({ message: 'Forbidden' });
    }

    // #431: `?since=<ISO time>` returns only entries after it, so the matter page
    // reads just what is new instead of the whole history on every change.
    const since = parseSince(req.query?.since);
    if (since === undefined) return res.status(400).json({ message: 'The "since" time is not valid.' });
    let eventsQuery = taskRef.collection('events');
    // >= with ids: entries written in one batch share a time; the Portal drops repeats by id.
    if (since) eventsQuery = eventsQuery.where('at', '>=', since);
    const snap = await eventsQuery.orderBy('at', 'asc').get();
    noteReads(req, 1 + Math.max(1, snap.size));
    // #199: some writers use their own field names — a reminder records
    // `stepNumber`, a document deletion `stepNumber` + `actorUid`. Read through
    // them here so the feed places those events on their step and names the
    // person, for events already stored as well as new ones.
    let events = snap.docs.map((d) => {
      const e = d.data();
      return {
        ...e,
        id: d.id,
        fromStep: e.fromStep ?? e.stepNumber ?? null,
        byUid: e.byUid ?? e.actorUid ?? null,
      };
    });

    const isClient = req.user.role === 'client';

    // #293 / #296: payment entries carry the matter's figures. Only admins and
    // managers may see those (#148), but the feed returned them to team members
    // and professionals too, and the Steps tab showed them as a step's note.
    // Clients are covered by the whitelist below.
    if (!isClient && !PAYMENT_VIEW_ROLES.includes(req.user.role)) {
      events = events.filter((e) => !isPaymentLedgerEvent(e.type));
    }

    // E12-S02: clients get a CLIENT-SAFE feed — internal-only events (assignment,
    // approval gate, override) are dropped, and staff actor names are masked to a
    // generic label so we never expose individual team-member identities.
    if (isClient) {
      events = events.filter((e) => CLIENT_EVENT_WHITELIST.has(e.type));

      // #115: internal team COMMENTS are private by default. A staff comment is
      // only shown to the client when it was explicitly marked "Visible to client"
      // (`commentClientVisible === true`). This FAILS CLOSED: comments written
      // before the toggle existed have no flag, so they stay internal — a privacy
      // fix must not keep leaking historic notes. The event itself still shows
      // (so the client sees that the step progressed), just without the note.
      // The client's OWN comments are always visible back to them.
      events = events.map((e) => {
        if (!e.comment) return e;
        const isOwn = e.byUid && e.byUid === req.user.uid;
        if (isOwn || e.commentClientVisible === true) return e;
        return { ...e, comment: null };
      });
    }

    // Resolve actor names in one batched pass (small N; dedupe uids). For clients
    // we look up ONLY fellow client actors: staff stay masked (#123), but a
    // colleague on the same client account must read as their real name (#182) —
    // access is account-scoped, so several client logins can act on one matter.
    const uids = isClient
      ? [...new Set(events.filter((e) => e.byRole === 'client').map((e) => e.byUid).filter(Boolean))]
      : [...new Set(events.map((e) => e.byUid).filter(Boolean))];
    const nameByUid = {};
    await Promise.all(uids.map(async (u) => {
      const d = await userNameFields(u); // #431: cached 60 s
      nameByUid[u] = d ? (d.name || d.fullName || d.email || 'User') : 'User';
    }));

    // Mask the actor for a client: their own actions read as "You"; a colleague on
    // the same client account reads as their real name (#182); everyone else
    // (staff, registrar, system) is collapsed to "Our team".
    const nameForClient = (e) => {
      if (e.byUid && e.byUid === req.user.uid) return 'You';
      if (e.byRole === 'client' && e.byUid) return nameByUid[e.byUid] ?? 'Client';
      return 'Our team';
    };

    res.json({
      data: events.map((e) => ({
        id: e.id, // #431: lets the Portal merge `since` reads
        type: e.type,
        comment: e.comment ?? null,
        fromStep: e.fromStep ?? null,
        toStep: e.toStep ?? null,
        // Internal role is hidden from clients; staff keep it for context.
        byRole: isClient ? null : (e.byRole ?? null),
        byName: isClient
          ? nameForClient(e)
          : (e.byUid ? (nameByUid[e.byUid] ?? 'User') : (e.byRole ?? 'System')),
        // Staff-only flag: this client step was advanced by staff on the client's
        // behalf (override). Hidden from clients.
        onBehalfOfClient: isClient ? undefined : (e.onBehalfOfClient || false),
        at: e.at ?? null,
      })),
    });
  } catch (err) {
    logger.error({ err }, 'listTaskEvents error:');
    res.status(500).json({ message: 'Failed to load activity' });
  }
}

// ─── PATCH /api/tasks/:taskId ──────────────────────────────────────────────
// Allowed updates (admin/manager): isUrgent, assignedTo (matter owner).
// Assigning a matter to a user makes the matter appear in that user's lists and
// routes its ACTIVE step to them (unless that step already has its own assignee),
// so the work shows up in their My Tasks immediately.
export async function patchTask(req, res) {
  try {
    const { role, uid } = req.user;

    const taskRef = db.collection('tasks').doc(req.params.taskId);
    const taskSnap = await taskRef.get();
    if (!taskSnap.exists) return res.status(404).json({ message: 'Matter not found' });
    const task = taskSnap.data();

    // Admin/manager may patch anything. A team member may ONLY set the handling
    // professional on a matter assigned to them (#85) — nothing else.
    if (role !== 'admin' && role !== 'manager') {
      const onlyProfessional = Object.keys(req.body).every((k) => k === 'professionalUid');
      const isMatterAssignee = task.assignedTo === uid;
      if (!(role === 'team_member' && onlyProfessional && isMatterAssignee)) {
        return res.status(403).json({ message: 'Forbidden: admin or manager required' });
      }
    }

    const update = {};
    if ('isUrgent' in req.body) update.isUrgent = req.body.isUrgent;

    // #153: correct the organisation name at any point in the matter's life,
    // including after completion. Deliberately NOT gated on task.status — a typo
    // discovered after closing is exactly the case this exists for. Purely a
    // display label: no step, payment, document or activity state depends on it.
    if ('organisation' in req.body) {
      const org = (req.body.organisation ?? '').trim();
      update.organisation = org || null;
    }

    // #149: add / edit / remove the matter's CC recipients at any time. An empty
    // array clears them. The client's own address is stripped — it is the To.
    if ('ccEmails' in req.body) {
      let primaryEmail = null;
      if (task.clientUid) {
        const c = await db.collection('users').doc(task.clientUid).get();
        if (c.exists) primaryEmail = c.data().email ?? null;
      }
      update.ccEmails = dedupeCcEmails(req.body.ccEmails, primaryEmail);
    }

    // #167: set the cadence, or null to STOP recurring. Re-arms from now, so
    // switching monthly→quarterly moves the next reminder a quarter out.
    if ('recurrence' in req.body) {
      Object.assign(update, recurrenceFields(req.body.recurrence || null, new Date().toISOString()));
    }
    // #167: pin the next occurrence to an exact date (statutory deadlines are
    // calendar-fixed). Requires a live schedule — either set in this same patch
    // or already on the matter — so a date can never exist without a cadence.
    if ('recurrenceNextDueAt' in req.body) {
      const cadence = 'recurrence' in req.body ? req.body.recurrence : task.recurrence;
      if (!cadence) {
        return res.status(400).json({ message: 'Set a recurrence before choosing its next due date.' });
      }
      update.recurrenceNextDueAt = new Date(req.body.recurrenceNextDueAt).toISOString();
    }

    // #181: replace the additional-professional list. Sending [] revokes all;
    // omitting the key leaves it untouched.
    if ('additionalProfessionalEmails' in req.body) {
      const resolved = await resolveAdditionalProfessionals(req.body.additionalProfessionalEmails);
      if (resolved.error) return res.status(400).json({ message: resolved.error });
      update.additionalProfessionalUids = resolved.uids;
      update.additionalProfessionalEmails = resolved.emails;
    }

    // #85: set/clear the handling professional (staff user). Snapshot the name.
    if ('professionalUid' in req.body) {
      const pUid = req.body.professionalUid || null;
      if (pUid) {
        const p = await db.collection('users').doc(pUid).get();
        if (!p.exists) return res.status(400).json({ message: 'Professional not found' });
        if (p.data().role === 'client') return res.status(400).json({ message: 'A client cannot be the matter professional' });
        update.professionalUid = pUid;
        update.professionalName = p.data().name || p.data().fullName || p.data().email || null;
      } else {
        update.professionalUid = null;
        update.professionalName = null;
      }
    }

    // Matter-level assignment. null/'' clears it.
    let newAssignee; // undefined = not changing
    if ('assignedTo' in req.body) {
      newAssignee = req.body.assignedTo || null;
      if (newAssignee) {
        // Validate the assignee exists and is a STAFF user (never a client).
        const u = await db.collection('users').doc(newAssignee).get();
        if (!u.exists) return res.status(400).json({ message: 'Assignee not found' });
        if (u.data().role === 'client') {
          return res.status(400).json({ message: 'Cannot assign a matter to a client' });
        }
      }
      update.assignedTo = newAssignee;
    }

    if (!Object.keys(update).length) {
      return res.status(400).json({ message: 'No updatable fields provided' });
    }
    update.updatedAt = new Date().toISOString();

    const batch = db.batch();
    batch.set(taskRef, update, { merge: true });

    // Cascade the matter owner onto the ACTIVE step so it routes to them now —
    // but don't clobber a step that was explicitly delegated to someone else.
    if (newAssignee !== undefined) {
      const activeSnap = await taskRef.collection('steps')
        .where('status', '==', 'active').limit(1).get();
      if (!activeSnap.empty) {
        const stepRef = activeSnap.docs[0].ref;
        const stepData = activeSnap.docs[0].data();
        const stepOwnedByOther = stepData.assignedTo && stepData.assignedTo !== task.assignedTo;
        if (!stepOwnedByOther) {
          // #192: move the multi-assignee list with the primary, or the previous
          // assignees would linger in `assignedToUids` and keep access.
          batch.set(stepRef, {
            assignedTo: newAssignee,
            assignedToUids: newAssignee ? [newAssignee] : [],
            updatedAt: update.updatedAt,
          }, { merge: true });
        }
      }
      // #199: a matter reassignment wrote no activity at all, so the history
      // could not show it. Recorded on the current step, like the other
      // matter-level events. Internal: not on the client's event whitelist.
      if ((newAssignee ?? null) !== (task.assignedTo ?? null)) {
        batch.set(taskRef.collection('events').doc(), {
          type: 'MATTER_REASSIGNED',
          fromStep: task.currentStepNumber ?? null,
          toStep: task.currentStepNumber ?? null,
          comment: null,
          previousAssignee: task.assignedTo ?? null,
          newAssignee: newAssignee ?? null,
          byUid: req.user.uid ?? null,
          byRole: req.user.role ?? null,
          at: update.updatedAt,
        });
      }
    }

    await batch.commit();

    // Notify the new matter owner that a matter was assigned to them (E07-S01).
    if (newAssignee) {
      await notify({
        recipientUid: newAssignee, actorUid: req.user.uid, type: 'info',
        title: 'Matter assigned to you',
        message: `${task.clientName ?? ''} · ${task.serviceName ?? task.workflowType ?? ''}`,
        taskId: req.params.taskId,
      });
    }

    res.json({ success: true });
  } catch (err) {
    logger.error({ err: err }, 'patchTask error:');
    res.status(500).json({ message: 'Failed to update task' });
  }
}

// ─── Payment history (#148) ────────────────────────────────────────────────
// Clients pay in instalments, so a matter needs a LEDGER, not a single latest
// figure. Each payment is its own doc in tasks/{id}/payments; the task doc keeps
// amountPaid/amountDue/paymentStatus as rollups recomputed from that ledger after
// every change. Writing per-payment docs (rather than an array field) is what
// makes concurrent instalment entry safe — two admins recording at once can't
// clobber each other. Admin/manager only; Team never sees payments at all.

/** Thrown inside a ledger transaction to answer with a 4xx instead of a 500. */
export class LedgerError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
export const ledgerErrorBody = (e) => ({ message: e.message, ...(e.code ? { code: e.code } : {}) });

/**
 * #202: the ONE path for anything that moves a matter's money — recording,
 * correcting or deleting a payment, and editing the total cost. Inside a
 * transaction it re-reads the matter and its whole ledger, applies `change`,
 * refuses an overpayment, then writes the rollups derived from the ledger (never
 * from a figure someone typed) together with one activity event. The previous
 * writers each did their own arithmetic, and two of them were not atomic: the
 * row changed in one write and the rollup in another.
 *
 * `change({ task, rows, now, pre })` mutates `rows` (a Map id → row) in memory and
 * returns `{ writes(tx), totalCost?, taskFields?, event(rolled), exceeds(available) }`.
 * It must not read — Firestore requires every read before the first write.
 */
export async function commitLedgerChange(db, taskRef, { uid, role }, change, { preRead } = {}) {
  return db.runTransaction(async (tx) => {
    const taskSnap = await tx.get(taskRef);
    if (!taskSnap.exists) throw new LedgerError(404, 'Matter not found');
    const task = taskSnap.data();
    const ledger = await tx.get(taskRef.collection('payments'));
    // #222: a caller that must read one more document in the same transaction
    // (a payment request it is about to mark paid) does it here — every read
    // has to come before the first write.
    const pre = preRead ? await preRead(tx) : undefined;
    const now = new Date().toISOString();

    const rows = new Map(ledger.docs.map((d) => [d.id, d.data()]));
    // A matter from before the ledger: its paid figure becomes a visible row
    // first, so this change is applied on top of it instead of wiping it.
    let opening = null;
    if (rows.size === 0) {
      const row = openingBalanceRow(task, now);
      if (row) {
        opening = { ref: taskRef.collection('payments').doc(), row };
        rows.set(opening.ref.id, row);
      }
    }

    const plan = change({ task, rows, now, pre });
    const totalCost = plan.totalCost ?? task.totalCost ?? 0;
    const paid = sumLedger([...rows.values()]);
    if (totalCost > 0 && paid > totalCost) {
      throw new LedgerError(400, plan.exceeds(totalCost - (paid - (plan.delta ?? 0))), 'PAYMENT_EXCEEDS_TOTAL');
    }
    const rolled = { ...deriveRollup(totalCost, paid), totalCost };

    if (opening) tx.set(opening.ref, opening.row);
    plan.writes?.(tx);
    tx.set(taskRef, { ...rolled, ...(plan.taskFields ?? {}), updatedAt: now }, { merge: true });
    tx.set(taskRef.collection('events').doc(), {
      ...plan.event(rolled),
      fromStep: task.currentStepNumber ?? null,
      toStep: task.currentStepNumber ?? null,
      byUid: uid ?? null,
      byRole: role ?? null,
      at: now,
    });
    return { ...rolled, ...(plan.result ?? {}) };
  });
}

/**
 * #202: seed the opening-balance row for a pre-ledger matter when its history
 * is first read, so the history matches the figures before anyone edits them.
 * Idempotent — the transaction re-checks that the ledger is still empty.
 */
async function ensureOpeningBalance(db, taskRef) {
  await db.runTransaction(async (tx) => {
    const taskSnap = await tx.get(taskRef);
    if (!taskSnap.exists) return;
    const ledger = await tx.get(taskRef.collection('payments').limit(1));
    if (!ledger.empty) return;
    const row = openingBalanceRow(taskSnap.data(), new Date().toISOString());
    if (row) tx.set(taskRef.collection('payments').doc(), row);
  });
}

async function actorDisplayName(db, uid) {
  const actor = uid ? await db.collection('users').doc(uid).get().catch(() => null) : null;
  return actor?.exists ? (actor.data().name || actor.data().fullName || actor.data().email || null) : null;
}

/** Shape one ledger doc for the API. The running `dueAfter` is added by the
 *  caller, which needs the whole ordered list to compute it. */
function paymentRow(doc) {
  const d = doc.data();
  return {
    id: doc.id,
    amount: d.amount ?? 0,
    mode: d.mode ?? '',
    paidAt: d.paidAt ?? d.recordedAt ?? null,
    reference: d.reference ?? null,
    notes: d.notes ?? null,
    recordedBy: d.recordedBy ?? null,
    recordedByName: d.recordedByName ?? null,
    recordedAt: d.recordedAt ?? null,
  };
}

// GET /api/tasks/:taskId/payments — the matter's payment history, oldest first.
export async function listPayments(req, res) {
  try {
    const { role } = req.user;
    // #148: Team must not see payment information at all.
    // #165: a CLIENT may read the ledger for THEIR OWN matter — they are the one
    // paying, and the tab already shows them what they owe, so a 403 here just
    // rendered "Could not load the payment history" on their own invoice.
    // Ownership is checked below once the matter is loaded.
    if (role !== 'admin' && role !== 'manager' && role !== 'client') {
      return res.status(403).json({ message: 'Forbidden: admin or manager required' });
    }
    const taskRef = db.collection('tasks').doc(req.params.taskId);
    const snap = await taskRef.get();
    if (!snap.exists) return res.status(404).json({ message: 'Matter not found' });
    const task = snap.data();
    if (role === 'professional' && !professionalCanSee(task, req.user.uid)) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    if (role === 'client' && !clientCanSeeMatter(req.user, task)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    let ledger = await taskRef.collection('payments').get();
    // #202: a pre-ledger matter shows its paid figure as an opening balance.
    if (ledger.empty && task.amountPaid > 0) {
      await ensureOpeningBalance(db, taskRef);
      ledger = await taskRef.collection('payments').get();
    }
    const rows = ledger.docs
      .map(paymentRow)
      .sort((a, b) => String(a.paidAt ?? '').localeCompare(String(b.paidAt ?? '')));

    // Running balance per row: what remained due immediately after that payment.
    const totalCost = task.totalCost ?? 0;
    let running = 0;
    const payments = rows.map((r) => {
      running += r.amount;
      const row = { ...r, dueAfter: Math.max(0, totalCost - running) };
      // #165: the client sees their OWN ledger, but never which staff member
      // recorded a payment — internal identities are masked for clients across
      // the portal (events, documents), and this is no exception.
      if (role === 'client') { delete row.recordedBy; delete row.recordedByName; }
      return row;
    });

    res.json({
      payments,
      totalCost,
      amountPaid: task.amountPaid ?? 0,
      amountDue: task.amountDue ?? Math.max(0, totalCost - (task.amountPaid ?? 0)),
      paymentStatus: task.paymentStatus ?? 'not_paid',
    });
  } catch (err) {
    logger.error({ err }, 'listPayments error:');
    res.status(500).json({ message: 'Failed to fetch payment history' });
  }
}

// POST /api/tasks/:taskId/payments — record one received payment.
export async function createPayment(req, res) {
  try {
    const { role, uid } = req.user;
    if (role !== 'admin' && role !== 'manager') {
      return res.status(403).json({ message: 'Forbidden: admin or manager required' });
    }
    const taskRef = db.collection('tasks').doc(req.params.taskId);
    const { amount, mode, paidAt, reference, notes } = req.body;
    const actorName = await actorDisplayName(db, uid);
    const paymentRef = taskRef.collection('payments').doc();

    const rolled = await commitLedgerChange(db, taskRef, { uid, role }, ({ rows, now }) => {
      const row = {
        amount, mode, paidAt: paidAt || now,
        reference: reference ?? null, notes: notes ?? null,
        recordedBy: uid ?? null, recordedByName: actorName, recordedAt: now,
      };
      rows.set(paymentRef.id, row);
      return {
        delta: amount,
        writes: (tx) => tx.set(paymentRef, row),
        // Keep the single-figure field meaningful: the latest mode is the one
        // shown in the matter header and reports.
        taskFields: { paymentMode: mode },
        exceeds: (left) => `This payment would exceed the total cost. ₹${Math.max(0, left)} remains due.`,
        event: (r) => ({
          type: 'PAYMENT_RECORDED',
          comment: `Payment received: ₹${amount} via ${mode}. ₹${r.amountDue} remaining of ₹${r.totalCost}.`,
        }),
        result: { id: paymentRef.id },
      };
    });

    // E21-S04: the amounts are the firm's OWN figures coming back, not client
    // PII — everything else is an id to re-fetch.
    emitWebhook(db, 'payment.recorded', {
      matterId: req.params.taskId, paymentId: paymentRef.id, amount, paymentStatus: rolled.paymentStatus,
    });

    res.status(201).json(rolled);
  } catch (err) {
    if (err instanceof LedgerError) return res.status(err.status).json(ledgerErrorBody(err));
    logger.error({ err }, 'createPayment error:');
    res.status(500).json({ message: 'Failed to record payment' });
  }
}

// PATCH /api/tasks/:taskId/payments/:paymentId — correct a recorded payment.
export async function patchPayment(req, res) {
  try {
    const { role, uid } = req.user;
    if (role !== 'admin' && role !== 'manager') {
      return res.status(403).json({ message: 'Forbidden: admin or manager required' });
    }
    const taskRef = db.collection('tasks').doc(req.params.taskId);
    const paymentRef = taskRef.collection('payments').doc(req.params.paymentId);
    const patch = {};
    for (const k of ['amount', 'mode', 'paidAt']) {
      if (k in req.body) patch[k] = req.body[k];
    }
    for (const k of ['reference', 'notes']) {
      if (k in req.body) patch[k] = req.body[k] || null;
    }

    const rolled = await commitLedgerChange(db, taskRef, { uid, role }, ({ rows }) => {
      const before = rows.get(paymentRef.id);
      if (!before) throw new LedgerError(404, 'Payment not found');
      rows.set(paymentRef.id, { ...before, ...patch });
      return {
        delta: 'amount' in patch ? patch.amount : 0,
        writes: (tx) => tx.set(paymentRef, patch, { merge: true }),
        exceeds: (left) => `This amount would exceed the total cost. ₹${Math.max(0, left)} is available.`,
        event: (r) => ({
          type: 'PAYMENT_UPDATED',
          comment: `Payment corrected: ₹${r.amountPaid} paid of ₹${r.totalCost} (${r.paymentStatus.replace('_', ' ')}).`,
        }),
      };
    });

    res.json({ success: true, ...rolled });
  } catch (err) {
    if (err instanceof LedgerError) return res.status(err.status).json(ledgerErrorBody(err));
    logger.error({ err }, 'patchPayment error:');
    res.status(500).json({ message: 'Failed to update payment' });
  }
}

// DELETE /api/tasks/:taskId/payments/:paymentId — remove a mistaken entry.
export async function deletePayment(req, res) {
  try {
    const { role, uid } = req.user;
    if (role !== 'admin' && role !== 'manager') {
      return res.status(403).json({ message: 'Forbidden: admin or manager required' });
    }
    const taskRef = db.collection('tasks').doc(req.params.taskId);
    const paymentRef = taskRef.collection('payments').doc(req.params.paymentId);

    const rolled = await commitLedgerChange(db, taskRef, { uid, role }, ({ rows }) => {
      const before = rows.get(paymentRef.id);
      if (!before) throw new LedgerError(404, 'Payment not found');
      rows.delete(paymentRef.id);
      const removed = before.amount ?? 0;
      return {
        writes: (tx) => tx.delete(paymentRef),
        exceeds: () => 'Removing this payment would leave the ledger above the total cost.',
        event: (r) => ({
          type: 'PAYMENT_DELETED',
          comment: `Payment of ₹${removed} removed. ₹${r.amountDue} remaining of ₹${r.totalCost}.`,
        }),
      };
    });

    res.json({ success: true, ...rolled });
  } catch (err) {
    if (err instanceof LedgerError) return res.status(err.status).json(ledgerErrorBody(err));
    logger.error({ err }, 'deletePayment error:');
    res.status(500).json({ message: 'Failed to delete payment' });
  }
}

// ─── PATCH /api/tasks/:taskId/payment ──────────────────────────────────────
// Edit a matter's payment details after creation (#78): the total cost, the mode
// and the description. #202: the amount paid is NOT editable here — it is the
// sum of the payment history, and the status and amount due follow from it. The
// schema rejects `amountPaid` / `paymentStatus` outright. Every edit is audited.
export async function updatePayment(req, res) {
  try {
    const { role, uid } = req.user;
    if (role !== 'admin' && role !== 'manager') {
      return res.status(403).json({ message: 'Forbidden: admin or manager required' });
    }
    const taskRef = db.collection('tasks').doc(req.params.taskId);

    const rolled = await commitLedgerChange(db, taskRef, { uid, role }, ({ task }) => {
      const totalCost = 'totalCost' in req.body ? req.body.totalCost : (task.totalCost ?? 0);
      const paymentMode = 'paymentMode' in req.body ? (req.body.paymentMode || null) : (task.paymentMode ?? null);
      // #147: preserved unless explicitly provided.
      const paymentDescription = 'paymentDescription' in req.body
        ? (req.body.paymentDescription || null)
        : (task.paymentDescription ?? null);
      // #220: Pay Now is on for every matter unless an admin/manager switches it
      // off here. Stored only when it changes, and audited in the same event.
      const payNow = 'onlinePaymentEnabled' in req.body ? req.body.onlinePaymentEnabled : undefined;
      const payNowChanged = payNow !== undefined && payNow !== (task.onlinePaymentEnabled !== false);
      return {
        totalCost,
        taskFields: { paymentMode, paymentDescription, ...(payNow !== undefined ? { onlinePaymentEnabled: payNow } : {}) },
        exceeds: () => 'The total cost cannot be less than the amount already paid. '
          + 'Correct or remove a payment in the payment history first.',
        event: (r) => ({
          type: 'PAYMENT_UPDATED',
          comment: `Payment updated: ₹${r.amountPaid} paid / ₹${r.totalCost} total (${r.paymentStatus.replace('_', ' ')})${paymentMode ? ` · ${paymentMode}` : ''}`
            + (payNowChanged ? ` · Pay Now ${payNow ? 'switched on' : 'switched off'} for the client` : ''),
        }),
        result: { paymentMode, paymentDescription, onlinePaymentEnabled: payNow ?? (task.onlinePaymentEnabled !== false) },
      };
    });

    res.json({ success: true, ...rolled });
  } catch (err) {
    if (err instanceof LedgerError) return res.status(err.status).json(ledgerErrorBody(err));
    logger.error({ err }, 'updatePayment error:');
    res.status(500).json({ message: 'Failed to update payment' });
  }
}

/**
 * #220 Pay Now: add a VERIFIED online payment to a matter's payment history.
 * Called only by services/orders.service.js once the gateway has confirmed the
 * money (signed return, signed webhook or a staff check) — never from a request.
 * Goes through `commitLedgerChange` like every other money change, so the
 * rollups, the overpayment check and the activity event are the same.
 *
 * Idempotent: the ledger row's id is derived from the order, so a second call
 * for the same order changes nothing and answers `{ already: true }`.
 * Throws an Error with `code` (e.g. PAYMENT_EXCEEDS_TOTAL) when the payment
 * cannot be added; the caller keeps the payment and tells staff.
 */
export async function creditOnlinePayment(taskId, { orderId, amount, mode, reference, payerUid }) {
  const taskRef = db.collection('tasks').doc(taskId);
  const paymentRef = taskRef.collection('payments').doc(`online-${orderId}`);
  try {
    const rolled = await commitLedgerChange(db, taskRef, { uid: payerUid ?? null, role: 'client' }, ({ rows, now }) => {
      if (rows.has(paymentRef.id)) throw new LedgerError(409, 'This payment is already in the payment history.', 'ALREADY_CREDITED');
      const row = {
        amount, mode, paidAt: now,
        reference: reference ?? null,
        notes: `Paid online by the client with Pay Now (order ${orderId}).`,
        recordedBy: null, recordedByName: 'Online payment', recordedAt: now,
        source: 'online_gateway', orderId,
      };
      rows.set(paymentRef.id, row);
      return {
        delta: amount,
        writes: (tx) => tx.set(paymentRef, row),
        taskFields: { paymentMode: mode },
        exceeds: (left) => `The online payment of ₹${amount} is more than the ₹${Math.max(0, left)} now due on the matter.`,
        event: (r) => ({
          type: 'PAYMENT_RECORDED',
          comment: `Paid online: ₹${amount} with Pay Now (order ${orderId}). ₹${r.amountDue} remaining of ₹${r.totalCost}.`,
        }),
      };
    });
    emitWebhook(db, 'payment.recorded', {
      matterId: taskId, paymentId: paymentRef.id, amount, paymentStatus: rolled.paymentStatus,
    });
    return { ...rolled, paymentId: paymentRef.id };
  } catch (err) {
    if (err instanceof LedgerError && err.code === 'ALREADY_CREDITED') return { already: true, paymentId: paymentRef.id };
    if (err instanceof LedgerError) throw Object.assign(new Error(err.message), { code: err.code ?? 'LEDGER_REFUSED' });
    throw err;
  }
}

// ─── PATCH /api/tasks/:taskId/steps/:stepId ────────────────────────────────
// stepId is the Firestore doc ID inside tasks/{taskId}/steps/{stepId}.
// Also supports updating the step inline if steps are stored as an array on the task doc.
export async function patchStep(req, res) {
  try {
    const { role } = req.user;
    if (role !== 'admin' && role !== 'manager') {
      return res.status(403).json({ message: 'Forbidden: admin or manager required' });
    }

    const { taskId, stepId } = req.params;
    const { isUrgent } = req.body; // shape validated by stepPatchSchema
    const owners = requestedStepOwners(req.body);

    // Try sub-collection approach first
    const stepRef = db.collection('tasks').doc(taskId).collection('steps').doc(stepId);
    const stepDoc = await stepRef.get();

    if (stepDoc.exists) {
      const prev = stepDoc.data();
      const prevOwners = Array.isArray(prev.assignedToUids) && prev.assignedToUids.length
        ? prev.assignedToUids
        : (prev.assignedTo ? [prev.assignedTo] : []);
      const now = new Date().toISOString();
      const update = { updatedAt: now };
      if (isUrgent !== undefined) update.isUrgent = isUrgent;
      // Assign/unassign this step. An empty list clears it (back to the shared/
      // unassigned pool). Surfaced in the My Tasks worklist.
      // #192 (reopened 2026-11-18): the matter screen could only pick ONE owner -
      // a single dropdown whose every change collapsed the list to that person -
      // so a step shared by two people lost one of them the moment anyone touched
      // it, and that person could no longer complete it. `assignedToUids` now
      // sets the whole list; `assignedTo` stays the first entry so My Tasks
      // routing, the matters filter and the steps/assignedTo index keep working.
      // The list is always rewritten, never merged, so a removed person loses
      // access instead of keeping it through a stale entry.
      const added = owners ? owners.filter((u) => !prevOwners.includes(u)) : [];
      const reassigning = owners !== undefined
        && (owners.length !== prevOwners.length || added.length > 0 || owners[0] !== prevOwners[0]);
      if (owners !== undefined) {
        await assertStaffOwners(db, added, { staffRoles: STAFF_ROLES });
        update.assignedTo = owners[0] ?? null;
        update.assignedToUids = owners;
      }

      const batch = db.batch();
      batch.set(stepRef, update, { merge: true });

      // Record reassignment in the activity thread (E03-S02, direct model). The
      // change takes effect immediately — no acceptance needed — but is audited so
      // everyone can see who routed the step to whom.
      if (reassigning) {
        const names = await resolveUserNames([...prevOwners, ...owners]);
        const list = (uids) => uids.map((u) => names[u] ?? 'User').join(', ');
        const comment = owners.length
          ? `Reassigned to ${list(owners)}${prevOwners.length ? ` (from ${list(prevOwners)})` : ''}`
          : `Unassigned${prevOwners.length ? ` (was ${list(prevOwners)})` : ''}`;
        batch.set(db.collection('tasks').doc(taskId).collection('events').doc(), {
          type: 'STEP_REASSIGNED',
          fromStep: prev.stepNumber ?? parseInt(stepId, 10),
          toStep: prev.stepNumber ?? parseInt(stepId, 10),
          comment,
          byUid: req.user.uid ?? null,
          byRole: req.user.role ?? null,
          at: now,
        });
      }
      await batch.commit();

      // Notify each person newly given the step (E07-S01) — not the ones who
      // already had it, and not the person making the change.
      const toTell = added.filter((u) => u !== req.user.uid);
      if (toTell.length) {
        const t = (await db.collection('tasks').doc(taskId).get()).data() ?? {};
        await Promise.all(toTell.map((recipientUid) => notify({
          recipientUid, actorUid: req.user.uid, type: 'info',
          title: 'Step assigned to you',
          message: `${t.clientName ?? ''} · ${t.serviceName ?? t.workflowType ?? ''}: ${prev.title ?? `Step ${prev.stepNumber}`}`,
          taskId,
        })));
      }

      return res.json({ success: true });
    }

    // Fallback: steps stored as array on task doc — update by stepNumber
    const taskRef = db.collection('tasks').doc(taskId);
    const taskDoc = await taskRef.get();
    if (!taskDoc.exists) return res.status(404).json({ message: 'Task not found' });

    const data = taskDoc.data();
    const steps = data.steps ?? [];
    const stepNumber = parseInt(stepId, 10);
    const idx = steps.findIndex((s) => s.stepNumber === stepNumber);
    if (idx === -1) return res.status(404).json({ message: 'Step not found' });

    if (isUrgent !== undefined) {
      steps[idx] = { ...steps[idx], isUrgent };
    }
    await taskRef.update({ steps, updatedAt: new Date().toISOString() });
    res.json({ success: true });
  } catch (err) {
    if (err && err.status) return res.status(err.status).json({ message: err.message });
    logger.error({ err: err }, 'patchStep error:');
    res.status(500).json({ message: 'Failed to update step' });
  }
}

// ─── POST /api/tasks/:taskId/transition ────────────────────────────────────
// Backend-AUTHORITATIVE step execution. The client sends an INTENT (an event);
// the backend rebuilds the workflow machine from the task's PINNED definition,
// resumes it at the task's current step, applies the event under the engine's
// guards (payment gates etc.), and persists the resulting state. Invalid moves
// are rejected. Body: { event: { type, ... } }.
/**
 * SEC F-01 (ported from Ambyflow, 2026-11-04): a matter's payment status as the
 * LEDGER has it — the sum of `tasks/{id}/payments` against the total cost, by the
 * same rule every ledger write uses (`deriveRollup`). A matter from before the
 * ledger has no rows; its recorded `amountPaid` is its opening balance, exactly as
 * `openingBalanceRow` treats it. Never reads a status anyone typed.
 */
async function ledgerPaymentStatus(taskRef, task) {
  const ledger = await taskRef.collection('payments').get();
  const paid = ledger.empty
    ? (Number(task?.amountPaid ?? 0) || 0)
    : sumLedger(ledger.docs.map((d) => d.data()));
  return deriveRollup(task?.totalCost ?? 0, paid).paymentStatus;
}

/** #294: the events that move a matter forward off its current task. */
const FILING_DATE_GATED_EVENTS = new Set(['COMPLETE_STEP', 'BRANCH_DECISION', 'GOVT_APPROVE', 'CLIENT_APPROVE']);

/**
 * #294: 'GSTR-1' | 'GSTR-3B' when `stepNumber` is that filing task of a GST
 * return matter and no filing date is saved on it, else null. Steps are read
 * only for a GST return matter, and matched in the service's authored order —
 * exactly as the tags and the sheet match them.
 */
async function gstFilingDateMissing(taskRef, task, compiled, stepNumber) {
  // Any recurring matter (GST or another service, LT #398–#402).
  const family = familyOfTask(task, await recurringFamilies());
  if (!family) return null;
  const stepDocs = (await taskRef.collection('steps').get()).docs.map((d) => d.data());
  const steps = withAuthoredOrder(stepDocs, compiled?.definition?.steps);
  return recurringFilingDateMissing({ task, steps, stepNumber, family });
}

export async function transitionTask(req, res) {
  try {
    const { role, uid } = req.user;
    const { taskId } = req.params;
    const { event } = req.body;

    const taskRef = db.collection('tasks').doc(taskId);
    const taskSnap = await taskRef.get();
    if (!taskSnap.exists) return res.status(404).json({ message: 'Task not found' });
    const task = taskSnap.data();

    // ── #89: a stopped/terminal matter can't be advanced by anyone ───────────
    // When an admin STOPS a workflow it becomes `cancelled`. Previously any staff
    // member could still fire a step event (e.g. a manager completing a step),
    // which silently re-activated the matter — bypassing the admin-only restart.
    // Terminal matters are frozen: the ONLY way to reactivate a cancelled matter
    // is the admin-only restart endpoint (`restartTask`). completed/rejected/
    // archived are likewise not advanceable.
    if (['cancelled', 'rejected', 'archived', 'completed'].includes(task.status)) {
      return res.status(409).json({
        message: task.status === 'cancelled'
          ? 'This matter was stopped. Only an admin can restart it.'
          : `This matter is ${task.status} and cannot be advanced.`,
        code: 'MATTER_NOT_ACTIVE',
      });
    }

    // Authorization: admin/manager always; team_member if assigned the MATTER or
    // the CURRENT ACTIVE STEP; clients only their own client-facing approval events.
    // Step-level assignment matters for steps a team member owns without being the
    // matter owner — e.g. Government Approval / Name Approval tasks routed to them
    // via phase pre-assignment or per-step assignment (GitHub #44).
    const isStaff = role === 'admin' || role === 'manager';
    let isAssignedTeam = role === 'team_member' && task.assignedTo === uid;
    if (role === 'team_member' && !isAssignedTeam) {
      const activeSnap = await taskRef.collection('steps')
        .where('status', '==', 'active').limit(1).get();
      if (!activeSnap.empty) {
        // #192: a step may carry several assignees; any of them owns it.
        const sd = activeSnap.docs[0].data();
        const owners = Array.isArray(sd.assignedToUids) && sd.assignedToUids.length
          ? sd.assignedToUids
          : (sd.assignedTo ? [sd.assignedTo] : []);
        if (owners.includes(uid)) isAssignedTeam = true; // owns the active step → may advance it
      }
    }
    // Loaded before authorization: whether the CLIENT may act depends on how the
    // current step was authored (#204). Pinned per task and cached per version.
    const compiled = await getCompiledById(task.workflowDefinitionId);
    if (!compiled) return res.status(409).json({ message: 'Workflow definition unavailable' });

    const activeStepSnap = await taskRef.collection('steps')
      .where('status', '==', 'active').limit(1).get();
    const activeStepData = activeStepSnap.empty ? null : activeStepSnap.docs[0].data();

    // #204: "Who does this? → The client" on a plain or "Split into options"
    // step. The client used to see the step with no way to act, and the team got
    // the button instead. The live assignment wins (staff may have reassigned the
    // step away from the client); an unmaterialised step falls back to the
    // authored owner. Hidden, admin-approval and payment steps are never the
    // client's to complete, whoever they are assigned to.
    const currentDef = compiled.definition.steps.find((s) => s.stepNumber === task.currentStepNumber) ?? null;
    const activeOwners = Array.isArray(activeStepData?.assignedToUids) && activeStepData.assignedToUids.length
      ? activeStepData.assignedToUids
      : (activeStepData?.assignedTo ? [activeStepData.assignedTo] : []);
    const clientOwnsStep = Boolean(currentDef)
      && currentDef.type !== 'payment_gate'
      && currentDef.clientVisible !== false
      && activeStepData?.assignedRole !== 'admin'
      && (activeStepData ? activeOwners.includes(task.clientUid) : deriveOwnerType(currentDef) === 'client');
    // REWORK is excluded: it is a reviewer rejecting the step, not the owner doing it.
    const CLIENT_STEP_EVENTS = new Set(['COMPLETE_STEP', 'BRANCH_DECISION']);
    const isClientStepEvent = clientOwnsStep && CLIENT_STEP_EVENTS.has(event?.type);

    // #166: an additional client login approves/rejects exactly as the primary.
    const isOwnerClient = role === 'client' && task.clientUid === clientScopeUid(req.user);
    const clientEvents = new Set(['CLIENT_APPROVE', 'CLIENT_REJECT']);
    const clientMayAct = isOwnerClient && (clientEvents.has(event?.type) || isClientStepEvent);
    if (!isStaff && !isAssignedTeam && !clientMayAct) {
      return res.status(403).json({ message: 'Not allowed to advance this task' });
    }

    // ── #90: ADMIN-APPROVAL steps are admin-only ─────────────────────────────
    // A step whose active assignee role is `admin` requires admin approval: it is
    // client-hidden (see projectTaskForClient) and ONLY an admin may approve /
    // complete it. Managers may view but not act; a client cannot act even via the
    // client-approve path. This gate covers ALL step-advancing events (client +
    // completion) before any other allowance below.
    const isAdminApprovalStep = activeStepData?.assignedRole === 'admin';
    const ADVANCING_EVENTS = new Set([
      'CLIENT_APPROVE', 'CLIENT_REJECT', 'COMPLETE_STEP', 'GOVT_APPROVE', 'GOVT_REJECT',
      'BRANCH_DECISION', 'REWORK',
    ]);
    if (isAdminApprovalStep && ADVANCING_EVENTS.has(event?.type) && role !== 'admin') {
      return res.status(403).json({
        message: 'This step requires admin approval. Only an admin can approve or complete it.',
        code: 'ADMIN_APPROVAL_REQUIRED',
      });
    }

    // ── #294 (firm, 28 Nov): no GSTR-1 / GSTR-3B filing task is completed ────
    // without its filing date. Staff save it with "Add Filing Date" (PUT
    // …/filed-on) first; completing the task is refused until then.
    if (FILING_DATE_GATED_EVENTS.has(event?.type) && activeStepData) {
      const form = await gstFilingDateMissing(taskRef, task, compiled, activeStepData.stepNumber);
      if (form) {
        return res.status(409).json({
          message: `Add the ${form} filing date before completing this task.`,
          code: 'FILING_DATE_REQUIRED',
        });
      }
    }
    // Story 48.9 (LT #398, 12 Dec): a task's required values (filing dates, PR
    // numbers …) are entered before it is completed — any service, any matter.
    if (FILING_DATE_GATED_EVENTS.has(event?.type) && activeStepData) {
      const activeDef = compiled.definition.steps.find((s) => s.stepNumber === activeStepData.stepNumber);
      const missing = missingRecordedValues(activeDef, activeStepData);
      if (missing.length) {
        return res.status(409).json({
          message: `Enter ${missing.join(', ')} before completing this task.`,
          code: 'VALUES_REQUIRED',
        });
      }
    }

    // Override-on-behalf-of-client: admin/manager may advance a CLIENT-owned step
    // (approve / request changes) when the client can't act themselves (e.g. they
    // approved over the phone/email). Only admin & manager — a team member cannot
    // act on the client's behalf. Flagged so the audit log records it as an
    // override (who did it, on behalf of the client), not as the client acting.
    // #204: completing a client-assigned step is the same kind of override.
    const actsForClient = clientEvents.has(event?.type) || isClientStepEvent;
    const isClientOverride = actsForClient && (role === 'admin' || role === 'manager');
    if (actsForClient && role === 'team_member') {
      return res.status(403).json({ message: 'A team member cannot act on the client’s behalf — ask an admin or manager to override.' });
    }

    // ── #74: overriding the payment gate is ADMIN-ONLY ───────────────────────
    // Only an admin may bypass the payment restriction to start/advance a matter
    // that isn't fully paid. Managers, team members and clients cannot — despite
    // the event otherwise being an ordinary staff advance.
    if (event?.type === 'ADMIN_OVERRIDE_PAYMENT' && role !== 'admin') {
      return res.status(403).json({ message: 'Only an admin can override the payment restriction.' });
    }

    // ── SEC F-01: RECORD_PAYMENT is admin/manager-only and ledger-driven ─────
    // The payment ledger routes are admin/manager-only, but this event was open
    // to any team member on the matter AND carried the status to store
    // (`newStatus`), so one request could mark an unpaid matter fully paid with
    // no ledger entry. Now only the roles that may write the ledger may fire it,
    // and the caller's `newStatus` is discarded: the event means "re-evaluate the
    // gate against the payment history", with the status derived from the ledger.
    let engineEvent = event;
    let ledgerStatus = null;
    if (event?.type === 'RECORD_PAYMENT') {
      if (role !== 'admin' && role !== 'manager') {
        return res.status(403).json({
          message: 'Only an admin or manager can confirm a payment.',
          code: 'PAYMENT_ROLE_REQUIRED',
        });
      }
      ledgerStatus = await ledgerPaymentStatus(taskRef, task);
      engineEvent = { ...event, newStatus: ledgerStatus };
    }

    // ── #49: restrict step COMPLETION to the assigned user ───────────────────
    // A step's work-advancing events may only be fired by the active step's
    // assignee. A manager's power over someone else's step is limited to REASSIGN
    // (a separate endpoint) — they cannot complete it. ADMIN keeps an explicit,
    // audited override (the issue's chosen exception). Payment + client events are
    // governed by their own rules above, so they're excluded here.
    const COMPLETION_EVENTS = new Set([
      'COMPLETE_STEP', 'GOVT_APPROVE', 'GOVT_REJECT', 'BRANCH_DECISION',
      'REWORK', // #56: the form-check owner decides approve vs. reject
    ]);
    let isAdminCompletionOverride = false;
    // A client-assigned step's own rules were applied above: the client acts as
    // itself (an additional login has a different uid from the assignee), and
    // admin/manager act as an on-behalf-of-client override.
    if (COMPLETION_EVENTS.has(event?.type) && !isClientStepEvent) {
      const activeStep = activeStepData;
      const stepAssignee = activeStep?.assignedTo ?? null;
      // #192: a step may be assigned to SEVERAL people, and any one of them may
      // complete it (first to finish moves the workflow on — the model chosen for
      // this feature). The list falls back to the single field for steps created
      // before it existed, so the rule is unchanged for them.
      const stepAssignees = Array.isArray(activeStep?.assignedToUids) && activeStep.assignedToUids.length
        ? activeStep.assignedToUids
        : (stepAssignee != null ? [stepAssignee] : []);
      const isAssignee = stepAssignees.includes(uid);
      if (!isAssignee) {
        if (role === 'admin') {
          isAdminCompletionOverride = true; // allowed, but flagged + audited below
        } else if (stepAssignee != null) {
          // Manager or a non-assignee team member trying to complete another's step.
          return res.status(403).json({
            message: 'Only the assigned user can complete this step. Reassign it to yourself (or someone else) first.',
            code: 'NOT_STEP_ASSIGNEE',
          });
        }
        // stepAssignee == null (unassigned) → fall through: existing role checks
        // above already decided whether this actor may act on an unassigned step.
      }
    }

    // Recompile the PINNED definition (loaded above) with initial = current step
    // so we resume exactly where we are.
    const resumed = compileDefinition({ ...compiled.definition, initialStep: task.currentStepNumber });

    const context = {
      taskId,
      clientUid: task.clientUid,
      workflowType: task.workflowDefinitionId,
      paymentStatus: ledgerStatus ?? task.paymentStatus ?? 'not_paid',
      currentStepNumber: task.currentStepNumber,
      completedSteps: [],
      activeParallelGroup: null,
      branchDecision: null,
      iterationCount: {},
      adminOverride: task.adminOverride === true,
    };

    const actor = createActor(resumed, { input: context });
    actor.start();
    const before = String(actor.getSnapshot().value);
    actor.send(engineEvent); // SEC F-01: carries the ledger-derived status
    const snap = actor.getSnapshot();
    const after = String(snap.value);
    actor.stop();

    // SEC F-01: the payment history does not satisfy this gate. Say so plainly
    // and change nothing.
    if (event?.type === 'RECORD_PAYMENT' && currentDef?.type === 'payment_gate'
      && snap.context.currentStepNumber === task.currentStepNumber && snap.status !== 'done') {
      return res.status(409).json({
        message: currentDef.gate?.requires === 'part_paid'
          ? 'No payment has been recorded for this matter yet. Record the payment under Payments, then try again.'
          : 'This matter is not fully paid yet. Record the remaining payment under Payments, then try again.',
        code: 'PAYMENT_NOT_RECORDED',
      });
    }

    // No state change AND not a payment event that mutated context → invalid move.
    const ctxChanged =
      snap.context.currentStepNumber !== task.currentStepNumber ||
      snap.context.paymentStatus !== context.paymentStatus ||
      snap.context.adminOverride !== context.adminOverride;
    // #214: a move the service itself sends BACK TO THIS STEP ("Request changes"
    // looping to the same approval step) changes nothing in the machine either,
    // but it is a deliberate move, not an invalid one. It is recorded like any
    // other: the comment on the step, the event in the activity.
    const declaredStay = isDeclaredStay(compiled.definition.steps, task.currentStepNumber, event?.type);
    if (before === after && !ctxChanged && !declaredStay) {
      return res.status(400).json({ message: `Event '${event?.type}' is not valid in step ${task.currentStepNumber}` });
    }

    const newStep = snap.context.currentStepNumber;
    const isComplete = after === 'completed' || snap.status === 'done';

    const now = new Date().toISOString();
    // #122: a step comment may be RICH TEXT (pasted tables/formatting). Sanitise
    // on the server — never trust HTML from a browser — so every render site can
    // display it safely without re-sanitising.
    const rawComment = (event?.remark || event?.reason || '').toString();
    // #194: as above — cap checked before truncation so nothing is silently cut.
    // #194 (reopened): stored whole or refused with a reason — never cut.
    const preparedComment = prepareRichText(rawComment, { what: 'comment' });
    if (!preparedComment.ok) {
      return res.status(preparedComment.status).json({ message: preparedComment.message, code: preparedComment.code });
    }
    // #122 follow-up: keep only image references to THIS matter's images (and,
    // for a client author, only images they can already see).
    const { html: cleanComment, ids: commentImageIds } = await resolveCommentImages(
      db, taskId, preparedComment.html, { role, uid },
    );
    // Empty once stripped (e.g. a lone <script>) counts as no comment.
    const comment = richTextToPlain(cleanComment) ? cleanComment : null;

    // ── Due-date stamping (E13-S02) ──
    // ETAs come from the pinned definition (already loaded as `compiled`).
    const etaStepDefs = materialisableSteps(compiled.definition.steps);
    const etaByNum = new Map(etaStepDefs.map((s) => [s.stepNumber, etaDaysOf(s)]));
    // E35: same resolver as creation, so ONE place decides every step's dueAt.
    const transitionStatutory = makeStatutoryResolver(await getOverrides(db));
    // Re-project the matter's completion from the step we're landing on.
    const matterDueAt = isComplete ? null : projectMatterDueAt(etaStepDefs, newStep, now);

    // Persist task-level state.
    const taskUpdate = {
      currentStepNumber: newStep,
      paymentStatus: snap.context.paymentStatus,
      adminOverride: snap.context.adminOverride,
      status: isComplete ? 'completed' : 'active',
      matterDueAt,
      updatedAt: now,
    };

    // Update step statuses: mark the step we LEFT as completed (on a forward move),
    // and the step we landed on as active. Done in a batch with the task update.
    const batch = db.batch();
    batch.set(taskRef, taskUpdate, { merge: true });

    // #140/#117/#55: direction and "between" are measured in the definition's
    // AUTHORED order — step identity numbers are NOT flow-ordered (a forward move
    // can land on a LOWER number, e.g. …39 → 4). Comparing numbers misread such
    // moves as REWORK and reset the completed step to 'pending' (#140).
    const authoredNums = compiled.definition.steps.map((s) => s.stepNumber);
    const authFromIdx = authoredNums.indexOf(task.currentStepNumber);
    const authToIdx = authoredNums.indexOf(newStep);
    const authOrdered = authFromIdx !== -1 && authToIdx !== -1;
    const isForwardMove = authOrdered
      ? authToIdx > authFromIdx
      : newStep > task.currentStepNumber; // defensive fallback (legacy data)

    if (newStep !== task.currentStepNumber) {
      const leftRef = taskRef.collection('steps').doc(String(task.currentStepNumber));
      // #56: a backward move (REWORK / reject) does NOT complete the rejected step
      // — it goes back to `pending` to be redone; the prior step reactivates below.
      const isBackward = !isForwardMove;
      if (isBackward) {
        batch.set(leftRef, {
          status: 'pending',
          ...(comment ? { remark: comment } : {}),
        }, { merge: true });
      } else {
        // onTime (E13-S02): compare completion to the step's stored due date (if any).
        const leftSnap = await leftRef.get();
        const leftDueAt = leftSnap.exists ? leftSnap.data().dueAt : null;
        const onTime = leftDueAt ? (new Date(now).getTime() <= new Date(leftDueAt).getTime()) : null;
        batch.set(leftRef, {
          status: 'completed',
          completedBy: uid ?? null,
          completedAt: now,
          ...(onTime != null ? { onTime } : {}),
          ...(comment ? { remark: comment } : {}),
        }, { merge: true });
      }
    } else if (comment) {
      // No step change (e.g. payment/override) — still record the comment on the step.
      const sameRef = taskRef.collection('steps').doc(String(task.currentStepNumber));
      batch.set(sameRef, { remark: comment }, { merge: true });
    }
    if (!isComplete) {
      const nextRef = taskRef.collection('steps').doc(String(newStep));
      // Start the new active step's clock (only on an actual step change, so a
      // payment/override that stays on the same step doesn't reset its due date).
      const startedNew = newStep !== task.currentStepNumber
        ? {
          startedAt: now,
          // Resolved from `etaStepDefs`, which is in scope above — a dueRule
          // wins where it resolves, otherwise the duration ETA as before.
          dueAt: resolveStepDueAt(
            etaStepDefs.find((st) => st.stepNumber === newStep)
              ?? { typicalDurationDays: etaByNum.get(newStep) ?? null },
            {
              nowIso: now,
              matterStart: task.createdAt ?? now,
              anchorDate: task.anchorDate ?? null,
              resolveStatutory: (key) => transitionStatutory(key, { anchorDate: task.anchorDate ?? null, month: task.filingPeriod?.month }),
            },
          ),
        }
        : {};
      batch.set(nextRef, { status: 'active', ...startedNew }, { merge: true });
    } else if (newStep === task.currentStepNumber) {
      // #144: completing an AUTHORED final step (e.g. "Final Incorporation Master
      // Sheet update") terminates the machine WITHOUT changing currentStepNumber
      // — step_44 targets the `completed` state directly, so no setStep runs and
      // the "step we left" branch above never fires. Close the step explicitly,
      // otherwise it would sit `active` forever on a finished matter (the very
      // symptom #141 fixed for the client projection).
      const finalRef = taskRef.collection('steps').doc(String(newStep));
      const finalSnap = await finalRef.get();
      const finalDueAt = finalSnap.exists ? finalSnap.data().dueAt : null;
      const onTime = finalDueAt ? (new Date(now).getTime() <= new Date(finalDueAt).getTime()) : null;
      batch.set(finalRef, {
        status: 'completed',
        completedBy: uid ?? null,
        completedAt: now,
        ...(onTime != null ? { onTime } : {}),
        ...(comment ? { remark: comment } : {}),
      }, { merge: true });
    }

    // Forward JUMP over intermediate steps. Two reasons a step can be bypassed:
    //  - a payment GATE that auto-passed because payment was already satisfied →
    //    it was effectively completed, not skipped (it just didn't need action);
    //  - a conditional branch step that doesn't apply on this path (e.g. the
    //    resubmission steps 14–19 when Govt approves at 13) → genuinely skipped.
    //
    // #117/#55: "between" is measured in the definition's AUTHORED order (the
    // editor's sequence), NOT the numeric stepNumber range. Steps inserted later
    // in the editor keep high identity numbers, so the flow can legitimately jump
    // e.g. 3 → 37 with steps 4–36 still AHEAD in the flow. The old numeric sweep
    // treated everything in 4..36 as bypassed — wrongly auto-completing the
    // "Full Payment Received" gate (#117) and mass-skipping upcoming steps. Only
    // the steps the flow actually passed over — those sitting between the departed
    // and the landed step in authored order — are swept.
    const fromStep = task.currentStepNumber;
    {
      // Fall back to the legacy numeric range only if either step is missing from
      // the pinned definition (shouldn't happen; defensive for legacy data).
      const betweenNums = authOrdered
        ? (authToIdx > authFromIdx + 1 ? authoredNums.slice(authFromIdx + 1, authToIdx) : [])
        : (newStep > fromStep + 1
            ? authoredNums.filter((n) => n > fromStep && n < newStep)
            : []);
      if (betweenNums.length) {
        const typeByNum = new Map(compiled.definition.steps.map((s) => [s.stepNumber, s.type]));
        const docs = await Promise.all(
          betweenNums.map((n) => taskRef.collection('steps').doc(String(n)).get()),
        );
        docs.forEach((d) => {
          if (!d.exists || d.data().status !== 'pending') return;
          const isGate = typeByNum.get(d.data().stepNumber) === 'payment_gate';
          batch.set(d.ref, isGate
            ? { status: 'completed', completedAt: now }
            : { status: 'skipped' }, { merge: true });
        });
      }
    }

    // The step we're ARRIVING at — used to decide whether a comment is a
    // client-facing hand-off note (#115/#105) and for ETA stamping below.
    const arrivingDef = compiled.definition.steps.find((s) => s.stepNumber === newStep) ?? null;

    // Append to the task's event history (audit trail of who did what, when).
    // #115: staff comments are INTERNAL by default — the client only sees this
    // note if it was explicitly marked "Visible to client". Two exceptions where
    // sharing IS the intent, so the default flips to visible:
    //   • the client's own comment (inherently theirs), and
    //   • a HAND-OFF comment: the move lands on a client-owned step, so the note
    //     is what the client must read before acting (#105's info box). Staff can
    //     still force it internal by sending commentClientVisible: false.
    const commentClientVisible = role === 'client'
      ? true
      : (event?.commentClientVisible === true
          || (event?.commentClientVisible !== false && deriveOwnerType(arrivingDef ?? {}) === 'client'));
    const eventRef = taskRef.collection('events').doc();
    batch.set(eventRef, {
      type: event?.type,
      branch: event?.branch ?? null,
      fromStep: task.currentStepNumber,
      toStep: newStep,
      comment,
      commentClientVisible,
      byUid: uid ?? null,
      byRole: role ?? null,
      // Records that staff advanced a client-owned step on the client's behalf, so
      // the activity trail reads "Admin approved on behalf of the client".
      onBehalfOfClient: isClientOverride || false,
      // #49: an admin completed a step assigned to someone else (audited override).
      adminCompletionOverride: isAdminCompletionOverride || false,
      at: now,
    });

    await batch.commit();
    // #122 follow-up: a comment shared with the client shares its images too.
    // (`comment` and `commentClientVisible` are both declared above.)
    if (comment && commentClientVisible) {
      try { await shareCommentImages(db, taskId, commentImageIds); }
      catch (e) { logger.warn({ err: e, taskId }, 'transitionTask: sharing comment images failed'); }
    }
    // #189; #215: with the service as it is now, so records of steps deleted from
    // it since this matter began are dropped, not counted.
    await refreshCompletedStepCount(taskRef, compiled.definition.steps);

    // Resolve stale notifications (#100). Notifications are keyed to the step the
    // ball ARRIVES at (the step the recipient must act on). On any FORWARD move we
    // must clear the alerts of EVERY vacated step up to the one we're landing on —
    // not just the single departed step — because a payment-gate auto-pass, a
    // branch skip, or any multi-step jump would otherwise orphan the skipped
    // steps' alerts forever. On a BACKWARD move (REWORK re-entry) clear any alert
    // for a step at/after where we land (its forward alert is now stale).
    // Completion clears everything. Runs before we create fresh notifications.
    // #131: when the MATTER completes, collapse superseded document versions into
    // Version History (keep the latest approved per scope). Until then every
    // version stays visible in the main list. Best-effort — never blocks the move.
    if (isComplete) {
      try { await finalizeMatterDocuments(taskId); }
      catch (e) { logger.warn({ err: e?.message }, 'transitionTask: document finalisation failed'); }
    }

    // E21-S04: fire-and-forget, AFTER the transition has committed. A firm's
    // slow endpoint must never delay the person who clicked the button, and a
    // webhook failure must never fail their action.
    if (newStep !== task.currentStepNumber) {
      emitWebhook(db, 'matter.step_entered', { matterId: taskId, stepNumber: newStep });
    }
    if (isComplete && task.status !== 'completed') {
      emitWebhook(db, 'matter.completed', { matterId: taskId });
    }

    try {
      if (isComplete) {
        await resolveNotificationsForTask(taskId);
      } else if (isForwardMove && newStep !== task.currentStepNumber) {
        // Forward: clear every step strictly before the arrival step — in
        // AUTHORED order (#140), since identity numbers aren't flow-ordered.
        await resolveNotificationsForTask(taskId, authOrdered
          ? { stepNumberIn: authoredNums.slice(0, authToIdx) }
          : { stepNumberLte: newStep - 1 });
      } else if (!isForwardMove && newStep !== task.currentStepNumber) {
        // Backward (REWORK): clear stale alerts for the step we left and anything
        // after the step we return to, then the fresh notification below re-arms
        // the returned-to step.
        await resolveNotificationsForTask(taskId, { stepNumber: task.currentStepNumber });
      }
    } catch (e) {
      logger.warn({ err: e?.message }, 'transitionTask: notification resolution failed');
    }

    // ── Notifications (E07-S01): tell whoever the ball moves to. ──
    try {
      const ctx = `${task.clientName ?? ''} · ${task.serviceName ?? task.workflowType ?? ''}`;
      if (isComplete) {
        // Matter finished — congratulate the client + tell the matter owner.
        // #310: the CLIENT's completion email also carries the firm's editable
        // "Explore more services" block (Settings → Email Templates). Null when
        // it is switched off or empty, and the email is then exactly as before.
        // The owner's internal notice never carries it.
        const completionAppendix = await completionMarketingBlock();
        await notify({ recipientUid: task.clientUid, actorUid: uid, type: 'success',
          title: 'Your service is complete', message: ctx, taskId, emailAppendix: completionAppendix });
        await notify({ recipientUid: task.assignedTo, actorUid: uid, type: 'success',
          title: 'Matter completed', message: ctx, taskId });
      } else if (newStep !== task.currentStepNumber) {
        const newDef = etaStepDefs.find((s) => s.stepNumber === newStep);
        const owner = deriveOwnerType(newDef);
        if (owner === 'client') {
          // The ball is now with the client — prompt them to act. #106: the
          // operations team can customise this prompt per step in the workflow
          // editor (clientPromptTitle / clientPromptMessage); fall back to the
          // generic auto-generated text when unset.
          const promptTitle = (newDef?.clientPromptTitle ?? '').trim() || 'Action needed on your service';
          // #103: the client-facing prompt names the step by its CLIENT title.
          const promptMessage = (newDef?.clientPromptMessage ?? '').trim()
            || `${ctx}: ${newDef?.clientTitle || newDef?.title || `Step ${newStep}`}`;
          await notify({ recipientUid: task.clientUid, actorUid: uid, type: 'info',
            title: promptTitle, message: promptMessage, taskId, stepNumber: newStep });
        } else {
          // Internal step — notify its assignees (pre-assigned or matter owner).
          const nextStepSnap = await taskRef.collection('steps').doc(String(newStep)).get();
          // #53: client-approval → explicit "proceed" copy.
          // #56: REWORK (form-check reject) → tell the prior-step owner correction
          // is required so they can rectify and resubmit for approval.
          const clientApproved = event?.type === 'CLIENT_APPROVE';
          const isRework = event?.type === 'REWORK';
          let title = 'Step ready for you';
          let message = `${ctx}: ${newDef?.title ?? `Step ${newStep}`}`;
          if (clientApproved) {
            title = 'Client approval received';
            message = `Client approval has been received for ${ctx}. Please proceed with the next step: ${newDef?.title ?? `Step ${newStep}`}.`;
          } else if (isRework) {
            title = 'Correction required';
            message = `Correction required for ${ctx}: ${newDef?.title ?? `Step ${newStep}`}.${comment ? ` Note: ${richTextToPlain(comment)}` : ''} Please review, rectify and resubmit for approval.`;
          }
          // #293: every assignee of a shared step (#192), not only the primary;
          // the matter owner when nobody holds it — as before.
          await announceStepAssignment(db, {
            taskId, task, stepNumber: newStep,
            step: nextStepSnap.exists ? nextStepSnap.data() : null,
            actorUid: uid, type: isRework ? 'warning' : 'info', title, message,
          }, assignmentNoticeDeps);
        }
        // If the CLIENT just acted, also let the matter owner know they responded.
        if (role === 'client') {
          await notify({ recipientUid: task.assignedTo, actorUid: uid, type: 'info',
            title: 'Client responded', message: ctx, taskId });
        }
      }

      // #99: close the "Action needed" loop — when a step that was PENDING ON THE
      // CLIENT completes (they acted, OR staff completed it on their behalf via
      // override), send the client a confirmation that their action landed. Gated
      // strictly on the DEPARTED step being client-owned, so internal→internal
      // completions never spam the client. Fire-and-forget like every notify.
      const departedDef = etaStepDefs.find((s) => s.stepNumber === task.currentStepNumber);
      const departedWasClientStep = departedDef && deriveOwnerType(departedDef) === 'client';
      // #140: forward is measured in authored order, not by identity number.
      const advancedForward = !isComplete && isForwardMove && newStep !== task.currentStepNumber;
      if ((departedWasClientStep && (advancedForward || isComplete)) && task.clientUid) {
        const stepTitle = departedDef?.title ?? `Step ${task.currentStepNumber}`;
        const confirmMsg = role === 'client'
          ? `Thanks — your action on “${stepTitle}” has been received. We'll take it from here.`
          : `“${stepTitle}” has been completed on your matter. No further action is needed from you on this step.`;
        // Use createNotification DIRECTLY (not notify()) so it is NOT suppressed
        // when the client is the actor — the confirmation is FOR the client even
        // when they completed the step themselves.
        await createNotification({ recipientUid: task.clientUid, type: 'success',
          title: 'Action received', message: confirmMsg, taskId, stepNumber: task.currentStepNumber })
          .catch((e) => logger.warn({ err: e?.message }, '#99 client confirmation notify failed'));
      }

      // #60: declarative step EFFECTS. When the step we just acted on carries
      // NOTIFY_CLIENT_RESUBMISSION (e.g. "Resubmission Received from Department"),
      // notify the client that a resubmission requirement has been raised. The
      // notification path now also sends an EMAIL (E07-S02 Gmail transport), so
      // #60's "automatic email to the client" is delivered via the same call.
      const actedDef = etaStepDefs.find((s) => s.stepNumber === task.currentStepNumber);
      const effects = actedDef?.effects ?? [];
      if (effects.includes('NOTIFY_CLIENT_RESUBMISSION')) {
        const branchTxt = event?.branch ? ` (${String(event.branch).replace(/_/g, ' ')} required)` : '';
        await notify({ recipientUid: task.clientUid, actorUid: uid, type: 'warning',
          title: 'Resubmission required',
          message: `A resubmission has been raised by the department for ${ctx}${branchTxt}. Our team will reach out with the details.`,
          taskId });
      }
      // #76: configurable part-payment reminder. When a step carrying
      // REMIND_PART_PAYMENT completes AND the matter is still only part-paid,
      // push the client an in-app + email reminder to clear the balance. Which
      // step triggers this is data (the effect on the definition step), so it is
      // per-workflow configurable via the editor — not hardcoded to a step number.
      // A fully-paid matter passing the step gets nothing (the guard), matching
      // "continue until the remaining payment is received."
      if (effects.includes('REMIND_PART_PAYMENT') && task.paymentStatus === 'part_paid') {
        await notify({ recipientUid: task.clientUid, actorUid: uid, type: 'warning',
          title: 'Payment reminder',
          message: `Please make the remaining payment for ${ctx} so we can proceed with completion and filing.${task.amountDue ? ` Balance due: ₹${task.amountDue}.` : ''}`,
          taskId });
      }
    } catch (e) {
      logger.warn({ err: e?.message }, 'transitionTask: notification step failed');
    }

    // Return the refreshed task with steps.
    const stepsSnap = await taskRef.collection('steps').orderBy('stepNumber').get();
    res.json({
      id: taskId,
      ...task,
      ...taskUpdate,
      steps: stepsSnap.docs.map((s) => s.data()),
    });
  } catch (err) {
    logger.error({ err }, 'transitionTask error:');
    res.status(500).json({ message: 'Failed to advance task' });
  }
}

// ─── DELETE /api/tasks/:taskId ─────────────────────────────────────────────
// Admin-only. Deletes a matter and EVERYTHING tied to it (Firestore does NOT
// cascade): the steps/events/documents subcollections, the matter's Storage
// objects, and its top-level notifications, then the task doc itself.
export async function deleteTask(req, res) {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: admin required' });
    }
    const { taskId } = req.params;
    const taskRef = db.collection('tasks').doc(taskId);
    const snap = await taskRef.get();
    if (!snap.exists) return res.status(404).json({ message: 'Matter not found' });

    // Full cleanup — Firestore does NOT cascade. Remove EVERY subcollection
    // (steps, events, documents metadata AND the #148 payment ledger) plus the
    // matter's Storage objects, so deleting a matter leaves nothing orphaned.
    // NOTE: this list is explicit — a NEW subcollection must be added here too.
    const counts = {};
    // #122 follow-up: + commentImages (the bytes go with the Storage prefix below).
    // #313: + invoices (their bytes are under tasks/{taskId}/invoices/, swept below).
    for (const sub of ['steps', 'events', 'documents', 'payments', 'commentImages', 'invoices']) {
      const subSnap = await taskRef.collection(sub).get();
      counts[sub] = subSnap.size;
      if (subSnap.empty) continue;
      // Batches cap at 500 writes; chunk to be safe for large logs.
      for (let i = 0; i < subSnap.docs.length; i += 450) {
        const batch = db.batch();
        subSnap.docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }

    // Notifications reference the matter by `taskId` but live in a TOP-LEVEL
    // collection (not a subcollection), so the sweep above misses them. Delete
    // them here so a removed matter leaves no dangling bell entries that would
    // deep-link to a 404.
    {
      const notifSnap = await db.collection('notifications').where('taskId', '==', taskId).get();
      counts.notifications = notifSnap.size;
      for (let i = 0; i < notifSnap.docs.length; i += 450) {
        const batch = db.batch();
        notifSnap.docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }

    // Delete the matter's uploaded files from Cloud Storage (E-05 docs live under
    // tasks/{taskId}/...). Best-effort: a storage failure must not block the
    // Firestore delete, but is logged so orphans can be swept later.
    let filesDeleted = 0;
    try {
      const [files] = await getBucket().getFiles({ prefix: `tasks/${taskId}/` });
      filesDeleted = files.length;
      await Promise.all(files.map((f) => f.delete().catch(() => {})));
    } catch (e) {
      logger.warn({ err: e?.message, taskId: logValue(taskId) }, '[deleteTask] storage cleanup failed');
    }

    await taskRef.delete();
    logger.info({ taskId: logValue(taskId), ...counts, files: filesDeleted }, '[deleteTask] matter deleted');
    res.status(200).json({
      id: taskId, deleted: true,
      stepsDeleted: counts.steps, eventsDeleted: counts.events,
      documentsDeleted: counts.documents, notificationsDeleted: counts.notifications, filesDeleted,
    });
  } catch (err) {
    logger.error({ err }, 'deleteTask error:');
    res.status(500).json({ message: 'Failed to delete matter' });
  }
}

// ─── POST /api/tasks/:taskId/archive ───────────────────────────────────────
// Archive a matter (admin-only, GitHub #70). Archiving is the non-destructive
// alternative to deletion — it gets a finished/abandoned matter OUT of active
// worklists without losing its history. Sets status `archived` (terminal); the
// active step (if any) is closed. Data + documents are preserved; only admin
// `deleteTask` purges them.
export async function archiveTask(req, res) {
  try {
    const { role, uid } = req.user;
    if (role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: admin only' });
    }
    const taskRef = db.collection('tasks').doc(req.params.taskId);
    const snap = await taskRef.get();
    if (!snap.exists) return res.status(404).json({ message: 'Matter not found' });
    const task = snap.data();
    if (task.status === 'archived') {
      return res.status(409).json({ message: 'Matter is already archived.' });
    }

    const now = new Date().toISOString();
    const batch = db.batch();
    batch.set(taskRef, { status: 'archived', archivedAt: now, archivedBy: uid ?? null, updatedAt: now }, { merge: true });
    const activeSnap = await taskRef.collection('steps').where('status', '==', 'active').limit(1).get();
    if (!activeSnap.empty) {
      batch.set(activeSnap.docs[0].ref, { status: 'archived' }, { merge: true });
    }
    batch.set(taskRef.collection('events').doc(), {
      type: 'TASK_ARCHIVED',
      fromStep: task.currentStepNumber,
      toStep: task.currentStepNumber,
      comment: null,
      byUid: uid ?? null,
      byRole: role ?? null,
      at: now,
    });
    await batch.commit();
    res.json({ success: true, status: 'archived' });
  } catch (err) {
    logger.error({ err }, 'archiveTask error:');
    res.status(500).json({ message: 'Failed to archive matter' });
  }
}

/* ── #167: recurring matters — due list + one-click duplicate ─────────────── */

// GET /api/tasks/recurring/due
// Matters whose next occurrence is due (or overdue). Staff-only; this is the
// list the reminder points at, and the safety net if the notification is missed.
export async function listRecurringDue(req, res) {
  try {
    const { role } = req.user;
    if (role !== 'admin' && role !== 'manager') {
      return res.status(403).json({ message: 'Forbidden: admin or manager required' });
    }
    const now = new Date().toISOString();
    const snap = await db.collection('tasks')
      .where('recurrenceNextDueAt', '<=', now)
      .get();

    // Recurring services (GST and the others) repeat by their own schedule, never by #167 copies.
    const families = await recurringFamilies();
    const rows = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      // An expired schedule (past its one-year end) stops appearing without
      // anyone having to clear it. LT #386: a GST return matter repeats from the
      // client's GST schedule, never from here.
      .filter((t) => t.recurrence && (!t.recurrenceEndsAt || t.recurrenceEndsAt > now) && !isRecurringTask(t, families))
      .map((t) => ({
        id: t.id,
        serviceName: t.serviceName,
        clientName: t.clientName,
        organisation: t.organisation ?? null,
        recurrence: t.recurrence,
        recurrenceNextDueAt: t.recurrenceNextDueAt,
        recurrenceEndsAt: t.recurrenceEndsAt ?? null,
      }))
      .sort((a, b) => (a.recurrenceNextDueAt ?? '').localeCompare(b.recurrenceNextDueAt ?? ''));

    res.json({ data: rows });
  } catch (err) {
    logger.error({ err }, 'listRecurringDue error:');
    res.status(500).json({ message: 'Failed to load recurring matters' });
  }
}

// POST /api/tasks/:taskId/duplicate
// Create a fresh matter from an existing one — same client, service, org,
// professional and CC list — and roll the parent's schedule forward one period.
// Payment is deliberately NOT copied: the new period has to be charged and
// collected on its own terms.
/**
 * Core of "create the next matter from this one" — shared by the manual
 * Duplicate button and the automatic sweep (#167), so both paths create
 * identical matters and roll the schedule identically.
 *
 * Returns { ok, code, payload } rather than writing to a response.
 */
async function duplicateMatterCore(taskId, actorUser) {
  const srcRef = db.collection('tasks').doc(taskId);
  const srcSnap = await srcRef.get();
  if (!srcSnap.exists) return { ok: false, code: 404, payload: { message: 'Matter not found' } };
  const src = srcSnap.data();

  // Re-run the normal creation path so the copy is a REAL matter: current
  // workflow version, freshly materialised steps, correct dates and notifications.
  // Reusing createTask keeps one definition of "what a matter is".
  const fakeReq = {
    user: actorUser,
    body: {
      clientUid: src.clientUid,
      serviceKey: src.serviceKey,
      ...(src.serviceName ? { serviceName: src.serviceName } : {}),
      ...(src.organisation ? { organisation: src.organisation } : {}),
      ...(Array.isArray(src.ccEmails) && src.ccEmails.length ? { ccEmails: src.ccEmails } : {}),
      ...(src.professionalUid ? { professionalUid: src.professionalUid } : {}),
      // The copy is not itself recurring — the PARENT holds the schedule, so a
      // duplicate never spawns a second competing series.
      paymentStatus: 'not_paid',
    },
    // #219 (16 Nov): the copy is not recurring, so it cannot say "Quarterly" through
    // `recurrence` — it inherits the source's GST frequency instead (read only for a
    // GST return matter, in createTask). Without this the next quarter's copy
    // showed as a month.
    gstFrequency: await (async () => {
      const fam = familyOfTask(src, await recurringFamilies());
      return fam ? recurringFrequencyOf(src, fam) : null;
    })().catch(() => null),
  };

  let created = null;
  const fakeRes = {
    status(code) { this._code = code; return this; },
    json(payload) { created = { code: this._code ?? 200, payload }; return this; },
  };
  await createTask(fakeReq, fakeRes);

  if (!created || created.code >= 400) {
    return { ok: false, code: created?.code ?? 500, payload: created?.payload ?? { message: 'Duplicate failed' } };
  }

  // Roll the parent forward from its DUE date (not from today), so a late
  // duplicate doesn't push the whole series later — and keep rolling until the
  // next due date is in the FUTURE. Without that, a schedule that sat overdue
  // for several periods (downtime, holidays) would immediately read as due
  // again and each successive sweep would create another back-dated matter — a
  // backlog flood. One matter is created for the CURRENT period; skipped
  // periods are recorded in the log and left to staff judgement.
  if (src.recurrence) {
    const now = new Date().toISOString();
    let next = addMonthsIso(src.recurrenceNextDueAt || now, RECURRENCE_MONTHS[src.recurrence]);
    let skipped = 0;
    while (next <= now) { next = addMonthsIso(next, RECURRENCE_MONTHS[src.recurrence]); skipped++; }
    if (skipped > 0) {
      logger.warn({ taskId, skipped }, '#167 recurrence was overdue by multiple periods; skipped to the next future date');
    }
    const ended = src.recurrenceEndsAt && next > src.recurrenceEndsAt;
    await srcRef.update(ended
      // Past its one-year window: stop cleanly rather than silently continuing.
      ? { recurrence: null, recurrenceNextDueAt: null, recurrenceEndsAt: null, updatedAt: now }
      : { recurrenceNextDueAt: next, updatedAt: now });
  }

  logger.info({ from: taskId, to: created.payload?.id, by: actorUser?.uid ?? 'system' }, '#167 duplicated recurring matter');
  return { ok: true, code: 201, payload: created.payload };
}

export async function duplicateTask(req, res) {
  try {
    const { role } = req.user;
    if (role !== 'admin' && role !== 'manager') {
      return res.status(403).json({ message: 'Forbidden: admin or manager required' });
    }
    const result = await duplicateMatterCore(req.params.taskId, req.user);
    res.status(result.code).json(result.payload);
  } catch (err) {
    logger.error({ err }, 'duplicateTask error:');
    res.status(500).json({ message: 'Failed to duplicate the matter' });
  }
}

/* ── #167: the automatic sweep ──────────────────────────────────────────────
 *
 * There is no scheduler in this deployment (Cloud Run scales to zero, so an
 * in-process cron would simply never fire while idle). Instead the sweep runs
 * DUE-ON-READ: any authenticated API request may trigger it in the background,
 * throttled in memory per instance and serialised across instances by a
 * Firestore lock. A protected endpoint also exposes it for Cloud Scheduler
 * later and for an admin "Run now" — same function, different trigger.
 */

// Recurring matters fall due on CALENDAR dates, so sweeping every few minutes
// buys nothing — 6h cuts the Firestore lock reads by ~97% while bounding the
// worst-case lag to a quarter of a day. Not 24h: with due-on-read there is no
// guarantee WHEN traffic arrives, so a sweep at 09:00 would push the next
// possible one to 09:00 tomorrow, making a matter due at 09:05 wait a full day.
// Cloud Scheduler (POST /api/internal/run-recurring) passes force:true and
// bypasses this entirely, which is the way to make timing unconditional.
const SWEEP_RECENCY_MS = 6 * 60 * 60 * 1000; // don't re-sweep within 6 hours…
const SWEEP_LOCK_MS = 2 * 60 * 1000;         // …and never run two sweeps at once.

/**
 * Create the next matter for every recurring schedule that has fallen due.
 *
 * `force` skips the 10-minute recency check (an explicit "Run now") but still
 * honours the concurrency lock — two forced runs cannot double-create either.
 * Returns { created: [...ids], skipped? } for callers and tests.
 */
export async function runRecurringSweep({ force = false, actorUid = null } = {}) {
  const lockRef = db.collection('system').doc('recurringSweep');
  const nowMs = Date.now();

  // Claim the lock transactionally: this is what makes the sweep safe to fire
  // from ANY request on ANY instance, any number of times.
  const claimed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(lockRef);
    const d = snap.exists ? snap.data() : {};
    if (d.lockedAtMs && nowMs - d.lockedAtMs < SWEEP_LOCK_MS) return 'locked';
    if (!force && d.lastRunAtMs && nowMs - d.lastRunAtMs < SWEEP_RECENCY_MS) return 'recent';
    tx.set(lockRef, { lockedAtMs: nowMs }, { merge: true });
    return 'ok';
  });
  if (claimed !== 'ok') return { created: [], skipped: claimed };

  const created = [];
  try {
    const now = new Date().toISOString();
    const snap = await db.collection('tasks').where('recurrenceNextDueAt', '<=', now).get();
    // Recurring services (GST and the others) repeat by their own schedule, never by #167 copies.
    const families = await recurringFamilies();
    const due = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      // An expired schedule (past its one-year end) is skipped and left for
      // duplicateMatterCore's roll-forward to clear if ever touched manually.
      // LT #386: a GST return matter is never copied here — the client's GST
      // schedule opens each period's matter (before Dec 2026 both did, so
      // every month got two).
      .filter((t) => t.recurrence && (!t.recurrenceEndsAt || t.recurrenceEndsAt > now) && !isRecurringTask(t, families));

    for (const task of due) {
      // The system acts with admin authority: an unpaid copy lands in the
      // admin-approval queue exactly as a hand-created one would, so nothing
      // goes live without a human seeing it.
      const result = await duplicateMatterCore(task.id, { uid: actorUid, role: 'admin' });
      if (!result.ok) {
        logger.error({ taskId: task.id, code: result.code }, '#167 sweep could not create the next matter');
        continue;
      }
      created.push(result.payload.id);

      // Tell the people who run renewals. createNotification mirrors to email.
      // NOTE: actorUid is deliberately NOT passed. `notify` suppresses a
      // notification when recipient === actor (right for "you did this, so you
      // don't need telling"), but a recurrence firing is a SCHEDULED event, not
      // the actor's doing — the admin who happened to trigger the sweep still
      // needs to know a matter was created in their name.
      const leads = await staffLeadUids();
      const label = `${task.serviceName}${task.organisation ? ` — ${task.organisation}` : ''} (${task.clientName})`;
      for (const uidTo of leads) {
        await notify({
          recipientUid: uidTo,
          type: 'info',
          title: 'Recurring matter created',
          message: `The next ${task.recurrence} matter for ${label} was created automatically and is awaiting payment/approval.`,
          taskId: result.payload.id,
        });
      }
    }
  } finally {
    await lockRef.set({ lockedAtMs: null, lastRunAtMs: Date.now(), lastCreatedCount: created.length }, { merge: true });
  }

  if (created.length) logger.info({ count: created.length, created }, '#167 sweep created recurring matters');
  return { created };
}

// Admin + manager uids — the audience for renewal notifications.
async function staffLeadUids() {
  try {
    const snap = await db.collection('users').where('role', 'in', ['admin', 'manager']).get();
    return snap.docs.map((d) => d.id);
  } catch (err) {
    logger.warn({ err: err?.message }, 'staffLeadUids lookup failed');
    return [];
  }
}

// Per-instance throttle so the middleware costs nothing on hot paths: at most
// one Firestore lock check per minute per instance.
let _lastSweepCheckMs = 0;

/** Express middleware: fire the sweep in the background, never blocking. */
export function recurringSweepTrigger(req, res, next) {
  const now = Date.now();
  if (now - _lastSweepCheckMs > 60_000) {
    _lastSweepCheckMs = now;
    setImmediate(() => {
      runRecurringSweep().catch((err) =>
        logger.warn({ err: err?.message }, '#167 background sweep failed'));
    });
  }
  next();
}

// ─── PUT /api/tasks/:taskId/gst-auto-creation { on } ────────────────────────
// LT #386: stop (or resume) the automatic creation of a client's future GST
// return matters, from any of their GST return matters. It is the client's GST
// schedule (one per client); matters already created are not touched. Admin
// and manager.
export async function setGstAutoCreation(req, res) {
  try {
    const ref = db.collection('tasks').doc(req.params.taskId);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ message: 'Matter not found' });
    const task = { id: snap.id, ...snap.data() };
    // Any recurring service (LT #398–#402); GST (#386) as before.
    const families = await recurringFamilies();
    const family = familyOfTask(task, families);
    if (!family) return res.status(400).json({ message: 'This matter does not repeat on a schedule.' });
    const on = req.body.on === true;
    const frequency = on ? await recurringFrequencyOf(task, family) : null;
    await setSubscription(task.clientUid, family, frequency, db);
    if (!on && family.clearsOldRepeats) {
      // Matters created before Dec 2026 may still carry a "Repeats" schedule of
      // their own; it is cleared too, so nothing creates the next one.
      const mine = await db.collection('tasks').where('clientUid', '==', task.clientUid).get();
      const now = new Date().toISOString();
      await Promise.all(mine.docs.filter((d) => d.data().recurrence && family.isMatter(d.data()))
        .map((d) => d.ref.update({ recurrence: null, recurrenceNextDueAt: null, recurrenceEndsAt: null, updatedAt: now })));
    }
    const now = new Date().toISOString();
    await ref.collection('events').add({
      type: 'GST_AUTO_CREATION', fromStep: task.currentStepNumber ?? null, toStep: task.currentStepNumber ?? null,
      comment: on ? family.notices.autoOn(frequency) : family.notices.autoOff,
      byUid: req.user.uid ?? null, byRole: req.user.role ?? null, at: now,
    });
    logger.info({ taskId: task.id, clientUid: task.clientUid, on, frequency, family: family.id }, 'LT #386 automatic creation changed');
    res.json({ gstAutoCreation: frequency });
  } catch (err) {
    logger.error({ err }, 'setGstAutoCreation error:');
    res.status(500).json({ message: 'Could not change automatic creation. Please try again.' });
  }
}
