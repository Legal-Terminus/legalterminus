import { request, type APIRequestContext, type APIResponse } from '@playwright/test';
import { creds, env, type RoleKey } from './helpers';

/**
 * Backend API helpers for tests that need to PROVISION their own state — chiefly
 * "create a fresh matter per run, then delete it" so specs never share mutable
 * fixtures. Tokens are minted from the seeded role credentials via the Firebase
 * Auth REST API; backend calls go through a Playwright APIRequestContext.
 */
const API_BASE = process.env.E2E_API_BASE ?? 'http://localhost:5001';
const API_KEY = () => env('E2E_FIREBASE_API_KEY');

/**
 * Exchange a role's email/password for a Firebase ID token — CACHED per role for
 * the process lifetime. Firebase rate-limits password sign-ins ("QUOTA_EXCEEDED"),
 * and ID tokens last ~1h, so we must mint once per role and reuse, not per call.
 */
const _tokenCache = new Map<RoleKey, string>();
export async function idToken(role: RoleKey): Promise<string> {
  const cached = _tokenCache.get(role);
  if (cached) return cached;
  const { email, password } = creds(role);
  const ctx = await request.newContext();
  const res = await ctx.post(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY()}`,
    { data: { email, password, returnSecureToken: true } },
  );
  if (!res.ok()) throw new Error(`token mint failed for ${role}: ${res.status()} ${await res.text()}`);
  const body = await res.json();
  await ctx.dispose();
  _tokenCache.set(role, body.idToken as string);
  return body.idToken as string;
}

/**
 * Mint a token for an ARBITRARY user (E23-S03) — not one of the seeded roles.
 *
 * Deliberately UNCACHED: the cache above is keyed by role, and these users are
 * created per test. Needed to answer "can THIS person actually do X?" with that
 * person's own token, rather than with a shared role account that may hold
 * access for unrelated reasons.
 */
export async function mintIdTokenDirect(email: string, password: string): Promise<string> {
  const ctx = await request.newContext();
  const res = await ctx.post(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY()}`,
    { data: { email, password, returnSecureToken: true } },
  );
  if (!res.ok()) throw new Error(`token mint failed for ${email}: ${res.status()} ${await res.text()}`);
  const body = await res.json();
  await ctx.dispose();
  return body.idToken as string;
}

/** Create the Firebase Auth record for a throwaway user, so they can sign in. */
export async function signUpWithPassword(email: string, password: string): Promise<void> {
  const ctx = await request.newContext();
  const res = await ctx.post(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY()}`,
    { data: { email, password, returnSecureToken: true } },
  );
  if (!res.ok()) throw new Error(`signUp failed for ${email}: ${res.status()} ${await res.text()}`);
  await ctx.dispose();
}

/** An APIRequestContext acting as an arbitrary user (E23-S03). */
export async function apiAsCredentials(email: string, password: string): Promise<APIRequestContext> {
  const token = await mintIdTokenDirect(email, password);
  return request.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
}

/** An APIRequestContext that sends the role's bearer token on every request. */
export async function apiAs(role: RoleKey): Promise<APIRequestContext> {
  const token = await idToken(role);
  return request.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
}

export interface CreatedMatter { id: string }

/** Create a throwaway team_member user (for the reassign/offboard test) and return
 *  its uid. Created via the real user endpoint as admin. */
export async function createThrowawayStaff(opts?: { password?: string }): Promise<{ uid: string; name: string; email: string }> {
  const api = await apiAs('admin');
  const email = `e2e-temp-${Date.now()}@legalterminus.test`;
  const name = `E2E Temp ${Date.now().toString().slice(-5)}`;
  // E23-S03: with a password the user can actually SIGN IN, so a test can act as
  // them (apiAsCredentials) instead of inferring access from a shared account.
  if (opts?.password) await signUpWithPassword(email, opts.password);
  const res = await api.post('/api/portal/users', {
    data: { name, email, phone: '9990000000', role: 'team_member', designation: 'E2E Temp' },
  });
  if (!res.ok()) throw new Error(`createThrowawayStaff failed: ${res.status()} ${await res.text()}`);
  const body = await res.json();
  await api.dispose();
  return { uid: body.uid as string, name, email };
}

/** LT #205: create a throwaway CLIENT (no sign-in) with a known profile, as
 *  admin. Delete it with `deleteUser(uid)` when the spec is done. */
export async function createThrowawayClient(): Promise<{
  uid: string; name: string; email: string; phone: string; organisation: string;
}> {
  const api = await apiAs('admin');
  const stamp = Date.now();
  const client = {
    name: `E2E Contact ${stamp.toString().slice(-5)}`,
    email: `e2e-client-${stamp}@legalterminus.test`,
    phone: '9990001111',
    organisation: `E2E Client Co ${stamp}`,
  };
  try {
    const res = await api.post('/api/portal/users', {
      data: { ...client, role: 'client', professionalName: 'E2E', address: '1 Test Street', contactDesignation: 'Owner' },
    });
    if (!res.ok()) throw new Error(`createThrowawayClient failed: ${res.status()} ${await res.text()}`);
    const body = await res.json();
    return { uid: body.uid as string, ...client };
  } finally { await api.dispose(); }
}

/** Find a user's uid by email (admin), or null. */
export async function findUserByEmail(email: string): Promise<string | null> {
  const api = await apiAs('admin');
  // The users list isn't email-filterable server-side; page through and match.
  const res = await api.get('/api/portal/users?limit=100');
  const body = await res.json();
  await api.dispose();
  const u = (body.data ?? []).find((x: { email?: string }) => (x.email ?? '').toLowerCase() === email.toLowerCase());
  return u?.uid ?? null;
}

/** Delete a user by email (admin). Best-effort cleanup for UI-created users. */
export async function deleteUserByEmail(email: string): Promise<void> {
  try {
    const uid = await findUserByEmail(email);
    if (uid) await deleteUser(uid);
  } catch { /* best-effort */ }
}

/** Delete a user by uid (admin). Best-effort. May 409 if they still hold work —
 *  callers should reassign first. */
export async function deleteUser(uid: string): Promise<void> {
  if (!uid) return;
  try {
    const api = await apiAs('admin');
    await api.delete(`/api/portal/users/${uid}`);
    await api.dispose();
  } catch { /* best-effort */ }
}

/** Resolve a workflow-backed service key dynamically (don't hardcode one —
 *  service catalog + workflows are editable). Returns the first definition's
 *  first serviceKey. */
let _cachedServiceKey: string | null = null;
export async function resolveServiceKey(): Promise<string> {
  if (_cachedServiceKey) return _cachedServiceKey;
  // Retry a few times: under suite load the definitions endpoint can momentarily
  // return a non-array (e.g. a transient error body), which would otherwise crash
  // a beforeAll with "flatMap is not a function".
  let defs: unknown = null;
  for (let i = 0; i < 4; i++) {
    const api = await apiAs('admin');
    defs = await (await api.get('/api/workflow-definitions')).json().catch(() => null);
    await api.dispose();
    if (Array.isArray(defs) && defs.length > 0) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  if (!Array.isArray(defs)) throw new Error('workflow-definitions did not return a list.');
  const key = defs.flatMap((d: { serviceKeys?: string[] }) => d.serviceKeys ?? [])[0];
  if (!key) throw new Error('No workflow-backed service found to create a matter.');
  _cachedServiceKey = key;
  return key;
}

/**
 * Create a fresh matter for the seeded client via the real create endpoint
 * (admin → matter goes active immediately). Service key is resolved from the live
 * workflow definitions unless one is passed. Returns the new task id.
 */
export async function createMatter(opts?: { serviceKey?: string; serviceName?: string; organisation?: string }): Promise<string> {
  const serviceKey = opts?.serviceKey ?? (await resolveServiceKey());
  const api = await apiAs('admin');
  // #51: payment status is chosen at creation; 'not_paid' now routes the matter to
  // admin approval instead of going live. Lifecycle tests want an ACTIVE matter, so
  // default to fully_paid here. Use createNoPaymentMatter() for the approval path.
  const res = await api.post('/api/tasks', {
    data: {
      clientUid: env('E2E_CLIENT_UID'), serviceKey, serviceName: opts?.serviceName,
      ...(opts?.organisation ? { organisation: opts.organisation } : {}),
      paymentStatus: 'fully_paid', totalCost: 10000, amountReceived: 10000, paymentMode: 'E2E',
    },
  });
  if (!res.ok()) throw new Error(`createMatter failed: ${res.status()} ${await res.text()}`);
  const body = await res.json();
  await api.dispose();
  return body.id as string;
}

/** Create an ACTIVE, PART-PAID matter (admin). Part payment keeps the matter
 *  active (only `not_paid` routes to approval) while leaving the full-payment
 *  gate UNsatisfied — so a `payment_gate` step actually blocks (needed by the
 *  payment-gate step-execution tests; a `fully_paid` matter sails through). */
export async function createPartPaidMatter(opts?: { serviceKey?: string }): Promise<string> {
  const serviceKey = opts?.serviceKey ?? (await resolveServiceKey());
  const api = await apiAs('admin');
  const res = await api.post('/api/tasks', {
    data: {
      clientUid: env('E2E_CLIENT_UID'), serviceKey,
      paymentStatus: 'part_paid', totalCost: 10000, amountReceived: 4000, paymentMode: 'E2E',
    },
  });
  if (!res.ok()) throw new Error(`createPartPaidMatter failed: ${res.status()} ${await res.text()}`);
  const body = await res.json();
  await api.dispose();
  return body.id as string;
}

/** Create a matter with NO PAYMENT (admin) → routes to admin approval (#51).
 *  Returns the new task id (status pending_admin_approval). */
export async function createNoPaymentMatter(): Promise<string> {
  const serviceKey = await resolveServiceKey();
  const api = await apiAs('admin');
  const res = await api.post('/api/tasks', {
    data: { clientUid: env('E2E_CLIENT_UID'), serviceKey, paymentStatus: 'not_paid' },
  });
  if (!res.ok()) throw new Error(`createNoPaymentMatter failed: ${res.status()} ${await res.text()}`);
  const body = await res.json();
  await api.dispose();
  return body.id as string;
}

/** Assign a matter (and its active step) to a staff user via PATCH. */
export async function assignMatter(taskId: string, toUid: string): Promise<void> {
  const api = await apiAs('admin');
  const res = await api.patch(`/api/tasks/${taskId}`, { data: { assignedTo: toUid } });
  if (!res.ok()) throw new Error(`assignMatter failed: ${res.status()} ${await res.text()}`);
  await api.dispose();
}

/** Assign a specific STEP to a staff user (routes it into their My Tasks). The
 *  active step of a fresh matter may be pre-owned by a phase-default assignee
 *  (E11-S02), so matter-level assign doesn't always surface it — assign the step. */
export async function assignStep(taskId: string, stepNumber: number, toUid: string): Promise<void> {
  const api = await apiAs('admin');
  const res = await api.patch(`/api/tasks/${taskId}/steps/${stepNumber}`, { data: { assignedTo: toUid } });
  if (!res.ok()) throw new Error(`assignStep failed: ${res.status()} ${await res.text()}`);
  await api.dispose();
}

/** Read a matter's current (active) step number. */
export async function currentStep(taskId: string): Promise<number> {
  const api = await apiAs('admin');
  const res = await api.get(`/api/tasks/${taskId}`);
  const body = await res.json();
  await api.dispose();
  return body.currentStepNumber as number;
}

/** Read full matter state (status, currentStepNumber, paymentStatus, matterDueAt). */
export async function getMatter(taskId: string): Promise<Record<string, unknown>> {
  const api = await apiAs('admin');
  const res = await api.get(`/api/tasks/${taskId}`);
  const body = await res.json();
  await api.dispose();
  return body;
}

/** Read a matter AS a given role (applies that role's projection). Returns
 *  `{ status, body }` so callers can assert both HTTP status and payload. */
export async function getMatterAs(role: RoleKey, taskId: string): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const api = await apiAs(role);
  const res = await api.get(`/api/tasks/${taskId}`);
  const status = res.status();
  const body = res.ok() ? await res.json() : null;
  await api.dispose();
  return { status, body };
}

/* ── Workflow DISCOVERY (no hardcoded steps — workflows are editable) ──────────
 * Tests must derive structure from the LIVE definition, never assume step numbers
 * or types. These helpers fetch the matter's pinned definition and answer generic
 * questions ("first payment gate", "first client-approval step", "a plain step").
 */
export interface WfStep {
  stepNumber: number;
  title: string;
  type: 'step' | 'payment_gate' | 'branch' | 'final';
  transitions?: { event: string; to: number; branch?: string }[];
  gate?: { requires: string; onPass: number; onWait: number };
}
export interface WfDef { id: string; initialStep: number; steps: WfStep[] }

/** Fetch the workflow definition a matter is running on. */
export async function getDefinitionForMatter(taskId: string): Promise<WfDef> {
  const api = await apiAs('admin');
  const t = await (await api.get(`/api/tasks/${taskId}`)).json();
  const def = await (await api.get(`/api/workflow-definitions/${t.workflowDefinitionId}`)).json();
  await api.dispose();
  return def as WfDef;
}

const stepEvents = (s: WfStep) => new Set((s.transitions ?? []).map((t) => t.event));

/** First step matching a predicate, in definition order. */
function findStep(def: WfDef, pred: (s: WfStep) => boolean): WfStep | undefined {
  return [...def.steps].sort((a, b) => a.stepNumber - b.stepNumber).find(pred);
}
export const firstPaymentGate = (def: WfDef) => findStep(def, (s) => s.type === 'payment_gate');
export const firstPlainStep = (def: WfDef) => findStep(def, (s) => s.type === 'step' && stepEvents(s).has('COMPLETE_STEP'));
export const firstClientStep = (def: WfDef) => findStep(def, (s) => stepEvents(s).has('CLIENT_APPROVE'));
export const firstGovtStep = (def: WfDef) => findStep(def, (s) => stepEvents(s).has('GOVT_APPROVE'));
export const firstBranchStep = (def: WfDef) => findStep(def, (s) => s.type === 'branch');

/** Fire a workflow transition as a role (used to fast-forward a matter to a
 *  specific step before the UI assertions). */
export async function transition(role: 'admin' | 'manager', taskId: string, event: Record<string, unknown>): Promise<Record<string, unknown>> {
  const api = await apiAs(role);
  const res = await api.post(`/api/tasks/${taskId}/transition`, { data: { event } });
  if (!res.ok()) throw new Error(`transition ${JSON.stringify(event)} failed: ${res.status()} ${await res.text()}`);
  const body = await res.json();
  await api.dispose();
  return body;
}

/** Fire a transition as a role and return the HTTP status (does NOT throw on
 *  non-2xx). For asserting that a move is rejected, e.g. #89 (a stopped matter
 *  can't be advanced → 409). */
export async function transitionStatusAs(role: RoleKey, taskId: string, event: Record<string, unknown>): Promise<number> {
  const api = await apiAs(role);
  const res = await api.post(`/api/tasks/${taskId}/transition`, { data: { event } });
  const status = res.status();
  await api.dispose();
  return status;
}

/** Stop (cancel) a matter via the API (admin-only endpoint). Returns HTTP status. */
export async function stopMatterAs(role: RoleKey, taskId: string, reason = 'E2E stop'): Promise<number> {
  const api = await apiAs(role);
  const res = await api.post(`/api/tasks/${taskId}/stop`, { data: { reason } });
  const status = res.status();
  await api.dispose();
  return status;
}

/** Advance a matter generically, driven by the LIVE definition (no hardcoded
 *  steps). At each step: payment_gate → ADMIN_OVERRIDE_PAYMENT; a step with a
 *  COMPLETE_STEP transition → COMPLETE_STEP. Stops at `targetStepNumber` (if
 *  given) or at the first step needing client/govt/branch input. Returns the
 *  step number it stopped on. */
/**
 * Advance a matter by N steps in AUTHORED order.
 *
 * Tests that want "some completed steps to look at" used to say
 * `advanceUntil(id, (s) => s.stepNumber >= 3)`. That is the step-number-as-
 * position mistake (#117/#55/#189/#195) wearing a test costume: on a workflow
 * whose flow starts at step 45, the predicate is ALREADY TRUE, so advanceUntil
 * returns without advancing and the test silently asserts against a matter
 * where nothing has happened.
 *
 * Counting advances is what those tests actually mean, and it holds whatever
 * the definition's numbering looks like.
 */
export async function advanceSteps(taskId: string, count: number): Promise<number> {
  const def = await getDefinitionForMatter(taskId);
  const order = def.steps.map((s) => s.stepNumber);
  const start = (await getMatter(taskId)).currentStepNumber as number;
  const startPos = order.indexOf(start);
  const targetPos = startPos < 0 ? count : startPos + count;
  return advanceUntil(taskId, (s) => order.indexOf(s.stepNumber) >= targetPos);
}

export async function advanceUntil(
  taskId: string,
  stop?: (s: WfStep) => boolean,
): Promise<number> {
  const def = await getDefinitionForMatter(taskId);
  const byNum = new Map(def.steps.map((s) => [s.stepNumber, s]));
  for (let i = 0; i < def.steps.length + 5; i++) {
    const m = await getMatter(taskId);
    if (m.status === 'completed') return m.currentStepNumber as number;
    const cur = m.currentStepNumber as number;
    const step = byNum.get(cur);
    if (!step) return cur;
    if (stop && stop(step)) return cur;
    // Choose the forward event. Admin may fire client/govt approvals, so the walker
    // can traverse a WHOLE workflow — the live incorporation def gates its very
    // first step behind CLIENT_APPROVE, which would otherwise strand us at step 1.
    const events = stepEvents(step);
    // #144: an AUTHORED final step (real internal work) carries no transitions in
    // the stored definition — the compiler synthesises its COMPLETE_STEP edge.
    // Without this the walker stalls on it instead of finishing the matter.
    if (step.type === 'final' && events.size === 0) events.add('COMPLETE_STEP');
    let ev: Record<string, unknown> | null = null;
    if (step.type === 'payment_gate') ev = { type: 'ADMIN_OVERRIDE_PAYMENT' };
    else if (events.has('COMPLETE_STEP')) ev = { type: 'COMPLETE_STEP' };
    else if (events.has('CLIENT_APPROVE')) ev = { type: 'CLIENT_APPROVE' };
    else if (events.has('GOVT_APPROVE')) ev = { type: 'GOVT_APPROVE' };
    else if (events.has('BRANCH_DECISION')) {
      const first = (step.transitions ?? []).find((t) => t.event === 'BRANCH_DECISION');
      ev = { type: 'BRANCH_DECISION', branch: first?.branch };
    } else return cur; // genuinely terminal / unknown → stop here
    try { await transition('admin', taskId, ev); }
    catch { return cur; }
  }
  return (await getMatter(taskId)).currentStepNumber as number;
}

/** Delete a matter (admin only). Best-effort — never throws in teardown. */
export async function deleteMatter(taskId: string): Promise<void> {
  if (!taskId) return;
  try {
    const api = await apiAs('admin');
    await api.delete(`/api/tasks/${taskId}`);
    await api.dispose();
  } catch { /* teardown best-effort */ }
}

/** Delete the most recently-created matter for the seeded client (cleans up a
 *  matter created through the UI where the test never learned its id). */
export async function deleteNewestClientMatter(): Promise<void> {
  try {
    const api = await apiAs('admin');
    const res = await api.get('/api/tasks?limit=25');
    if (res.ok()) {
      const { data } = await res.json();
      const clientUid = env('E2E_CLIENT_UID');
      const mine = (data ?? []).filter((t: { clientUid?: string }) => t.clientUid === clientUid);
      // List is ordered by updatedAt desc → first is newest.
      if (mine[0]?.id) await api.delete(`/api/tasks/${mine[0].id}`);
    }
    await api.dispose();
  } catch { /* best-effort */ }
}

/** Read the current notifications for a role (via the real API). */
export async function getNotifications(
  role: RoleKey,
): Promise<Array<{ title: string; message: string; read: boolean; taskId?: string }>> {
  const api = await apiAs(role);
  const res = await api.get('/api/notifications');
  const body = await res.json();
  await api.dispose();
  // `taskId` is exposed so callers can scope assertions to ONE matter — the feed
  // is shared across every matter a role can see.
  return body as Array<{ title: string; message: string; read: boolean; taskId?: string }>;
}

/** Count a role's notifications that deep-link to a given matter (by taskId). */
export async function countNotificationsForTask(role: RoleKey, taskId: string): Promise<number> {
  const api = await apiAs(role);
  const res = await api.get('/api/notifications');
  const body = (await res.json()) as Array<{ taskId?: string }>;
  await api.dispose();
  return body.filter((n) => n.taskId === taskId).length;
}

/** Count a role's UNREAD (active) notifications for a matter. */
export async function countUnreadNotificationsForTask(role: RoleKey, taskId: string): Promise<number> {
  const api = await apiAs(role);
  const res = await api.get('/api/notifications');
  const body = (await res.json()) as Array<{ taskId?: string; read?: boolean }>;
  await api.dispose();
  return body.filter((n) => n.taskId === taskId && n.read !== true).length;
}

/**
 * Poll a role's notifications until at least one deep-links to `taskId`, or time
 * out. Returns the count seen at resolution (0 on timeout).
 */
export async function waitForTaskNotification(role: RoleKey, taskId: string, timeoutMs = 20_000): Promise<number> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const n = await countNotificationsForTask(role, taskId);
    if (n > 0 || Date.now() > deadline) return n;
    await new Promise((r) => setTimeout(r, 2000));
  }
}

/** Poll a role's notifications until one matches `re` (titles), or time out. */
export async function waitForNotification(
  role: RoleKey,
  re: RegExp,
  timeoutMs = 20_000,
  taskId?: string,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const list = await getNotifications(role);
    // `taskId` scopes the match to ONE matter. The feed is shared across every
    // matter a role can see, so an unscoped wait can pass on a notification left
    // by an unrelated test (a false green) — pass it whenever you have it.
    if (list.some((n) =>
      (!taskId || n.taskId === taskId) && (re.test(n.title) || re.test(n.message))
    )) return true;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return false;
}

/** Archive a matter via API as a role (admin/manager/team). Returns HTTP status. */
export async function archiveMatterAs(role: RoleKey, taskId: string): Promise<number> {
  const api = await apiAs(role);
  const res = await api.post(`/api/tasks/${taskId}/archive`, {});
  const status = res.status();
  await api.dispose();
  return status;
}

/** Count a matter's documents via the API (admin). -1 if the matter is gone. */
export async function countDocuments(taskId: string): Promise<number> {
  const api = await apiAs('admin');
  const res = await api.get(`/api/tasks/${taskId}/documents`);
  const ok = res.ok();
  const body = ok ? await res.json() : null;
  await api.dispose();
  return ok ? (body.data ?? []).length : -1;
}

/** Does a matter still exist (admin GET)? */
export async function matterExists(taskId: string): Promise<boolean> {
  const api = await apiAs('admin');
  const res = await api.get(`/api/tasks/${taskId}`);
  await api.dispose();
  return res.ok();
}

/** Delete a matter as a specific role (to assert admin-only). Returns HTTP status. */
export async function deleteMatterAs(role: RoleKey, taskId: string): Promise<number> {
  const api = await apiAs(role);
  const res = await api.delete(`/api/tasks/${taskId}`);
  const status = res.status();
  await api.dispose();
  return status;
}

/** Create a throwaway workflow definition (admin) so editor tests don't mutate the
 *  shared seeded one (avoids version-contention flakiness). Minimal valid flow with
 *  no serviceKeys (so createMatter never picks it). Returns its id. */
export async function createThrowawayDefinition(): Promise<string> {
  const api = await apiAs('admin');
  const id = `e2e-wf-${Date.now()}`;
  const def = {
    id,
    name: `E2E Throwaway ${id}`,
    initialStep: 1,
    serviceKeys: [],
    steps: [
      { stepNumber: 1, title: 'First step', type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 2 }] },
      { stepNumber: 2, title: 'Done', type: 'final' },
    ],
  };
  const res = await api.post('/api/workflow-definitions', { data: def });
  if (!res.ok()) throw new Error(`createThrowawayDefinition failed: ${res.status()} ${await res.text()}`);
  await api.dispose();
  return id;
}

/**
 * #90: create a matter whose FIRST (active) step is an ADMIN-APPROVAL step
 * (`assignedRole: 'admin'`). Builds a dedicated throwaway definition bound to a
 * unique service key, then creates a paid (active) matter from it. Returns the
 * matter id + the definition id for teardown (delete the matter, then the def).
 */
export async function createAdminApprovalMatter(): Promise<{ taskId: string; defId: string }> {
  const api = await apiAs('admin');
  const defId = `e2e-adminapprove-${Date.now()}`;
  const serviceKey = `e2e-svc-adminapprove-${Date.now()}`;
  const def = {
    id: defId,
    name: `E2E Admin Approval ${defId}`,
    initialStep: 1,
    serviceKeys: [serviceKey],
    steps: [
      // Step 1 requires ADMIN approval: assigned to the admin, uses COMPLETE_STEP.
      { stepNumber: 1, title: 'Admin approval required', type: 'step',
        assignedRole: 'admin', defaultAssigneeUid: env('E2E_ADMIN_UID'), clientVisible: true,
        transitions: [{ event: 'COMPLETE_STEP', to: 2 }] },
      { stepNumber: 2, title: 'Done', type: 'final' },
    ],
  };
  const dres = await api.post('/api/workflow-definitions', { data: def });
  if (!dres.ok()) throw new Error(`createAdminApprovalMatter def failed: ${dres.status()} ${await dres.text()}`);
  const tres = await api.post('/api/tasks', {
    data: {
      clientUid: env('E2E_CLIENT_UID'), serviceKey,
      paymentStatus: 'fully_paid', totalCost: 10000, amountReceived: 10000, paymentMode: 'E2E',
    },
  });
  if (!tres.ok()) throw new Error(`createAdminApprovalMatter task failed: ${tres.status()} ${await tres.text()}`);
  const taskId = (await tres.json()).id as string;
  await api.dispose();
  return { taskId, defId };
}

/**
 * #81/#82: create a matter whose FIRST (active) step carries independent
 * internal/client status+notes and multiple audience-tagged descriptions.
 * Returns the matter id + def id for teardown.
 */
export async function createStatusNotesMatter(): Promise<{ taskId: string; defId: string }> {
  const api = await apiAs('admin');
  const defId = `e2e-statusnotes-${Date.now()}`;
  const serviceKey = `e2e-svc-statusnotes-${Date.now()}`;
  const def = {
    id: defId,
    name: `E2E Status Notes ${defId}`,
    initialStep: 1,
    serviceKeys: [serviceKey],
    steps: [
      {
        stepNumber: 1, title: 'Step with status and notes', type: 'step', clientVisible: true,
        internalStatus: 'INTERNAL-ABCD', internalNotes: 'Only staff see this note.',
        clientStatus: 'CLIENT-ABCD', clientNote: 'Shown to the client.',
        descriptions: [
          { audience: 'internal', text: 'Internal description text.' },
          { audience: 'client', text: 'Client description text.' },
        ],
        transitions: [{ event: 'COMPLETE_STEP', to: 2 }],
      },
      { stepNumber: 2, title: 'Done', type: 'final' },
    ],
  };
  const dres = await api.post('/api/workflow-definitions', { data: def });
  if (!dres.ok()) throw new Error(`createStatusNotesMatter def failed: ${dres.status()} ${await dres.text()}`);
  const tres = await api.post('/api/tasks', {
    data: {
      clientUid: env('E2E_CLIENT_UID'), serviceKey,
      paymentStatus: 'fully_paid', totalCost: 10000, amountReceived: 10000, paymentMode: 'E2E',
    },
  });
  if (!tres.ok()) throw new Error(`createStatusNotesMatter task failed: ${tres.status()} ${await tres.text()}`);
  const taskId = (await tres.json()).id as string;
  await api.dispose();
  return { taskId, defId };
}

/**
 * #103/#105/#106: create a matter whose FIRST (active) step is a CLIENT-approval
 * step carrying a separate client-facing name (clientTitle) and a custom client
 * prompt (clientPromptTitle/Message). Returns matter id + def id for teardown.
 */
export async function createClientTitleMatter(): Promise<{ taskId: string; defId: string }> {
  const api = await apiAs('admin');
  const defId = `e2e-clienttitle-${Date.now()}`;
  const serviceKey = `e2e-svc-clienttitle-${Date.now()}`;
  // Mirrors the real flow: a staff prep step hands off (with a comment) to a
  // client-approval step that carries a client-facing name + custom prompt.
  const def = {
    id: defId,
    name: `E2E Client Title ${defId}`,
    initialStep: 1,
    serviceKeys: [serviceKey],
    steps: [
      { stepNumber: 1, title: 'Prepare names (staff)', type: 'step', clientVisible: true,
        transitions: [{ event: 'COMPLETE_STEP', to: 2 }] },
      {
        stepNumber: 2, title: 'INTERNAL-ONLY-NAME', clientTitle: 'CLIENT-FRIENDLY-NAME',
        type: 'step', clientVisible: true,
        clientPromptTitle: 'Please review your business names',
        clientPromptMessage: 'Kindly review the proposed names and approve.',
        transitions: [{ event: 'CLIENT_APPROVE', to: 3 }, { event: 'CLIENT_REJECT', to: 1 }],
      },
      { stepNumber: 3, title: 'Done', type: 'final' },
    ],
  };
  const dres = await api.post('/api/workflow-definitions', { data: def });
  if (!dres.ok()) throw new Error(`createClientTitleMatter def failed: ${dres.status()} ${await dres.text()}`);
  const tres = await api.post('/api/tasks', {
    data: {
      clientUid: env('E2E_CLIENT_UID'), serviceKey,
      paymentStatus: 'fully_paid', totalCost: 10000, amountReceived: 10000, paymentMode: 'E2E',
    },
  });
  if (!tres.ok()) throw new Error(`createClientTitleMatter task failed: ${tres.status()} ${await tres.text()}`);
  const taskId = (await tres.json()).id as string;
  await api.dispose();
  return { taskId, defId };
}

/**
 * #204: steps whose "Who does this?" is "The client" — stored as
 * the `__CLIENT__` sentinel. Mirrors the reported flow: a "Split into options"
 * step the client submits (one option, "Submit"), a team step, then a plain
 * client-assigned step, then the end.
 */
export async function createClientAssignedMatter(): Promise<{ taskId: string; defId: string }> {
  const api = await apiAs('admin');
  const stamp = Date.now();
  const defId = `e2e-clientassigned-${stamp}`;
  const serviceKey = `e2e-svc-clientassigned-${stamp}`;
  const def = {
    id: defId,
    name: `E2E Client Assigned ${defId}`,
    initialStep: 1,
    serviceKeys: [serviceKey],
    steps: [
      { stepNumber: 1, title: 'Awaiting Name & Objects from the client', clientTitle: 'Name & Objects Pending',
        type: 'branch', clientVisible: true, defaultAssigneeUid: '__CLIENT__',
        transitions: [{ event: 'BRANCH_DECISION', to: 2, branch: 'Submit' }] },
      { stepNumber: 2, title: 'Name search (team)', type: 'step', clientVisible: true,
        transitions: [{ event: 'COMPLETE_STEP', to: 3 }] },
      { stepNumber: 3, title: 'Share your documents', type: 'step', clientVisible: true,
        defaultAssigneeUid: '__CLIENT__', transitions: [{ event: 'COMPLETE_STEP', to: 4 }] },
      { stepNumber: 4, title: 'Done', type: 'final' },
    ],
  };
  const dres = await api.post('/api/workflow-definitions', { data: def });
  if (!dres.ok()) throw new Error(`createClientAssignedMatter def failed: ${dres.status()} ${await dres.text()}`);
  const tres = await api.post('/api/tasks', {
    data: {
      clientUid: env('E2E_CLIENT_UID'), serviceKey,
      paymentStatus: 'fully_paid', totalCost: 10000, amountReceived: 10000, paymentMode: 'E2E',
    },
  });
  if (!tres.ok()) throw new Error(`createClientAssignedMatter task failed: ${tres.status()} ${await tres.text()}`);
  const taskId = (await tres.json()).id as string;
  await api.dispose();
  return { taskId, defId };
}

/**
 * #293: a NO-PAYMENT matter (so it waits for admin approval, like every GST
 * return matter the sweep opens) whose first step is pre-assigned to the e2e
 * team member. Created by the MANAGER so the admin who approves it is not the
 * creator. Returns the matter id + def id for teardown.
 */
export async function createPendingTeamStepMatter(): Promise<{ taskId: string; defId: string }> {
  const admin = await apiAs('admin');
  const stamp = Date.now();
  const defId = `e2e-pendingteam-${stamp}`;
  const serviceKey = `e2e-svc-pendingteam-${stamp}`;
  const def = {
    id: defId,
    name: `E2E Pending Team Step ${defId}`,
    initialStep: 1,
    serviceKeys: [serviceKey],
    steps: [
      { stepNumber: 1, title: 'Prepare the return (team)', type: 'step',
        defaultAssigneeUid: env('E2E_TEAM_UID'), transitions: [{ event: 'COMPLETE_STEP', to: 2 }] },
      { stepNumber: 2, title: 'Done', type: 'final' },
    ],
  };
  const dres = await admin.post('/api/workflow-definitions', { data: def });
  if (!dres.ok()) throw new Error(`createPendingTeamStepMatter def failed: ${dres.status()} ${await dres.text()}`);
  await admin.dispose();
  const manager = await apiAs('manager');
  const tres = await manager.post('/api/tasks', {
    data: { clientUid: env('E2E_CLIENT_UID'), serviceKey, paymentStatus: 'not_paid' },
  });
  if (!tres.ok()) throw new Error(`createPendingTeamStepMatter task failed: ${tres.status()} ${await tres.text()}`);
  const taskId = (await tres.json()).id as string;
  await manager.dispose();
  return { taskId, defId };
}

/** Delete a workflow definition by id (admin). Best-effort teardown. */
export async function deleteDefinition(id: string): Promise<void> {
  if (!id) return;
  try {
    const api = await apiAs('admin');
    await api.delete(`/api/workflow-definitions/${id}`);
    await api.dispose();
  } catch { /* best-effort */ }
}

/** Create a fresh unregistered contact lead (for E08-S06). Returns id + name + email
 *  (email lets a test that CONVERTS the lead clean up the resulting client). */
export async function createLead(): Promise<{ id: string; fullName: string; email: string }> {
  const api = await apiAs('admin');
  const fullName = `E2E Lead ${Date.now().toString().slice(-6)}`;
  // On the test-accounts domain: converting a lead creates a sign-in account,
  // and the QA environment refuses to create one on any other domain.
  const email = `e2e-lead-${Date.now()}@legalterminus.test`;
  const res = await api.post('/api/leads', {
    data: { fullName, email, phone: '9990001112', sourceLabel: 'E2E' },
  });
  if (!res.ok()) throw new Error(`createLead failed: ${res.status()} ${await res.text()}`);
  const body = await res.json();
  await api.dispose();
  return { id: body.id as string, fullName, email };
}

/** Delete a lead by id (admin). Best-effort. */
export async function deleteLead(id: string): Promise<void> {
  if (!id) return;
  try {
    const api = await apiAs('admin');
    await api.delete(`/api/leads/${id}`);
    await api.dispose();
  } catch { /* best-effort */ }
}

/** Create a manager-owned matter that is pending admin approval (for approval tests). */
export async function createPendingMatter(): Promise<string> {
  const serviceKey = await resolveServiceKey();
  // #47 removed manager-created approval; the remaining approval trigger is
  // NO PAYMENT (#51). Omitting paymentStatus defaults to not_paid →
  // pending_admin_approval, which is what these approval tests need.
  const api = await apiAs('manager');
  const res = await api.post('/api/tasks', {
    data: { clientUid: env('E2E_CLIENT_UID'), serviceKey, paymentStatus: 'not_paid' },
  });
  if (!res.ok()) throw new Error(`createPendingMatter failed: ${res.status()} ${await res.text()}`);
  const body = await res.json();
  await api.dispose();
  return body.id as string;
}

/**
 * A workflow whose step IDs are NON-CONTIGUOUS and run past the step count —
 * exactly what real editing produces, because a new step takes `max + 1` and a
 * number is never reused (E23-S03).
 *
 * Every other fixture builds tidy 1..N ids, which is why step-number-as-position
 * bugs (#117, #55, #189) survived a green suite. Progress and ordering logic must
 * be exercised against THIS shape.
 */
export async function createGappedDefinition(serviceKey?: string): Promise<string> {
  const api = await apiAs('admin');
  const id = `e2e-gap-${Date.now()}`;
  const res = await api.post('/api/workflow-definitions', {
    data: {
      id,
      name: `E2E Gapped ${id}`,
      initialStep: 5,
      serviceKeys: serviceKey ? [serviceKey] : [],
      steps: [
        { stepNumber: 5, title: 'Kickoff', type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 17 }] },
        { stepNumber: 17, title: 'Middle', type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 31 }] },
        { stepNumber: 31, title: 'Late', type: 'step', transitions: [{ event: 'COMPLETE_STEP', to: 46 }] },
        { stepNumber: 46, title: 'Done', type: 'final' },
      ],
    },
  });
  if (!res.ok()) throw new Error(`createGappedDefinition failed: ${res.status()} ${await res.text()}`);
  await api.dispose();
  return id;
}

/* ── #196/#197: Reporting-module access ──────────────────────────────────────
 * The grant table is the FIRM's real configuration (this suite runs against the
 * live project), so a spec must snapshot it and put it back — never leave a
 * test grant behind. */
export type SectionGrants = Record<string, Record<string, 'view' | 'edit'>>;

export async function getReportingGrants(): Promise<SectionGrants> {
  const api = await apiAs('admin');
  const res = await api.get('/api/marketing/access');
  if (!res.ok()) throw new Error(`getReportingGrants failed: ${res.status()}`);
  const body = await res.json();
  await api.dispose();
  return body.grants as SectionGrants;
}

export async function setReportingGrants(grants: SectionGrants): Promise<void> {
  const api = await apiAs('admin');
  const res = await api.put('/api/marketing/access', { data: { sections: grants } });
  if (!res.ok()) throw new Error(`setReportingGrants failed: ${res.status()} ${await res.text()}`);
  await api.dispose();
}

/** Grant one uid a level on some sections, on top of a snapshot. */
export function withGrant(base: SectionGrants, uid: string, levels: Record<string, 'view' | 'edit' | null>): SectionGrants {
  const next: SectionGrants = JSON.parse(JSON.stringify(base));
  for (const [section, level] of Object.entries(levels)) {
    next[section] = { ...(next[section] ?? {}) };
    if (level) next[section][uid] = level; else delete next[section][uid];
  }
  return next;
}

/* ── #210 / #217: worksheets ─────────────────────────────────────────────────
 * Records and column settings live in QA's real data, so every spec tags what it
 * creates with a per-run marker, deletes it afterwards, and puts any column
 * change back exactly as it found it. */
export interface WsRecordLite { id: string; sheets: string[]; values: Record<string, string | number | null> }
export interface WsSheetLite {
  key: string; label: string; linkedServices: string[];
  columns: {
    key: string; label: string; hidden: boolean; type: string; builtIn: boolean; options?: string[];
    /** #280: a staff column's people (uid + name). */
    choices?: { value: string; label: string; active: boolean }[];
  }[];
  serial?: boolean;
  /** LT #398: columns filled from the linked matters' tasks. */
  filledFrom?: Record<string, { kind: 'step_done' | 'step_filing_date' | 'step_value'; step: number; field?: string }>;
}

/** Every record of a sheet (all pages). */
export async function listWorksheet(role: RoleKey, sheet: string): Promise<WsRecordLite[]> {
  const api = await apiAs(role);
  const out: WsRecordLite[] = [];
  let cursor: string | null = null;
  try {
    do {
      const res: APIResponse = await api.get(`/api/worksheets/sheets/${sheet}/records?limit=500${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
      if (!res.ok()) throw new Error(`listWorksheet ${sheet} failed: ${res.status()}`);
      const body = (await res.json()) as { data: WsRecordLite[]; nextCursor: string | null };
      out.push(...body.data);
      cursor = body.nextCursor;
    } while (cursor);
  } finally { await api.dispose(); }
  return out;
}

export async function createWorksheetRecord(sheet: string, values: Record<string, string | number>, sheets?: string[]): Promise<WsRecordLite> {
  const api = await apiAs('admin');
  const res = await api.post(`/api/worksheets/sheets/${sheet}/records`, { data: { values, ...(sheets ? { sheets } : {}) } });
  if (!res.ok()) throw new Error(`createWorksheetRecord failed: ${res.status()} ${await res.text()}`);
  const body = await res.json();
  await api.dispose();
  return body;
}

/** Delete every record of `sheet` whose `field` contains `marker`. */
export async function deleteWorksheetRecordsMatching(sheet: string, field: string, marker: string): Promise<void> {
  const rows = await listWorksheet('admin', sheet);
  const api = await apiAs('admin');
  for (const r of rows) {
    if (String(r.values[field] ?? '').includes(marker)) await api.delete(`/api/worksheets/sheets/${sheet}/records/${r.id}`);
  }
  await api.dispose();
}

export async function getWorksheetSheet(module: 'trademark' | 'company' | 'gst_return', sheet: string): Promise<WsSheetLite> {
  const api = await apiAs('admin');
  const res = await api.get(`/api/worksheets/modules/${module}`);
  if (!res.ok()) throw new Error(`getWorksheetSheet failed: ${res.status()}`);
  const body = await res.json();
  await api.dispose();
  return body.sheets.find((s: WsSheetLite) => s.key === sheet);
}

/** Put a sheet's columns back to a snapshot taken with getWorksheetSheet. */
export async function restoreWorksheetColumns(snapshot: WsSheetLite): Promise<void> {
  const api = await apiAs('admin');
  const res = await api.put(`/api/worksheets/sheets/${snapshot.key}/columns`, {
    data: {
      columns: snapshot.columns.map((c) => ({ key: c.key, label: c.label, hidden: c.hidden })),
      linkedServices: snapshot.linkedServices, filledFrom: snapshot.filledFrom ?? {},
    },
  });
  if (!res.ok()) throw new Error(`restoreWorksheetColumns failed: ${res.status()} ${await res.text()}`);
  await api.dispose();
}

/** #280 / #279: put one dropdown column's choices back to a snapshot. */
export async function restoreWorksheetOptions(sheet: string, field: string, options: string[]): Promise<void> {
  const api = await apiAs('admin');
  const res = await api.put(`/api/worksheets/sheets/${sheet}/options/${field}`, { data: { options } });
  if (!res.ok()) throw new Error(`restoreWorksheetOptions failed: ${res.status()} ${await res.text()}`);
  await api.dispose();
}
