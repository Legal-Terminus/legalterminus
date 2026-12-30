---
title: Legal-Terminus Portal — Epics & Stories
version: 1.0
date: 2026-05-31
author: Winston (BMAD Architect Agent)
status: In progress — Phase 1 substantially complete (status reconciled against code 2026-06-21)
stepsCompleted: ["validate-prerequisites", "gather-context", "decompose-epics", "write-stories", "sprint-plan", "status-reconciliation-2026-06-21"]
---

# Legal-Terminus Portal — Epics & User Stories

**Project**: Legal-Terminus Portal  
**Stack**: Vite + React 19 + TypeScript (`Portal/`), Node.js/Express ES Modules (`backend/`), Firebase Auth + Firestore + Storage, XState v5, Tailwind CSS, TanStack Query, Zustand  
**Roles**: `admin | manager | team_member | client`  
**Phase 1 scope**: Company Incorporation workflow only (41 steps), responsive web app  
**Phase 2**: Trademark, GST, UDYAM workflows + Capacitor mobile wrapper  
**Spec reference**: `spec.md` (17 user stories) | **Architecture reference**: `_bmad-output/planning-artifacts/architecture.md`

---

## Vocabulary (UI labels vs. code) — set 2026-06-13

The data model is unchanged; only **user-facing labels** differ from code identifiers to avoid
the task/workflow confusion. Canonical mapping:

| Concept | Code identifier (unchanged) | Staff UI label | Client UI label |
|---|---|---|---|
| Workflow template/definition | `workflowDefinition`, `workflowDefinitions` | **Workflow** | (not shown) |
| A client's running instance | `task`, `tasks` collection, `/api/tasks` | **Matter** (a client case) | **Service** |
| A unit of work within an instance | `step`, `tasks/{id}/steps` | **Task** (the steps are the tasks staff do) | **Step** |

So: a **Workflow** is instantiated as a **Matter** (client case) made of **Tasks** (steps). Clients
see their Matter as a **Service** with **Steps**. Code keeps `task` = the instance (matches the
~80 existing spec references and `/api/tasks`); we did NOT rename the data model. Implemented via
role-aware page copy, a nav label override (`/tasks`: staff "Matters", client "My Services"), and
split dashboard tiles.

---

## Story ID Convention

`E{epic}-S{story}` — e.g. `E01-S02` = Epic 1, Story 2.

## Priority Legend

| Code | Meaning |
|---|---|
| P1 | Must-have — core value; nothing else works without it |
| P2 | High-value — significant feature; blocks dependent epics |
| P3 | Nice-to-have — explicitly required but not on the critical path |

## Complexity Legend

| Code | T-shirt | Rough Effort |
|---|---|---|
| S | Small | 0.5–1 day |
| M | Medium | 1–3 days |
| L | Large | 3–5 days |
| XL | X-Large | 5–8 days |

---

## Epic Overview

| Epic | Title | Phase | Stories |
|---|---|---|---|
| E-01 | Foundation & Auth | Phase 1 | E01-S01 – E01-S04 |
| E-02 | Workflow Engine | Phase 1 | E02-S01 – E02-S04 |
| E-03 | Task Management | Phase 1 | E03-S01 – E03-S05 |
| E-04 | Client Portal | Phase 1 / 2 | E04-S01 – E04-S08 |
| E-05 | Document Cycle | Phase 1 / 2 | E05-S01 – E05-S04 |
| E-06 | Payments | Phase 1 / 2 | E06-S01 – E06-S04 |
| E-07 | Notifications & Email | Phase 1 / 2 | E07-S01 – E07-S05 |
| E-08 | Reports & Master Sheet | Phase 1 / 2 | E08-S01 – E08-S06 |
| E-09 | User & Client Management | Phase 1 / 2 | E09-S01 – E09-S05 |
| E-10 | Workflow Configuration | Phase 1 / 2 | E10-S01 – E10-S03 |
| E-11 | Matter Creation, Pre-Assignment, Priority & UI Platform | Phase 1 | E11-S01 – E11-S08 |
| E-12 | Client vs Internal View Separation | Phase 1 | E12-S01 – E12-S03 |
| E-13 | Per-Step ETAs & SLA Tracking | Phase 1 / 2 | E13-S01 – E13-S05 |
| E-14 | Matter Detail UX — Collapsible/Resizable Panels, Header Compaction, Table Wrap & Activity History | Phase 2 | E14-S01 – E14-S06 |
| E-15 | Document Naming & Step Configuration (Visibility, Status/Notes, Descriptions) | Phase 2 | E15-S01 – E15-S04 |
| E-16 | Comment Draft Autosave | Phase 2 | E16-S01 |
| E-17 | Professional Assignment on Matters | Phase 2 | E17-S01 |
| E-18 | Centralized Reporting Module | Phase 2 | E18-S01 – E18-S11 |
| E-19 | Client 360 (Per-Client Status for Staff) | Phase 2 | E19-S01 – E19-S03 |
| E-20 | Dashboard Cockpits | Phase 2 | E20-S01 – E20-S02 |
| E-21 | Public API v1 & Webhooks | Phase 2 | E21-S01 – E21-S04 |
| E-22 | Matters Board & Global Search | Phase 2 | E22-S01 – E22-S02 |
| E-23 | Quality Fixes & Backend Test Runner | Phase 2 | E23-S01 – E23-S04 |

---

## E-01 — Foundation & Auth

**Goal**: Stand up the `Portal/` Vite + React 19 + TypeScript application with Firebase Auth, role-aware routing, and the full app shell so that every subsequent epic can build on a stable, authenticated scaffold.

---

### E01-S01 — Portal Project Scaffold [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-3 (prerequisite) | **Dependencies**: none

**Rationale**: The entire portal lives in `Portal/`. This story creates the Vite + React 19 + TypeScript project, installs all dependencies (TanStack Query, XState v5, Zustand, Tailwind CSS, React Router v7, Firebase SDK v10), and establishes the exact directory structure defined in the architecture (`pages/`, `components/`, `api/`, `workflows/`, `hooks/`, `store/`, `lib/`, `types/`).

**Acceptance Criteria**:
- `Portal/` is a Vite + React 19 TypeScript project; `npm run dev` starts the dev server without errors on port 5173.
- All dependencies are installed and importable: `react-router-dom` v7, `@tanstack/react-query` v5, `xstate` v5, `zustand`, `firebase` v10, `tailwindcss`.
- `Portal/src/lib/firebase.ts` initialises Firebase app with env vars from `.env.local`; `getAuth()`, `getFirestore()`, `getStorage()` are exported.
- `Portal/src/lib/queryClient.ts` exports a singleton `QueryClient`.
- Directory skeleton exists: `pages/`, `components/layout/`, `workflows/configs/`, `workflows/shared/`, `hooks/`, `api/`, `store/`, `types/`.
- `tailwind.config.ts` is configured; a basic Tailwind class renders correctly in `App.tsx`.

**Backend endpoints needed**: None for this story.

**Frontend screens/components**:
- `Portal/` project root (vite.config.ts, tsconfig.json, index.html, package.json)
- `Portal/src/lib/firebase.ts`
- `Portal/src/lib/queryClient.ts`
- `Portal/src/App.tsx` (placeholder root)
- `Portal/src/main.tsx`

---

### E01-S02 — Firebase Auth Integration: Email/Password, Google Sign-In, Signup & Forgot Password [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-1, US-3 | **Dependencies**: E01-S01

**Status**: ✅ IMPLEMENTED with Hybrid Auth System (2026-06-01)

**Rationale**: All portal screens require authentication. This story wires up:
- Email/password login with Firebase Auth
- Google OAuth sign-in (federated identity)
- Client self-signup (email/password)
- Forgot password / reset link flow
- Zustand `authStore` with decoded user + role claim
- Typed `apiFetch` client injecting Bearer tokens on every call
- **NEW: Hybrid auth system supporting 3 user onboarding scenarios with email-based sync**

**Acceptance Criteria**:
- `LoginPage.tsx` — email/password form + "Sign in with Google" button; successful login stores Firebase user in `authStore` and redirects to role dashboard.
- `SignupPage.tsx` — client self-signup form (email, password, full name, mobile, optional business name); calls `POST /api/auth/register` after Firebase Auth account creation; shows "Check your email" confirmation.
- `ForgotPasswordPage.tsx` — email form; calls Firebase `sendPasswordResetEmail`; shows confirmation and link to return to login.
- `Google OAuth` — configured in Firebase Console; redirect back to `http://localhost:5173/login` after sign-in.
- `Portal/src/store/authStore.ts` — `onAuthStateChanged` populates `{ user, role, loading }`.
- `Portal/src/hooks/useAuth.ts` — exports `{ user, role, loading, isAuthenticated }` by reading role from Firestore `/users/{uid}` document.
- `Portal/src/api/client.ts` — `apiFetch<T>()` injects `Authorization: Bearer <token>` from `currentUser.getIdToken()` on every call (auto-refreshes if expired).
- `setPersistence(auth, browserLocalPersistence)` called on app mount (survives page refresh).
- Logout clears `authStore` and redirects to `/login`.

**Hybrid Auth System — 3 Scenarios** (NEW 2026-06-01):
1. **Scenario 1: New Self-Signup (Email/Google)** → User without admin record → Creates with role='client'
2. **Scenario 2: Admin Creates Team Member** → Admin creates joe@gmail.com with role='manager' → Joe receives password reset email → On login, role is preserved
3. **Scenario 3: Admin + Google Merge** → Admin creates joe@gmail.com → Joe signs in via Google → Email-based Firestore lookup → Role preserved, profile synced, account linking attempted

**Implementation Notes** (Updated 2026-06-13):
- ✅ Hybrid auth system fully implemented in backend auth flow
- ✅ `POST /api/auth/register` now implements email-based search:
  - Searches Firestore by email FIRST (for admin-created users)
  - If found: UPDATEs with provider sync, PRESERVEs role, tracks authProviders
  - If not found: CREATEs as 'client'
  - Returns scenario type for debugging: 'admin-created-merge' or 'new-self-signup'
- ✅ LoginPage passes `provider: 'email'` or `provider: 'google'` parameter to registration endpoint
- ✅ Firestore fields: `authProviders[]` (tracks ['email'] or ['google'] or ['email','google']), `signInMethod` ('email'|'google'|'both')
- ✅ Profile sync on Google signin: name, mobile, profilePictureUrl synced from Google provider
- ✅ Custom claims set automatically on role changes: `admin.auth().setCustomUserClaims(uid, { role })`
- ✅ Firebase import fixed in auth.routes.js: Added `import { getDb }` for Firestore queries
- Role is stored in **Firestore** `/users/{uid}` document (not Firebase custom claims) for easier development testing
- Backend `POST /api/auth/register` creates user document with `role: "client"` by default (or admin-assigned role if found)
- `useAuthListener()` reads role from Firestore via `getDoc(doc(db, 'users', uid))` instead of `getIdTokenResult().claims`
- This allows changing role directly in Firestore console for testing without needing Firebase Console custom claims UI
- ✅ BUG FIX (2026-06-13): `upsertUser` UPDATE path — `authProviders` now derived from Firebase Auth `providerData` when no Firestore doc exists yet, instead of incorrectly defaulting to `['email']` (broke Google-only users)
- ✅ BUG FIX (2026-06-13): Firebase Auth `providerId: 'password'` now correctly mapped to `'email'` (was left as `'password'`, causing spurious password-reset emails for existing email/password users)
- ✅ BUG FIX (2026-06-13): `createdAt` is now written on first Firestore doc creation even when going through the UPDATE path (e.g. Firebase Auth user with no prior Firestore doc)
- ✅ BUG FIX (2026-06-13): `setCustomUserClaims` wrapped in try/catch on UPDATE path — gracefully handles edge case where UID has no Firebase Auth account yet (Firestore-only placeholder); claims are set on next login

**Backend endpoints needed**:
- ✅ `POST /api/auth/register` — creates `users/{uid}` with role; searches by email for admin-created users; accepts { fullName, email?, mobile?, businessName?, state?, provider }
- ✅ `GET /api/auth/me` — verify token, return decoded claims + Firestore profile

**Frontend screens/components**:
- `Portal/src/pages/auth/LoginPage.tsx` — email/password form + Google button
- `Portal/src/pages/auth/SignupPage.tsx` — client registration form
- `Portal/src/pages/auth/ForgotPasswordPage.tsx` — password reset flow
- `Portal/src/store/authStore.ts`
- `Portal/src/hooks/useAuth.ts`
- `Portal/src/api/client.ts`

---

### E01-S03 — Role-Based Routing & Protected Routes [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-1, US-2, US-3 | **Dependencies**: E01-S02

**Rationale**: Every page in the portal has a defined set of allowed roles (architecture §2.2). `ProtectedRoute` enforces both auth state and role. `RoleRedirect` sends each role to its home dashboard on login.

**Acceptance Criteria**:
- `Portal/src/routes/index.tsx` — `createBrowserRouter` defines all routes listed in architecture §2.2 route tree; placeholder page components are used where the real page doesn't exist yet.
- `ProtectedRoute.tsx` redirects unauthenticated users to `/login`; users with insufficient role see `/unauthorized`.
- `RoleRedirect.tsx` — `/dashboard` redirects to `/dashboard/admin`, `/dashboard/manager`, `/dashboard/team-member`, or `/dashboard/client` based on role.
- Route `/workflow-settings` is `admin`-only; attempting access as `manager` redirects to `/unauthorized`.
- Route `/reports/*` allows `admin` and `manager` only (except `/reports/client-delays` which allows `client`).
- `useRequireRole` hook redirects programmatically if role does not match; exported from `Portal/src/hooks/useRequireRole.ts`.

**Backend endpoints needed**: None (routing is client-side only).

**Frontend screens/components**:
- `Portal/src/routes/index.tsx`
- `Portal/src/routes/ProtectedRoute.tsx`
- `Portal/src/routes/RoleRedirect.tsx`
- `Portal/src/hooks/useRequireRole.ts`
- `Portal/src/pages/auth/UnauthorizedPage.tsx` (simple 403 screen)

---

### E01-S04 — App Shell, Sidebar & Layout [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-1, US-2 | **Dependencies**: E01-S03

**Rationale**: All authenticated pages share the `AppShell` (top nav + sidebar). The sidebar is role-aware — clients see only their tabs; admins see all. The `NotificationBell` shows the unread count badge and links to `/notifications`.

**Acceptance Criteria**:
- `AppShell.tsx` wraps all authenticated routes; renders `Sidebar` on the left and a top navbar.
- `Sidebar.tsx` — navigation items are conditionally rendered by role; `client` sees: Tasks, Documents, Payments, Notifications, Services; `team_member` sees: My Queue, Tasks, Notifications; `admin/manager` see: Dashboard, Tasks, Clients, Users, Reports, Workflow Settings (admin only), Notifications.
- `NotificationBell.tsx` — shows a badge with unread count; count is driven by the `useNotifications` hook (Firestore real-time listener on `notifications/{uid}/items` where `read == false`); clicking navigates to `/notifications`.
- Active route is highlighted in the sidebar.
- Sidebar collapses to icon-only on mobile viewport; hamburger toggle works.
- Shared components exist: `ConfirmDialog.tsx`, `LoadingSpinner.tsx`, `ErrorBoundary.tsx`.

**Backend endpoints needed**: `GET /api/notifications` (needed for bell badge — can be a count endpoint or reuse full list).

**Frontend screens/components**:
- `Portal/src/components/layout/AppShell.tsx`
- `Portal/src/components/layout/Sidebar.tsx`
- `Portal/src/components/layout/NotificationBell.tsx`
- `Portal/src/components/shared/ConfirmDialog.tsx`
- `Portal/src/components/shared/LoadingSpinner.tsx`
- `Portal/src/components/shared/ErrorBoundary.tsx`
- `Portal/src/hooks/useNotifications.ts`

---

## E-02 — Workflow Engine

**Goal**: Implement the XState v5 Company Incorporation machine, the backend transition endpoint, and task creation with config-layer merge so that workflow state is reliably instantiated, persisted, and advanced through all 41 steps including payment gates, parallel groups, and resubmission branches.

> **⚠️ STATUS UPDATE (2026-06-13) — workflows are DATA-DRIVEN; see architecture.md §1.3.**
> - **E02-S01 (machine):** ✅ done, but **re-architected from code to data.** The 41-step
>   incorporation machine now lives as a Firestore **definition** (`workflowDefinitions/company-incorporation`)
>   compiled to XState at runtime by the shared `compileDefinition.js` (verified behaviourally
>   equivalent). New flows are documents, not code files. The hardcoded `companyIncorporation.machine.ts`
>   is retained only as the seed source; the spec's parallel `incorporation_docs` region and the
>   `__tests__` Vitest file are NOT implemented (incorporation modelled as linear+branch).
> - **E02-S03 (task creation):** ✅ **`POST /api/tasks`** built (admin/manager, Zod-validated). Creates a
>   task from the compiled definition; pins `workflowDefinitionId`+`workflowVersion` (immutable per task);
>   writes per-step instance state to a `tasks/{id}/steps/{n}` **subcollection** (+ denormalized `totalSteps`).
>   "Config-layer merge" is now "instance state from definition steps."
> - **E02-S02 (transition endpoint):** ⏳ NOT built yet — `POST /api/tasks/:id/transition` is **Phase 2**
>   (step execution). Tasks can be created/assigned but not yet advanced.
> - **E03-S03 (task creation UI):** ✅ Entry point is **"Assign Service" on the client profile**
>   ([ClientForm.tsx](../../Portal/src/components/users/ClientForm.tsx)) → lists workflow-backed services →
>   creates the task; appears in the Tasks list ([TasksPage.tsx](../../Portal/src/pages/tasks/TasksPage.tsx)).
> - **Assignment:** `step.assignedRole` (role, from definition) vs `task/step.assignedTo` (user UID). Today
>   `assignedTo` is **null** on create — assigning to a specific user/role is **Phase 4**, not built.

---

### E02-S01 — XState Machine — Company Incorporation (Code Layer) [Phase 1]

**Priority**: P1 | **Complexity**: XL | **Linked spec story**: US-3, US-6 | **Dependencies**: E01-S01

**Rationale**: The machine is the authoritative source of workflow topology. All 41 steps, payment guards, parallel regions, branch decisions, and resubmission loops must be modelled before any step execution can be tested. This is the highest-complexity story in the project.

**Acceptance Criteria**:
- `Portal/src/workflows/configs/companyIncorporation.machine.ts` — `createMachine({...})` covers all 41 states as outlined in the spec workflow definition (§ "Company Incorporation").
- `Portal/src/workflows/shared/types.ts` — exports `WorkflowContext`, `PaymentStatus`, `TaskStatus`, `StepMetadata`, and the full `WorkflowEvent` union type (all events from architecture §4.3).
- `Portal/src/workflows/shared/guards.ts` — exports `paymentGateGuard`, `partPaymentAllowedGuard`, `adminOverrideGuard`, `clientApprovalPendingGuard`, `allParallelCompleteGuard`.
- `Portal/src/workflows/shared/actors.ts` — exports `documentReviewActor` (fromCallback), `emailTriggerActor` (fromPromise).
- `Portal/src/workflows/shared/actions.ts` — exports `sendEmailAction`, `writeAuditAction`, `setCurrentStepAction`, `markTaskCompleted`, `setPaymentBlinkingIndicator`.
- Steps 22–26 carry `allowedWithoutPayment = true` context; the machine does not block on them when `paymentStatus == 'part_paid'`.
- The incorporation_docs compound state uses `type: 'parallel'` with doc_preparation and form_fill regions; `onDone` fires only when both complete.
- Resubmission branch from `resubmission_branch` transitions to `name_collection` (for new name) or `resubmission_docs` (for documentation), incrementing `resubmissionCount` in context.
- Unit tests (Vitest) verify: initial state is `payment_gate`; `RECORD_PAYMENT` with `fully_paid` transitions to `work_assignment`; `BRANCH_DECISION({ branch: 'new_name' })` transitions back to `name_collection`.

**Backend endpoints needed**: None (this is the shared machine config — used by both frontend and backend).

**Frontend screens/components**:
- `Portal/src/workflows/configs/companyIncorporation.machine.ts`
- `Portal/src/workflows/shared/types.ts`
- `Portal/src/workflows/shared/guards.ts`
- `Portal/src/workflows/shared/actors.ts`
- `Portal/src/workflows/shared/actions.ts`
- `Portal/src/workflows/configs/__tests__/companyIncorporation.test.ts` (Vitest unit tests)

---

### E02-S02 — Backend Transition Endpoint [Phase 1]

**Priority**: P1 | **Complexity**: L | **Linked spec story**: US-3 | **Dependencies**: E02-S01

**Rationale**: `POST /api/tasks/:taskId/transition` is the core engine call. It hydrates the persisted snapshot, sends the XState event, persists the new snapshot atomically with step status updates, and fires notification side-effects.

**Acceptance Criteria**:
- `POST /api/tasks/:taskId/transition` — accepts `{ event: { type, ...payload } }`; requires roles `admin | manager | team_member` (clients may only send client-specific events: `CLIENT_APPROVE`, `CLIENT_REJECT`, `REQUEST_CORRECTION`).
- Backend imports the correct machine via `getMachineForWorkflow(workflowId)` (supports `company_incorporation` in Phase 1).
- `createActor(machine, { snapshot: taskDoc.machineSnapshot })` hydrates the actor; `actor.send(event)` fires the event; `actor.getPersistedSnapshot()` captures the new snapshot.
- Firestore batch: updates `tasks/{taskId}` (`machineSnapshot`, `currentStepNumber`, `updatedAt`) AND all affected `taskSteps/{taskId}/steps/{stepId}` status fields atomically.
- `applySnapshotDiffToSteps` derives which steps changed from `active → completed` and which changed from `pending → active` and writes those updates.
- `triggerNotificationsForTransition` is called fire-and-forget after the batch commits.
- `ADMIN_OVERRIDE_PAYMENT` event is only accepted if `req.user.role === 'admin'`; otherwise returns HTTP 403.
- Returns `{ success: true, data: { snapshot: newSnapshot } }`.
- Invalid event types or events rejected by guards return `{ success: false, error: "...", code: "GUARD_FAILED" }` with HTTP 400.

**Backend endpoints needed**:
- `POST /api/tasks/:taskId/transition`

**Frontend screens/components**: None (backend only — frontend integration tested in E03-S02).

---

### E02-S03 — Task Creation Endpoint (Config Layer Merge) [Phase 1]

**Priority**: P1 | **Complexity**: L | **Linked spec story**: US-3 | **Dependencies**: E02-S01

**Rationale**: `POST /api/tasks` reads the Firestore config layer, instantiates the XState machine with `stepMetadata` populated, and writes the task + all step documents in one Firestore batch. Nothing in the portal works until tasks exist.

**Acceptance Criteria**:
- `POST /api/tasks` — accepts `{ clientUid, workflowType, paymentStatus, amountTotal, assignedTo? }`; allowed roles: `admin | manager | team_member`.
- Backend reads all `workflowTemplates/{workflowType}/steps` documents and builds `stepMetadata` map.
- `createActor(machine, { input: { taskId, clientUid, paymentStatus, stepMetadata } })` is called; `actor.start()` produces the initial snapshot.
- Firestore batch writes: `tasks/{taskId}` (full task doc + `machineSnapshot`) + one `taskSteps/{taskId}/steps/{stepId}` document per step (status `active` for the initial step(s), `pending` for all others).
- If `paymentStatus === 'not_paid'` and creator is `manager` → task `status = 'pending_admin_approval'`; admin notified.
- If creator is `team_member` → task `status = 'pending_manager_approval'`; all managers notified.
- Task ID is auto-generated (Firestore `doc().id`); returned in response as `{ success: true, data: { taskId } }`.
- `POST /api/tasks/:taskId/approve` — admin/manager approves a pending task; XState machine is advanced to `work_assignment`; notifies creator and client.
- `POST /api/tasks/:taskId/reject` — admin/manager rejects with reason; task `status = 'rejected'`; creator notified.

**Backend endpoints needed**:
- `POST /api/tasks`
- `POST /api/tasks/:taskId/approve`
- `POST /api/tasks/:taskId/reject`

**Frontend screens/components**: None (backend only — frontend UI in E03-S03).

---

### E02-S04 — Conditional Branching & Resubmission Loop [Phase 1]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-6 | **Dependencies**: E02-S02

> **✅ BUILT (status reconciled 2026-06-21).** `transitionTask` handles `BRANCH_DECISION` and the
> `GOVT_REJECT`/resubmission events end-to-end through `POST /api/tasks/:taskId/transition`; the persisted
> XState snapshot drives step (re)activation, and conditional-branch steps that don't apply on a given
> path are skipped. Branch decision is surfaced as a UI affordance on the step hero. Edge coverage exists
> via `Portal/e2e/step-execution.spec.ts`.

**Rationale**: Resubmissions from government departments are common in Indian regulatory filings. The machine topology supports them (story E02-S01), but this story validates the end-to-end flow through the backend transition endpoint including branch decision UI affordances.

**Acceptance Criteria**:
- `BRANCH_DECISION { branch: "new_name" }` event fired via `POST /api/tasks/:taskId/transition` — machine snapshot transitions to `name_collection` compound state; `resubmissionCount` is incremented in context; step status correctly reflects active = step 6.
- `BRANCH_DECISION { branch: "documentation" }` — machine transitions to `resubmission_docs`; correct steps become active.
- Delay count for "Due to Department" is incremented in the task context on each resubmission (stored in `WorkflowContext.resubmissionCount`).
- `GET /api/tasks/:taskId/steps` returns the correct `status` for all affected steps after a branch transition (some steps may be re-activated; completed steps retain their history in `auditLog`).
- Frontend `StepDetailPage` (E03-S02) shows a branch-decision selector when the step type is `branch_point`; the decision is sent as the `BRANCH_DECISION` event.

**Backend endpoints needed**:
- `POST /api/tasks/:taskId/transition` (already created in E02-S02 — this story exercises branch events)
- `GET /api/tasks/:taskId/steps`

**Frontend screens/components**:
- `Portal/src/pages/workflow/StepDetailPage.tsx` (branch decision UI section)

---

## E-03 — Task Management

**Goal**: Enable admin and manager to create tasks and manage approval chains; enable team members to view their assigned step queue and execute steps (mark complete, reassign, flag urgent).

> **✅ STATUS UPDATE (2026-06-13) — step execution + matter management built.** (Vocabulary: a
> "Matter" is the running instance; its steps are "Tasks". See the Vocabulary section up top.)
> - **Backend-authoritative execution:** `POST /api/tasks/:id/transition` rebuilds the matter's
>   compiled (pinned) workflow, resumes at the current step, applies the event under engine guards,
>   and persists. Handles `COMPLETE_STEP`, `RECORD_PAYMENT`, `ADMIN_OVERRIDE_PAYMENT`,
>   `BRANCH_DECISION`, `CLIENT_APPROVE/REJECT`, `GOVT_APPROVE/REJECT`. Invalid moves rejected;
>   payment gates enforced. ([tasks.controller.js](../../backend/src/controllers/tasks.controller.js))
> - **Step status lifecycle:** the step left → `completed`; landed-on → `active`. On a forward JUMP,
>   bypassed steps are classified: a satisfied **payment gate** → `completed` (auto-passed, no action
>   needed); a **conditional branch** step that doesn't apply (e.g. 14–19 when Govt approves at 13) →
>   `skipped`. (Inferred from step-number ranges + step type — a known limitation vs. the engine
>   emitting traversed steps directly; fine for the current linear+branch flow.)
> - **Action comments / audit:** events accept an optional `remark` (required on CLIENT_REJECT /
>   GOVT_REJECT); stored on the acted-on step + appended to a `tasks/{id}/events` audit subcollection.
> - **Task detail UI:** role-branched 3-tab (Steps/Documents/Payments); context-aware action buttons
>   derived from the current step's definition; step title + description shown. ([TaskDetailPage.tsx](../../Portal/src/pages/tasks/TaskDetailPage.tsx))
> - **Matters list:** scannable rows (client anchor, service, status, payment, progress, recency),
>   search, urgent-first sort; completed matters show "Completed · N of N" (no 9999 leak).
> - **Delete matter (admin-only):** `DELETE /api/tasks/:id` cascades the `steps` + `events`
>   subcollections then the doc (Firestore doesn't cascade). UI: trash action on each Matters row
>   (admin), with confirm + cache invalidation.
> - **Cross-role freshness:** global `refetchOnWindowFocus` + polling on the matters list (15s) and
>   detail (10s) so admin↔client changes appear without a manual refresh (React Query cache is
>   per-browser-context). Real-time `onSnapshot` remains a later option.
> - **Bug fixes:** workflow topology (Govt-approve at 13 → 20; synthetic final step so matters can
>   complete); 9999 sentinel no longer shown; admin override now advances immediately.
> - **My Tasks — consolidated cross-matter worklist (E03-S01):** new staff page surfacing the
>   **active step of every open matter** the user is involved in, as one to-do inbox (no opening
>   matters one by one). `GET /api/tasks/my-steps` returns each open matter's active step enriched
>   with client/service/urgency/recency and bucketed: **Assigned to me** vs **Available to pick up**.
>   Role-scoped (admin/manager see all open matters; team members see matters/steps that are theirs
>   or unassigned). Urgent-first, polled (15s). Nav: "My Tasks" for all staff roles.
>   ([MyTasksPage.tsx](../../Portal/src/pages/tasks/MyTasksPage.tsx), [tasks.controller.js](../../backend/src/controllers/tasks.controller.js) `listMySteps`)
> - **Assignment — step-level AND matter-level (2026-06-14):**
>   - **Step owner:** `PATCH /api/tasks/:id/steps/:n { assignedTo }` assigns the **current step** to a
>     staff user (null → back to the shared pool). Surfaced as a **"Step owner"** picker in the step
>     hero. Routes that step into the assignee's "My Tasks".
>   - **Matter owner:** `PATCH /api/tasks/:id { assignedTo }` assigns the **whole matter** (all steps)
>     to one user and **cascades onto the active step** (without clobbering a step delegated elsewhere).
>     Validates the assignee is staff (rejects clients). Surfaced as a **"Matter owner"** control in the
>     page header. ([tasks.controller.js](../../backend/src/controllers/tasks.controller.js) `patchTask`)
>   - **Team-member routing fixed:** lists/My-Tasks for `team_member` now union *matters assigned to them*
>     ∪ *matters where a step is assigned to them* (collection-group query on `steps.assignedTo`; field
>     override deployed). Previously `assignedTo` was always null so team members saw nothing.
> - **Activity thread (real audit feed):** `GET /api/tasks/:id/events` returns the matter's event history
>   name-enriched (who/what/when + comment), and each entry **references the step acted on** as
>   *phase · Step N · title* (looked up from the pinned definition; events store only the step number).
>   Shown as an **Activity** section on the task detail; clients can read their own matter's thread.
>   ([tasks.controller.js](../../backend/src/controllers/tasks.controller.js) `listTaskEvents`)
> - **Task detail redesign (Option 3 — timeline-centric, 2026-06-14):** replaced the flat stacked-cards
>   view with a clearer hierarchy: left **stage rail** (phases w/ done/total + status dots; collapses to
>   a dropdown on mobile, hidden when a flow has no phases), a **merged hero panel** (step action +
>   Step-owner/Documents in one elevated container), then quieter **Activity** and **Steps** sections.
>   A **"pending-on" summary** ("N remaining · X Our team · Y Client · Z Registrar") + a whose-turn chip
>   ("With our team" / "Waiting on client" / "With registrar") restore the at-a-glance ownership signal.
>   Completed steps are **expandable** (who/when/remark). Matter status shown once in the page header
>   (no in-body duplication). Back is a leading-left link. Responsive desktop ↔ mobile.
> - **Still TODO:** approval-chain management (E03-S04); reassign-with-accept handshake (E03-S02);
>   assignment on matter creation + assigning not-yet-active steps in advance; real document attach (E05).

---

### E03-S01 — Team Member Step Queue [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-2 | **Dependencies**: E02-S02, E01-S04

> **✅ Delivered (2026-06-13) as "My Tasks".** Implemented for **all staff roles** (not just team
> members) as a consolidated cross-matter worklist at `/my-tasks`. Differences from the original
> spec below: the endpoint is `GET /api/tasks/my-steps` (returns each open matter's **active step**,
> not a flat `taskSteps` query); rows are bucketed **Assigned to me / Available to pick up** rather
> than only `assignedTo == me`; freshness is via polling (15s) rather than `onSnapshot` (deferred).
> Step-level `assignedTo` is now writable (see E-03 status block). Reassign-with-accept handshake and
> the "Blocked — Payment Pending" label remain TODO.

**Rationale**: The step queue is the core daily-use screen for team members — the primary replacement for the spreadsheet.

**Acceptance Criteria**:
- `TeamMemberDashboard.tsx` and `TaskListPage.tsx` for `team_member` role — shows only steps where `assignedTo == currentUser.uid`, grouped by client/workflow.
- `GET /api/tasks?assignedTo=me` — backend filters `taskSteps` collection for steps with `assignedTo == req.user.uid` and `status IN ['active', 'blocked']`; returns enriched list including task + client name.
- Steps are grouped by `taskId`; within each task, active steps are shown at the top.
- Blocked steps (payment pending) display a red "Blocked — Payment Pending" label; no complete action is available.
- `useTask` hook (TanStack Query) caches task data under `["tasks", taskId]`; `useRequireRole` guards the page to `team_member | manager | admin`.
- Real-time Firestore `onSnapshot` on `taskSteps/{taskId}/steps` updates the queue without requiring a page refresh.

**Backend endpoints needed**:
- `GET /api/tasks` (with role-based filter: team_member sees only their assigned tasks)
- `GET /api/tasks/:taskId/steps`

**Frontend screens/components**:
- `Portal/src/pages/dashboard/TeamMemberDashboard.tsx`
- `Portal/src/pages/tasks/TaskListPage.tsx` (team_member view)
- `Portal/src/components/tasks/StepCard.tsx`
- `Portal/src/hooks/useTask.ts`

---

### E03-S02 — Step Execution (Complete, Query, Reassign) [Phase 1]

**Priority**: P1 | **Complexity**: L | **Linked spec story**: US-2 | **Dependencies**: E03-S01, E02-S02

> **✅ Reassignment BUILT — DIRECT + audited (revised 2026-06-14).** The "reassign to another team
> member" half of this story is done (the other halves — mark-complete, doc-query — were already covered
> by the transition endpoint + E05 stub).
> - **⚠️ DESIGN CHANGED (2026-06-14):** an earlier accept/decline **handshake** was built then **removed**
>   per user decision — *"we should not need acceptance, but yes record in the activity reassignments
>   also."* Reassignment is now **direct and immediate**: changing the **Step owner** picker on the task
>   detail (admin/manager, or the step's current owner) moves ownership at once.
> - **Audited:** `PATCH /api/tasks/:id/steps/:n { assignedTo }` records a `STEP_REASSIGNED` event in the
>   matter's activity thread ("Reassigned to X (from Y)" / "Unassigned"). Surfaces in the Activity feed.
> - **Removed artifacts:** the `offer`/`accept`/`decline` endpoints, `reassignOffer` step field, the
>   `steps.reassignOffer.toUid` index override, and the My Tasks "Reassignments offered to you" section
>   are all gone.
> - **Still TODO (this story):** "Raise Document Query" (needs E-07 notifications); blocked-step gating.

**Rationale**: A team member must be able to act on steps: mark complete (fires `COMPLETE_STEP` XState event), raise a document query (sends notification to client), and reassign to another team member. These are the three primary daily interactions.

**Acceptance Criteria**:
- `StepDetailPage.tsx` — shows step metadata, current status, assigned team member, deadline countdown, audit log.
- "Mark Complete" button fires `POST /api/tasks/:taskId/transition { event: { type: "COMPLETE_STEP", stepId, completedBy } }`; on success, TanStack Query cache for `["tasks", taskId]` is invalidated; step transitions to `completed` and next step becomes `active`.
- "Raise Document Query" — opens a modal to write a query message; fires `POST /api/notifications` to create an in-app notification for the client with a deep-link to the upload screen.
- "Reassign Step" — opens a team member picker; fires `POST /api/tasks/:taskId/transition { event: { type: "REASSIGN_STEP", stepId, toUid } }`; reassigned member receives a notification with accept/reject options; original assignee retains ownership until accepted.
- Firestore audit entry (`auditLog/{entryId}`) is written by the backend on every `COMPLETE_STEP` event.
- Steps with `status = 'blocked'` (payment gate) show no complete action unless `role === 'admin'`.

**Backend endpoints needed**:
- `POST /api/tasks/:taskId/transition`
- `PATCH /api/tasks/:taskId/steps/:stepId` (for reassign metadata)
- `POST /api/notifications` (document query notification)

**Frontend screens/components**:
- `Portal/src/pages/workflow/StepDetailPage.tsx`
- `Portal/src/components/tasks/StepTimeline.tsx`
- `Portal/src/components/tasks/StepCard.tsx` (complete/reassign actions)

---

### E03-S03 — Admin/Manager Task Creation UI [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-3 | **Dependencies**: E02-S03, E09-S02

**Rationale**: Creating a task is the entry point — the UI that calls `POST /api/tasks`. Admin and manager see a form to select client, workflow, payment status, and assign a team member to the work assignment step.

**Acceptance Criteria**:
- `NewTaskPage.tsx` — form with: client picker (searchable dropdown populated from `GET /api/portal/users?role=client`), workflow selector (`company_incorporation` in Phase 1), payment status (`not_paid | part_paid | fully_paid`), amount total, payment mode (if part/full paid), payment date, assign team member (optional — can be assigned later at step 3).
- On submit, calls `POST /api/tasks`; on success, redirects to `TaskDetailPage` for the new task.
- If submitter is `team_member`, the form also requires uploading payment proof; task submission sets status to `pending_manager_approval`; a banner confirms "Your task is pending manager approval."
- If submitter is `manager` with `not_paid`, a confirmation dialog explains the task will require admin approval before activation.
- `TaskListPage.tsx` (admin/manager view) — shows all tasks with filter/sort by status, service, client, team member; uses TanStack Query with `["tasks", "list"]` cache key; paginated.
- `TaskDetailPage.tsx` — shows task overview (client, workflow, status, payment summary) with three tabs: Steps | Documents | Payments.

**Backend endpoints needed**:
- `POST /api/tasks`
- `GET /api/tasks`
- `GET /api/tasks/:taskId`
- `GET /api/portal/users?role=client` (client picker)
- `GET /api/portal/users?role=team_member` (assignee picker)

**Frontend screens/components**:
- `Portal/src/pages/tasks/NewTaskPage.tsx`
- `Portal/src/pages/tasks/TaskListPage.tsx` (admin/manager view)
- `Portal/src/pages/tasks/TaskDetailPage.tsx`

---

### E03-S04 — Task Approval Workflow [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-13 | **Dependencies**: E03-S03, E07-S01

> **✅ BUILT (2026-06-14) — manager→admin gate; chain is role-derived & extensible.** Scope chosen:
> a **manager-created** matter enters `pending_admin_approval` (first step held `pending`, kept out of
> worklists); an **admin-created** matter activates immediately. (Team-member creation isn't enabled,
> so the team_member→manager leg is N/A today; the `needsApproval` seam in `createTask` extends it.)
> - `POST /api/tasks/:id/approve` (admin) → matter `active`, first step activated, logged `TASK_APPROVED`.
> - `POST /api/tasks/:id/reject` (admin, **reason required**) → matter `rejected`, reason stored + logged.
>   ([tasks.controller.js](../../backend/src/controllers/tasks.controller.js))
> - **Task detail** shows an amber approval banner (admins get Approve / Reject-with-reason; others see
>   a waiting note); a rejected matter shows the reason. **Matters list** has "Awaiting approval" / "rejected"
>   badges. ([TaskDetailPage.tsx](../../Portal/src/pages/tasks/TaskDetailPage.tsx), [TasksPage.tsx](../../Portal/src/pages/tasks/TasksPage.tsx))
> - **Surfaced as worklist items (E11-S04):** approval to-dos appear in My Tasks + a dashboard widget;
>   approver is role-derived via `canApprove(user, matter)` (admin today, extensible). Notifications/email
>   on submit deferred to E-07. New statuses added: `pending_admin_approval`, `rejected`.

**Rationale**: The approval chain (team_member → manager → admin) is a core business process. Without it, tasks created by non-admins cannot be activated.

**Acceptance Criteria**:
- When a `team_member` submits a task, all managers receive an in-app notification linking to the task detail; task card shows `pending_manager_approval` badge.
- Manager's task list highlights pending-approval tasks; "Approve" and "Reject (with reason)" buttons are visible on the task detail when `status = 'pending_manager_approval'` and `role = 'manager | admin'`.
- `POST /api/tasks/:taskId/approve` — transitions task to `active`; fires `TASK_APPROVED` XState event; notifies team_member and client.
- `POST /api/tasks/:taskId/reject` — transitions task to `rejected`; notifies submitter with reason; submitter can revise and resubmit (PUT to same task with status reset to draft).
- When a `manager` submits a task with `not_paid`, admins are notified; admin-only approval controls appear.
- Escalation: if an approval is pending for > 24 hours, a reminder notification is sent to the approver (scheduled via Cloud Scheduler or a Firestore TTL-triggered function — implementation detail TBD at dev time).

**Backend endpoints needed**:
- `POST /api/tasks/:taskId/approve`
- `POST /api/tasks/:taskId/reject`
- `PATCH /api/tasks/:taskId` (for resubmission after rejection)

**Frontend screens/components**:
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (approval action buttons)
- `Portal/src/pages/dashboard/AdminDashboard.tsx` (pending approvals section)
- `Portal/src/pages/dashboard/ManagerDashboard.tsx` (pending approvals section)

---

### E03-S05 — Urgent Task Flagging [Phase 1]

**Priority**: P3 | **Complexity**: S | **Linked spec story**: US-10 | **Dependencies**: E03-S01

**Rationale**: Urgent flagging is explicitly required and is a simple field toggle, but it is a P3 (non-blocking for core workflow).

**Acceptance Criteria**:
- Admin and manager see a "Mark Urgent" toggle on `StepDetailPage` and `TaskDetailPage`; team_member and client see an `UrgentBadge` but cannot toggle.
- `PATCH /api/tasks/:taskId/steps/:stepId { isUrgent: true }` — writes `isUrgent = true` to the step document; real-time Firestore update propagates to all open sessions viewing that step.
- `PATCH /api/tasks/:taskId { isUrgent: true }` — marks the entire task urgent.
- `UrgentBadge.tsx` — red blinking border indicator; shown on `StepCard`, `TaskListPage` row, and client `TaskDetailPage`.
- On step completion, `isUrgent` is automatically cleared (backend sets `isUrgent = false` when `COMPLETE_STEP` event is processed).
- Admin dashboard shows a dedicated "Urgent" section at the top of the task list (`GET /api/tasks?isUrgent=true`).

**Backend endpoints needed**:
- `PATCH /api/tasks/:taskId` (isUrgent flag)
- `PATCH /api/tasks/:taskId/steps/:stepId` (isUrgent flag)

**Frontend screens/components**:
- `Portal/src/components/tasks/UrgentBadge.tsx`
- `Portal/src/pages/dashboard/AdminDashboard.tsx` (urgent section)

---

### E03-S06 — Comment & Attach on Any Step Action [Phase 1 — comment ✅ / attach stub]

**Priority**: P1 | **Complexity**: S | **Linked spec story**: US-2 / US-13 | **Dependencies**: E03-S02, E05 (attach upload)
**Raised**: 2026-06-14

**Rationale**: When acting on a step, staff/clients need to (a) leave a **comment** explaining the action and (b) **attach a document** relevant to it. Today comments exist only on rejections/overrides (via a `window.prompt`), and there is no attach affordance on actions. Generalising comments to every transition and exposing an attach control makes each action self-documenting and audit-complete. Real file upload belongs to **E-05 (Document Cycle)**; this story delivers the **comment** end-to-end and the **attach affordance as a stub** now.

> **✅ BUILT (2026-06-14) — comment half done; attach is a stub (E-05).** The step hero now shows an
> **inline comment composer** for every action (optional on positive actions, required on rejections),
> sent as `event.remark` and persisted on the step + `events` trail; the comment surfaces in the
> Activity thread and the expandable completed-step details. The **"Attach document"** control is a
> visible-but-disabled stub (real upload = E-05). `window.prompt` is gone.

**Acceptance Criteria**:
- **Comment on every action:** the current-step action card shows an **inline comment composer** (replacing `window.prompt`). Comment is **optional** on positive actions (Complete Step, Approve, Mark as Paid, Branch decision, Govt Approved) and **required** on rejections (CLIENT_REJECT / GOVT_REJECT) — preserving the existing required-remark rule.
- The composer's value is sent as `event.remark` to `POST /api/tasks/:taskId/transition`; backend persistence is unchanged (already stores it). Comment shows in the step's history/remark and the `events` trail.
- **Attach affordance (stub now):** an "Attach document" control sits next to the composer, **visible but disabled**, with a "coming soon" hint — consistent with the Documents-tab scaffold. No bytes are uploaded; no backend change.
- Clients only see the composer on their own actionable steps; staff see it on the operational actions.
- When E-05 lands, the attach control is enabled and wired to the signed-URL upload + step `documents` (this story's stub is the seam).

**Backend endpoints needed**:
- `POST /api/tasks/:taskId/transition` (already accepts `remark`; no change for the comment half).
- *(Future, E-05)* attach upload via signed URL.

**Frontend screens/components**:
- `Portal/src/pages/tasks/TaskDetailPage.tsx` — `StepHeroPanel` inline comment composer (`ActionComposer`) + disabled attach control.

---

## E-04 — Client Portal

**Goal**: Give clients a self-service view of their tasks (steps, documents, payments) and a service catalogue, eliminating "call us to check status" interactions.

> **✅ STATUS UPDATE (2026-06-13) — client task view built (Steps live; Documents/Payments scaffolded).**
> **♻️ Steps tab redesigned 2026-06-14** — the task detail (both roles) now uses the Option-3
> timeline-centric layout (stage rail + merged step hero + Activity thread + pending-on summary); see the
> E-03 status block "Task detail redesign". Clients get the same structure, still limited to their own
> actionable steps. The bullets below describe the original build; the engine/data are unchanged.
> - **Client list (E04-S01):** ✅ `/tasks` (role-neutral) lists the client's own tasks framed as
>   purchased services — anchor is the SERVICE name, with status/payment/progress. (Client name is the
>   anchor for staff instead.) [TasksPage.tsx](../../Portal/src/pages/tasks/TasksPage.tsx).
> - **Task detail (E04-S02):** ✅ **role-branched 3-tab layout** (Steps / Documents / Payments) on a
>   single `/tasks/:id` route ([TaskDetailPage.tsx](../../Portal/src/pages/tasks/TaskDetailPage.tsx)).
>   - **Steps tab:** timeline with **title + description** (description seeded on each step, see below),
>     done/current/upcoming status, and step remarks shown inline. Clients see **only** their own-step
>     CTAs (Approve / Request Changes); all staff-internal actions are hidden and replaced with neutral
>     "waiting…" notes. Staff see the operational actions.
>   - **Documents tab:** scaffolded with a disabled "Attach document (coming soon)" — the real upload/
>     review system is **E05 (deferred)**.
>   - **Payments tab:** read-only payment status + amount paid/due; online payment is a later phase.
> - **Step descriptions:** added `description` to the workflow definition schema; seeded concise,
>   client-friendly descriptions for all 41 incorporation steps (convertMachineToDefinition.js). Carried
>   through the compiler `meta` and the `/api/workflow-definitions/:id` read endpoint.
> - **Action comments / audit:** the transition endpoint accepts an optional `remark` on events
>   (required on CLIENT_REJECT / GOVT_REJECT, optional on admin override); the comment is stored on the
>   acted-on step and an **event-history subcollection** `tasks/{id}/events` records who did what, when.
> - **Access fix:** `GET /api/workflow-definitions/:id` is now readable by ANY authenticated role (was
>   staff-only), because clients need their task's definition to render progress + CTAs. The LIST
>   endpoint stays staff-only.
> - **Journey tracker (E04-S08, 2026-06-13):** the Steps tab now leads with a client-facing **progress
>   tracker** above the step list — a phase "rail" (6 milestone stations with a you-are-here pulse +
>   animated active connector), a **next-stop hero card** (current step + who's blocking + optional ETA),
>   and a **"steps remaining" ownership strip** (You / Our team / Registrar, decrementing as steps
>   complete). Added to the definition schema: `phases[]` (+ per-step `phaseId`), plus optional
>   `typicalDurationDays`, `clientActionLabel`, `ownerType`. Owner is **derived** (`deriveOwnerType`:
>   payment-gate/CLIENT_APPROVE → client, GOVT_APPROVE → registrar, else team) so no per-step config is
>   needed; phase done/now/upcoming is computed from **real per-step statuses** (`phaseProgress`) so the
>   final phase turns green on completion. Seeded 6 phases for incorporation; re-seed required.
>   ([TaskJourneyTracker.tsx](../../Portal/src/pages/tasks/TaskJourneyTracker.tsx),
>   [definitionSchema.js](../../shared/workflows/definitionSchema.js))
> - **Not yet (later phases):** assigning steps to a specific user (Phase 4), real documents (E05),
>   online payments/receipts (E06), real-time `onSnapshot` updates, and XState snapshot rehydration
>   (we resume from stored domain fields instead — see architecture.md §1.3).

---

### E04-S01 — Client Task List [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-1 | **Dependencies**: E01-S03, E02-S03

**Rationale**: The first thing a client sees on login. Must show only their tasks — never another client's data.

**Acceptance Criteria**:
- `ClientDashboard.tsx` + `TaskListPage.tsx` (client view) — lists all tasks where `clientUid == currentUser.uid`; no other client's tasks are visible (enforced by both backend filter and Firestore security rules).
- `GET /api/tasks` with role=client — backend applies `WHERE clientUid == req.user.uid`; returns task list with `workflowName`, `status`, `currentStepNumber`, `paymentStatus`.
- Each task card shows: service name, current step number / total steps, payment status badge (`PaymentBadge.tsx`), urgent indicator if `isUrgent`.
- `PaymentBadge.tsx` — if `paymentStatus !== 'fully_paid'` and a payment gate is the current blocker, badge blinks red; otherwise static colour coding (green = paid, amber = part paid, grey = no payment).
- Tapping a task navigates to `TaskDetailPage` (`/tasks/:taskId`).
- A client with multiple email IDs sees the same task list regardless of which email they used to log in (enforced by `clientUid` link, not email).

**Backend endpoints needed**:
- `GET /api/tasks` (client-scoped)

**Frontend screens/components**:
- `Portal/src/pages/dashboard/ClientDashboard.tsx`
- `Portal/src/pages/tasks/TaskListPage.tsx` (client variant)
- `Portal/src/components/tasks/PaymentBadge.tsx`

---

### E04-S02 — Task Detail — Steps Tab [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-1 | **Dependencies**: E04-S01, E02-S01

**Rationale**: The Steps tab is the primary status view for the client — must accurately reflect the XState machine state.

**Acceptance Criteria**:
- `TaskDetailPage.tsx` Steps tab — renders `StepTimeline.tsx`; completed steps show a checkmark and completion date; current step is highlighted; upcoming steps are greyed out.
- Machine snapshot is rehydrated client-side: `createActor(companyIncorporationMachine, { snapshot: taskDoc.machineSnapshot })`; `useSelector` reads `currentStepNumber` and `activeStepIds` to drive rendering.
- Real-time Firestore `onSnapshot` on `tasks/{taskId}` and `taskSteps/{taskId}/steps` keeps the timeline live without page refresh.
- Steps assigned to the client (e.g. "Collect company name") show a CTA button ("Upload Document" or "Provide Approval") when `status === 'active'` and `defaultAssigneeRole === 'client'`.
- Parallel steps (DSC group) both appear as active simultaneously; both must show complete before the next sequential step activates.
- Client cannot see team-internal steps' internal notes — only `title`, `status`, `deadline` are shown.

**Backend endpoints needed**:
- `GET /api/tasks/:taskId` (includes `machineSnapshot`)
- `GET /api/tasks/:taskId/steps`

**Frontend screens/components**:
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (Steps tab)
- `Portal/src/components/tasks/StepTimeline.tsx`
- `Portal/src/hooks/useWorkflowMachine.ts` (XState useMachine wrapper)

---

### E04-S03 — Task Detail — Documents Tab [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-1, US-4 | **Dependencies**: E04-S02, E05-S01

**Rationale**: Clients see all their uploaded documents, their review status, rejection remarks, and re-upload buttons — replacing email chains.

**Acceptance Criteria**:
- `TaskDetailPage.tsx` Documents tab — lists all documents for the task from `documents/{taskId}/files`; shows status badge (`pending_review | approved | rejected`).
- Rejected documents show the `rejectionRemark` prominently and a "Re-upload" button that opens `DocumentUploader.tsx`.
- Approved documents show a download link (signed URL from `GET /api/tasks/:taskId/documents/:docId/signed-url`).
- Pending documents show "Under review" with upload date.
- Only documents belonging to this task (scoped by `taskId` in Storage path) are shown.

**Backend endpoints needed**:
- `GET /api/tasks/:taskId/documents` (list)
- `GET /api/tasks/:taskId/documents/:docId/signed-url` (download)

**Frontend screens/components**:
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (Documents tab)
- `Portal/src/components/documents/DocumentCard.tsx`
- `Portal/src/components/documents/DocumentUploader.tsx`

---

### E04-S04 — Task Detail — Payments Tab [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-1, US-5 | **Dependencies**: E04-S01, E06-S01

**Rationale**: Clients need to see what they've paid, what's due, and when payment gates block progress — this drives payment collection.

**Acceptance Criteria**:
- `TaskDetailPage.tsx` Payments tab — shows `amountTotal`, `amountPaid`, `amountDue`; payment status badge.
- If `amountDue > 0` and a payment gate step is the current blocker, the due amount blinks red with a CTA "Contact us to pay" (Phase 1 — no in-portal payment integration; Razorpay is on the public site).
- Payment history list shows all recorded payments: date, mode, amount, reference.
- Admin payment overrides appear in the list with `payment_override = true` label.

**Backend endpoints needed**:
- `GET /api/payments?taskId=:taskId`
- `GET /api/tasks/:taskId` (for `amountTotal`, `amountPaid`, `amountDue`, `paymentStatus`)

**Frontend screens/components**:
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (Payments tab)
- `Portal/src/components/payments/PaymentHistory.tsx`

---

### E04-S05 — Service Catalog (staff-facing) [Phase 1]

**Priority**: P3 | **Complexity**: S | **Linked spec story**: US-12 | **Dependencies**: E01-S04

**Status**: ✅ IMPLEMENTED (2026-06-13)

**Rationale**: A service catalog for **staff** (admin/manager/team_member) to browse and customise the services Legal Terminus offers — pricing/fields that drive checkout. **Re-scoped 2026-06-13 from "client-facing listing" to staff-facing:** clients don't manage the catalog, staff do; clients are excluded.

**Acceptance Criteria**:
- `ServicesPage.tsx` — accessible to `admin`, `manager`, `team_member` (NOT `client`). Lists services with editable fields.
- Staff can update service fields via `PATCH /api/service-config/:categoryId/:key` (role-guarded).
- Catalog data fetched from `GET /api/service-config/all` (staff-only; returns all services including inactive). The public `GET /api/service-config` returns active services only (used by the marketing site / checkout).
- Surfaced as a "Service Catalog" dashboard tile + `/services` sidebar nav for staff roles.

**Backend endpoints needed**:
- `GET /api/service-config` — public, active services only
- `GET /api/service-config/all` — staff-only (verifyToken + requireRole admin/manager/team_member)
- `PATCH /api/service-config/:categoryId/:key` — staff-only, edit a service field

**Frontend screens/components**:
- `Portal/src/pages/services/ServicesPage.tsx`
- `Portal/src/api/services.ts`
- `backend/src/routes/serviceConfig.routes.js`, `backend/src/schemas/content.schema.js`

> **Note:** `/services` route + dashboard tile roles changed from `['client']` to `['admin','manager','team_member']` in `appRoutes.tsx` / `dashboardConfig.ts`.

---

### E04-S06 — Client Approval/Correction Flow [Phase 2]

**Priority**: P3 | **Complexity**: M | **Linked spec story**: US-11 | **Dependencies**: E04-S02, E02-S02

**Rationale**: Grace-period reversal for client approval/rejection errors. P3, Phase 2.

**Acceptance Criteria**:
- Client who approved or rejected a step less than 24 hours ago sees a "Request Correction" button on the step.
- `REQUEST_CORRECTION` event fires via `POST /api/tasks/:taskId/transition`; notification sent to assigned team member.
- Team member sees a "Review Correction Request" action; `APPROVE_CORRECTION` event reverts the step; original action recorded as "reversed" in audit log.
- After 24-hour window closes, the button disappears.

**Backend endpoints needed**:
- `POST /api/tasks/:taskId/transition` (REQUEST_CORRECTION, APPROVE_CORRECTION events)

**Frontend screens/components**:
- `Portal/src/pages/workflow/StepDetailPage.tsx` (correction request UI)

---

### E04-S07 — Migrate Profile & Orders into the Portal [Phase 1]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: — | **Dependencies**: E01-S04, E04-S01, E06-S03 | **Raised**: 2026-06-13

> **✅ BUILT (status reconciled 2026-06-21).** Profile + Orders now live in the Portal as role-neutral
> pages (`Portal/src/pages/profile/ProfilePage.tsx`, `Portal/src/pages/orders/OrdersPage.tsx`). The
> marketing-site `/my-profile` route is reduced to a 25-line thin redirect
> (`Frontend/src/Pages/MyProfile/MyProfile.jsx` → `window.location.replace('/portal/dashboard')`); no
> account UI remains on the marketing site.

**Rationale**: Account features (Profile, Orders) currently live on the **marketing site** (`Frontend/src/Pages/MyProfile/MyProfile.jsx`) as a mini-app bolted onto the brochure site. This violates the consolidation principle established for the portal: authenticated, role-scoped application surface belongs in the Portal (React 19 + TS + Tailwind + Cal.com design system + unified `/api/portal/users`), not on the marketing site (plain JSX + hand-rolled CSS). Maintaining account UI in two stacks duplicates work and bypasses the portal's design language, auth model, and type safety. The marketing site's job is to convert and hand off to the portal — not to host an app.

**Decision (2026-06-13)**: Migrate Profile + Orders into the Portal as role-neutral pages. Reduce the marketing `/my-profile` route to a **thin redirect** (logged in → `/portal/`, logged out → login). No account UI remains on the marketing site.

**Acceptance Criteria**:
- New portal routes added to `Portal/src/routes/appRoutes.tsx` as role-neutral, available to all roles:
  - `/profile` — view/edit own profile (name, phone, email read-only, address, business details for clients). Uses unified `/api/portal/users` for self-read/self-update (a user editing their own record).
  - `/orders` — order/payment history for the current user. Client sees own orders; reuses or extends existing order-fetching logic.
- Profile + Orders surfaced in nav (sidebar + bottom nav) via `appRoutes` `nav` config, consistent with role-neutral routing — visible to all authenticated roles.
- Self-service authorization: a user can read and update **their own** `users` record via the portal regardless of role; this must not require admin/manager (`requireRole`) — backend needs a self-or-privileged guard (a user may PATCH their own uid; managing *other* users still requires `admin`/`manager`).
- Order-fetching logic from `MyProfile.jsx` (added in commit `bcd3875`) is moved into the portal's API layer (`Portal/src/api/`), not duplicated.
- Marketing `/my-profile` becomes a redirect-only route:
  - Authenticated → redirect to portal (`/portal/`).
  - Unauthenticated → redirect to login.
  - The "My Portal" tab/card and the Profile/Orders tabs are removed from `MyProfile.jsx`.
- Verify no other marketing-site links point at `/my-profile` account tabs; the header avatar links to `/portal/` (or to login if unauthenticated).
- Profile + Orders pages adopt the Cal.com design system (Tailwind component classes), matching the rest of the portal.

**Backend endpoints needed**:
- Self-service profile read/update path on `/api/portal/users` — a `self-or-requireRole` guard so a user can GET/PATCH their own uid without admin/manager.
- Orders/payment-history endpoint scoped to the current user (`req.user.uid`), reusing existing order logic.

**Frontend screens/components**:
- `Portal/src/pages/profile/ProfilePage.tsx` (new)
- `Portal/src/pages/orders/OrdersPage.tsx` (new)
- `Portal/src/api/orders.ts` (new — migrated order-fetch logic)
- `Frontend/src/Pages/MyProfile/MyProfile.jsx` (reduced to redirect)

**Notes**:
- Sequenced **after** the current uncommitted portal consolidation work and the user-name backfill have landed.
- Naming already aligned: the marketing link was renamed "Admin" → "My Portal" on 2026-06-13 as an interim step before this full migration.

---

### E04-S08 — Service Progress / Journey Tracker [Phase 1]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-1 | **Dependencies**: E04-S02 | **Raised**: 2026-06-13

**Status**: ✅ IMPLEMENTED (2026-06-13) → **superseded by the Option-3 task-detail redesign (2026-06-14)**

> **♻️ SUPERSEDED (2026-06-14).** The standalone `TaskJourneyTracker.tsx` (horizontal phase rail +
> next-stop hero + ownership strip) is **no longer rendered**. Its three ideas were absorbed into the
> Option-3 task-detail layout (see the E-03 status block "Task detail redesign"): the horizontal rail
> became the **left stage rail** (vertical on desktop, a dropdown on mobile); the ownership strip became
> the **"pending-on" summary** ("N remaining · X Our team · Y Client · Z Registrar"); the next-stop hero
> became the **merged step hero**. The underlying data model below (`phases[]`, `phaseId`,
> `deriveOwnerType`, `phaseProgress`) is unchanged and still powers it. `TaskJourneyTracker.tsx` is now
> dead and can be deleted in cleanup.

**Rationale**: The original Steps tab (E04-S02) was a flat 41-row "Done / Done / Done" list — accurate but low-signal for a client, who mainly wants to know *where am I, what's next, and who's holding things up* (the "live train map" mental model). This story adds a client-facing **journey tracker** above the step list that collapses the 41 steps into ~6 milestone "stations" and surfaces the current step and its owner, without changing the workflow engine or the detailed list (which remains the source of truth for per-step actions).

**Acceptance Criteria**:
- The Steps tab renders a **phase rail** above the step list: one station per workflow phase, in order, with a you-are-here pulse on the active phase, an animated connector on the active segment, green checks for completed phases, and a "Stage X of N · {phase name}" smart-progress label (replacing the bare "N of N").
- A **next-stop hero card** shows the current step's number, title, description, an owner badge ("Waiting on you / our team / registrar"), and an optional "Typically takes N days" line when `typicalDurationDays` is set. Hidden on completion (replaced by the completion banner).
- A **"steps remaining" ownership strip** shows three counts — client / team / registrar — computed from **not-yet-completed** steps (excludes `completed` + `skipped`), so each count decrements as work is done and all read 0 on completion. The strip highlights the current owner.
- Phase status is derived from **real per-step statuses** (`task.steps`), not the cursor alone: a phase is `done` when all its steps are completed/skipped, `now` when it holds the current/in-progress step, else `upcoming`. The **final phase therefore turns green on completion** (a cursor-only heuristic left it stuck on "now").
- Owner is **derived** with no per-step config: payment_gate or `CLIENT_APPROVE` → client; `GOVT_APPROVE` → registrar; otherwise team. An explicit `step.ownerType` overrides the derivation.
- Role-aware copy: clients see "You" for client-owned work; staff see "Client". The tracker degrades gracefully — if a workflow has no `phases`, it renders nothing and the existing list (+ completion banner) shows unchanged.
- Mobile-first: the rail scrolls horizontally; the ownership strip is a 3-column grid.
- Skipped steps in the detailed list use a distinct `CircleSlash` icon (not the plain pending circle).

**Schema / data changes**:
- `WorkflowDefinition` gains `phases[]` (`{ id, name, order }`); `WorkflowStepDef` gains optional `phaseId`, `typicalDurationDays`, `clientActionLabel`, `ownerType`. `validateDefinition` rejects dangling `phaseId`s and malformed phases. Shared helpers added: `deriveOwnerType`, `stepPhaseMap`, `phaseProgress` (in `definitionSchema.js`, mirrored in `Portal/src/api/workflowDefinitions.ts`).
- `convertMachineToDefinition.js` seeds 6 incorporation phases (Payment & Name Approval → Handover) and assigns each step a `phaseId`. **Re-seed required** (`node backend/src/scripts/seedWorkflowDefinitions.js`) — done 2026-06-13.

**Backend endpoints needed**: None new — reuses `GET /api/tasks/:taskId` (returns `steps` with per-step status) and `GET /api/workflow-definitions/:id` (now returns `phases`).

**Frontend screens/components**:
- `Portal/src/pages/tasks/TaskJourneyTracker.tsx` (new)
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (Steps tab wiring + skipped-step icon)
- `Portal/src/api/workflowDefinitions.ts` (types + `deriveOwnerType` / `phaseProgress`)
- `Portal/tailwind.config.js` (`pulse-ring`, `flow-dash` keyframes)
- `shared/workflows/definitionSchema.js`, `shared/workflows/convertMachineToDefinition.js`

**Still TODO**: deriving the ~6 phases for non-incorporation workflows (Phase 2 flows); per-phase ETA / delay ("running late") states; surfacing `clientActionLabel` as a real CTA on the hero card; an activity/event feed alongside the rail.

---

## E-05 — Document Cycle

**Goal**: Implement the full document lifecycle: client uploads → team review → approve/reject with remark → re-upload → expiry management.

> **⏳ STATUS (2026-06-13) — NOT built; deferred.** No task-document system exists yet. The only
> upload code is `backend/src/middleware/upload.middleware.js` (image-only, memory + sharp, for the
> marketing/blog flows) — not reusable for task documents (any file type, Firebase Storage, per-step,
> review status). Firebase Storage is not yet wired for the Portal. The task-detail **Documents tab is
> scaffolded** with a disabled "coming soon" affordance (see E04 update). This epic is the next major
> subsystem when documents are prioritised.

---

### E05-S01 — Document Upload (Signed URL Flow) [Phase 1]

**Priority**: P2 | **Complexity**: L | **Linked spec story**: US-4 | **Dependencies**: E01-S02, E02-S03

> **✅ BUILT (2026-06-14).** Two-step signed-URL upload via Firebase Storage Admin SDK
> ([documents.controller.js](../../backend/src/controllers/documents.controller.js)):
> `POST /api/tasks/:taskId/documents/signed-upload-url` (15-min signed PUT, type pinned into the
> signature, pre-creates an `awaiting_upload` metadata doc) → browser PUTs bytes straight to storage →
> `POST .../:docId/confirm` (verifies the object exists, flips to `pending_review`, stamps
> `uploadedAt`/`expiresAt = +1y`, notifies the reviewer). Metadata in `tasks/{taskId}/documents/{docId}`;
> bytes at `tasks/{taskId}/{docId}/{fileName}`. Type allow-list (PDF/JPG/PNG/DOCX) + 10MB enforced
> client- and server-side. `getBucket()` added to firebase config (env `FIREBASE_STORAGE_BUCKET`,
> defaults to `<projectId>.appspot.com`). Frontend: [documents.ts](../../Portal/src/api/documents.ts) +
> `DocumentsPanel`/uploader, wired into the Task detail Documents tab (replaced the "coming soon" stub).
> - Adaptation: documents are DECOUPLED from the XState machine (own status lifecycle + REST endpoints),
>   not `APPROVE_DOCUMENT`/`REJECT_DOCUMENT` transition events — matches the data-driven model.
> - ⚠️ Storage Security Rules still need to enforce type/size server-side at the bucket (defence in depth);
>   today the signed-URL content-type pin + app checks cover it. Deploy rules before launch.

**Rationale**: Documents are the primary communication channel. The signed URL flow avoids routing large files through the backend.

**Acceptance Criteria**:
- `DocumentUploader.tsx` — shows upload instructions (format, max size, required copy type from `documentRequirementText`); "Upload" button triggers the two-step signed URL flow.
- Step 1: `POST /api/tasks/:taskId/documents/signed-upload-url { stepId, fileName, contentType }` → backend generates a 15-min signed PUT URL via Firebase Storage Admin SDK; returns `{ signedUrl, docId }`.
- Step 2: Browser PUTs the file directly to `signedUrl`; no backend bandwidth used.
- Step 3: `POST /api/tasks/:taskId/documents/:docId/confirm { uploaded: true }` → backend writes `documents/{taskId}/files/{docId}` to Firestore; assigns team member notification.
- File validation: max 10MB, allowed types: PDF, JPG, PNG, DOCX (validated both client-side before upload and in Storage Security Rules).
- `expiresAt` is set to `uploadedAt + 1 year` in the Firestore document.

**Backend endpoints needed**:
- `POST /api/tasks/:taskId/documents/signed-upload-url`
- `POST /api/tasks/:taskId/documents/:docId/confirm`

**Frontend screens/components**:
- `Portal/src/components/documents/DocumentUploader.tsx`

---

### E05-S02 — Document Review (Approve/Reject) [Phase 1]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-4 | **Dependencies**: E05-S01, E07-S01

> **✅ BUILT (2026-06-14).** `POST /api/tasks/:taskId/documents/:docId/review { action, remark? }`
> (staff only): approve → `approved` (records `reviewedBy`/`reviewedAt`); reject → `rejected` with a
> **required remark** (shown to the client) + a client notification (E07-S01). `GET .../documents` lists
> a matter's docs. UI: approve/reject (with remark modal) on each pending `DocumentCard`.
> - 🔒 SECURITY (2026-06-14): downloads now **stream through the authenticated backend**
>   (`GET .../:docId/download`) instead of handing the browser a signed READ URL. The old signed URL
>   was signature-gated + 15-min TTL but **replayable by anyone with the link** for its lifetime —
>   unacceptable for legal docs. Now every fetch re-checks the caller's session + ownership (staff, or
>   the owner-client) and pipes the bytes; the browser never sees a `storage.googleapis.com` URL.
>   Upload still uses a short signed PUT (write-only). Bucket stays deny-all. Frontend fetches a blob
>   with the auth header and opens an object URL.
> - ✅ ATTACH WIRED (E03-S06): the Steps-tab "Attach document" buttons (previously a "soon" stub) now
>   open the Documents tab (the real E-05 uploader); no stub remains.
> - Adaptation: review is its own endpoint, not a machine transition (see E05-S01 note). The "Mark
>   Complete disabled until a required doc is approved" gating is NOT wired (steps don't declare required
>   docs in the definition yet) — deferred until document requirements are modelled on steps.

**Rationale**: Team members must review uploaded documents before the step can proceed. Rejection requires a mandatory remark which is shown to the client.

**Acceptance Criteria**:
- Team member sees `DocumentCard.tsx` with "Approve" and "Reject" action buttons on `StepDetailPage`.
- `APPROVE_DOCUMENT` event fires via `POST /api/tasks/:taskId/transition`; document `status → approved`; step can proceed.
- "Reject" opens a modal requiring a non-empty `rejectionRemark`; `REJECT_DOCUMENT { remark }` event fires; document `status → rejected`; client receives in-app notification and email with the remark and a deep-link to the re-upload screen.
- If no document is uploaded for a required step, the "Mark Complete" button is disabled with tooltip "Document upload required."
- Approved documents: `reviewedAt`, `reviewedBy` are recorded.

**Backend endpoints needed**:
- `POST /api/tasks/:taskId/transition` (APPROVE_DOCUMENT, REJECT_DOCUMENT events)
- `GET /api/tasks/:taskId/documents`

**Frontend screens/components**:
- `Portal/src/components/documents/DocumentCard.tsx`
- `Portal/src/pages/workflow/StepDetailPage.tsx` (review actions)

---

### E05-S03 — Document Re-upload After Rejection [Phase 1]

**Priority**: P2 | **Complexity**: S | **Linked spec story**: US-4 | **Dependencies**: E05-S02

> **✅ BUILT (2026-06-14).** A rejected document shows its remark + a **Re-upload** button (reuses the
> uploader). On confirm, `confirmUpload` archives any prior active doc for the same step
> (`status → archived`, `archivedAt` set — NOT deleted) so there's one active doc per step while the
> history is preserved; the new upload starts a fresh `pending_review` cycle and notifies the reviewer.
> Archived versions are shown under a collapsible "Version history" section and remain downloadable.

**Rationale**: Re-upload is a continuation of the document cycle; rejections are common and the flow must be seamless for clients.

**Acceptance Criteria**:
- Rejected document in client's Documents tab shows remark and "Re-upload" button.
- Re-upload reuses `DocumentUploader.tsx`; on confirm, the previous rejected document is archived (status → `archived`, not deleted) and the new upload starts a fresh `pending_review` cycle.
- Team member receives a notification when the re-upload is confirmed.
- The re-upload replaces the active document reference for the step; the archived version is still accessible in the document history.

**Backend endpoints needed**:
- `POST /api/tasks/:taskId/documents/signed-upload-url` (reused)
- `POST /api/tasks/:taskId/documents/:docId/confirm` (reused; backend detects existing doc and archives it)

**Frontend screens/components**:
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (Documents tab — re-upload CTA)
- `Portal/src/components/documents/DocumentUploader.tsx` (reused)

---

### E05-S04 — Document Expiry & Auto-Deletion [Phase 2]

**Priority**: P3 | **Complexity**: M | **Linked spec story**: US-4 | **Dependencies**: E05-S01

**Rationale**: Storage hygiene and compliance. Phase 2 — not required for initial web launch.

**Acceptance Criteria**:
- A Cloud Scheduler job (or Firestore TTL policy) runs daily; documents with `expiresAt < today + 30 days` trigger a client notification "Your document X expires in 30 days — download it."
- Documents with `expiresAt < today` are moved to a "pending deletion" state; actual deletion occurs 7 days after the expiry notification.
- Admin Storage Report shows documents approaching expiry.
- Clients are offered a "paid storage extension" CTA (integration TBD — outside Phase 1 scope).

**Backend endpoints needed**:
- Scheduled Cloud Function or Cloud Scheduler + backend job (endpoint TBD)

**Frontend screens/components**:
- Storage Report (Epic 8)

---

### E05-S05 — Full Matter-Delete Cleanup (Storage + subcollections) [Phase 1]

**Priority**: P1 | **Complexity**: S | **Linked spec story**: US-4 | **Dependencies**: E05-S01

**Rationale**: Firestore does not cascade and Storage objects are independent, so
deleting a matter must explicitly purge EVERYTHING related or it orphans data/files
(a privacy + storage-cost issue). Raised 2026-06-14 (user).

> **✅ BUILT (2026-06-14).** `deleteTask` (admin-only) now removes all subcollections
> (`steps`, `events`, **and `documents`**) AND deletes the matter's Cloud Storage
> objects under the `tasks/{taskId}/` prefix (`getBucket().getFiles({prefix})` →
> delete). Storage cleanup is best-effort (a bucket error is logged, never blocks the
> Firestore delete) and the response reports `{stepsDeleted, eventsDeleted,
> documentsDeleted, filesDeleted}`. The orphan-sweep in `seed-e2e.js` covers crash leftovers.
>
> **Update (2026-06-20):** also sweeps the matter's **notifications**. These live in the TOP-LEVEL
> `notifications` collection (referenced by `taskId`), not a subcollection, so the subcollection loop
> missed them — leaving dangling bell entries that deep-linked to a now-404 matter. `deleteTask` now
> queries `notifications.where('taskId','==',taskId)` and deletes them; response adds `notificationsDeleted`.
> Test: `matter-lifecycle.spec.ts` asserts a matter-linked notification exists pre-delete and is gone after.

**Acceptance Criteria**:
- Deleting a matter removes its steps, events, document metadata, and uploaded files.
- Storage failures are logged and do not block the matter delete; deletion is idempotent.

---

### E11-S09 — Archive Matter (non-destructive alternative to delete) [Phase 1]

**Priority**: P1 | **Complexity**: S | **Linked spec story**: US-8 | **Dependencies**: E11-S01

**Rationale**: Only an admin can DELETE a matter (destructive). Managers/team members
need a way to get a finished/abandoned matter OUT of active worklists without losing
history — i.e. archive it. Raised 2026-06-14 (user).

> **✅ BUILT (2026-06-14).** `POST /api/tasks/:taskId/archive` (admin/manager/team_member)
> sets status `archived` (new terminal state), closes the active step, records a
> `TASK_ARCHIVED` event; data + documents are preserved (only admin `deleteTask` purges).
> UI: an **Archive** button beside **Stop workflow** on the matter detail (confirm dialog);
> an archived banner; `archived` excluded from active worklists (`my-steps` already filters
> to pending/active). Status added to TaskStatus + the list query enum + grid badge/label.

**Acceptance Criteria**:
- Staff can archive an active/pending matter; it leaves My Tasks/active lists, history kept.
- Archived matters are not deletable except by an admin; re-archiving is a no-op (409).

---

## E-06 — Payments

**Goal**: Record all payments with the five required modes, enforce payment gates in the workflow, display blinking payment-due indicators, and allow admin-only overrides with full audit trail.

---

### E06-S01 — Record Payment Form [Phase 1]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-15 | **Dependencies**: E02-S03

**Rationale**: Payment recording is admin/manager-only; it updates task `amountPaid`, recalculates `amountDue`, and fires `PAYMENT_CONFIRMED` to unblock payment gates.

**Acceptance Criteria**:
- `RecordPaymentForm.tsx` — available on `TaskDetailPage` Payments tab for `admin` and `manager` roles.
- Required fields: amount (number), date, mode (select: `bank_transfer | cash | upi | cheque | credit_card`).
- Optional fields: reference number (UTR/cheque/UPI ID), proof image upload (reuses DocumentUploader signed URL flow to `payments/{taskId}/{paymentId}/`).
- On submit, calls `POST /api/payments { taskId, amount, mode, date, referenceNumber?, proofStoragePath? }`.
- Backend atomically: writes `payments/{paymentId}`, updates `tasks/{taskId}` (`amountPaid`, `amountDue`, `paymentStatus` recomputed), fires `PAYMENT_CONFIRMED` XState event if the new `amountPaid` meets or exceeds the payment gate threshold.
- `paymentStatus` recomputation: `not_paid` → `part_paid` when any amount is recorded; `fully_paid` when `amountPaid >= amountTotal`.

**Backend endpoints needed**:
- `POST /api/payments`

**Frontend screens/components**:
- `Portal/src/components/payments/RecordPaymentForm.tsx`
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (Payments tab — admin/manager controls)

---

### E06-S02 — Payment Gate Enforcement & Admin Override [Phase 1]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-5 | **Dependencies**: E06-S01, E02-S02

**Rationale**: Payment-gated steps are enforced by the XState machine (guard). This story covers the UI feedback and the admin override flow.

**Acceptance Criteria**:
- Steps with `paymentGated = true` and `paymentStatus !== 'fully_paid'` — "Mark Complete" button is disabled; a red banner reads "Full payment required to proceed."
- `PaymentBadge.tsx` on the task card and detail blinks red when a payment gate is the current blocker (CSS `animate-pulse`).
- Admin sees an "Override Payment Gate" button on the blocked step; clicking opens a confirmation dialog requiring a written reason.
- `ADMIN_OVERRIDE_PAYMENT { reason, adminUid }` event fires via `POST /api/tasks/:taskId/transition`; backend enforces `req.user.role === 'admin'` before accepting the event.
- Override is recorded in `auditLog/{entryId}` with `adminUid`, `timestamp`, `reason`; the step is marked `paymentOverride = true`.
- Blinking indicator persists after override (outstanding balance reminder) until `amountDue === 0`.
- Steps 22–26 (`allowedWithoutPayment = true`) bypass the payment gate guard and are not blocked.

**Backend endpoints needed**:
- `POST /api/tasks/:taskId/transition` (ADMIN_OVERRIDE_PAYMENT event — role check enforced here)

**Frontend screens/components**:
- `Portal/src/components/tasks/PaymentBadge.tsx`
- `Portal/src/pages/workflow/StepDetailPage.tsx` (blocked state UI, admin override button)

---

### E06-S03 — Payment History View [Phase 1]

**Priority**: P2 | **Complexity**: S | **Linked spec story**: US-15 | **Dependencies**: E06-S01

**Rationale**: Admin, manager, team member, and client can all view payment history for a task; team member and client views are read-only.

**Acceptance Criteria**:
- `PaymentHistory.tsx` — chronological list of payments: date, mode, amount, recorded-by display name, optional reference, proof link.
- Accessible to all roles who can view the task; no add/edit controls for `team_member` or `client`.
- Admin override entries appear with an "Override" badge.
- `GET /api/payments?taskId=:taskId` returns payments sorted by `date DESC`.

**Backend endpoints needed**:
- `GET /api/payments?taskId=:taskId`

**Frontend screens/components**:
- `Portal/src/components/payments/PaymentHistory.tsx`

---

### E06-S04 — Payment Reminder Automation [Phase 2]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-5, US-9 | **Dependencies**: E07-S02

**Rationale**: Automated payment reminders reduce manual follow-up. Phase 2 (after email system is stable).

**Acceptance Criteria**:
- Admin can configure reminder frequency per workflow (daily / alternate days / custom interval) in Workflow Settings.
- A scheduled job evaluates tasks with `paymentStatus !== 'fully_paid'` and sends reminder emails to `emailIds[]` at the configured interval.
- Reminders stop automatically when `paymentStatus === 'fully_paid'`.
- Email delivery failures are reported to admin per E07-S03.

**Backend endpoints needed**:
- Scheduled Cloud Function / Cloud Scheduler (implementation TBD)
- `PATCH /api/workflows/:workflowId/steps/:stepNumber` (reminder config field)

**Frontend screens/components**:
- `Portal/src/pages/workflow/WorkflowSettingsPage.tsx` (reminder interval field)

---

## E-07 — Notifications & Email

**Goal**: Deliver real-time in-app notifications and automated transactional emails on every meaningful workflow event; give admin tools to manage templates and broadcast messages.

---

### E07-S01 — In-App Notification System [Phase 1]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-9 | **Dependencies**: E01-S04

> **✅ BUILT (2026-06-14).** The notification store + UI already existed (controller
> `notifications.controller.js` with `createNotification` helper, routes, `useNotifications` hook + bell).
> This round WIRED `createNotification` into the workflow events so notifications actually fire:
> matter created → admins (needs approval) / first step assignee; approve/reject → creator; matter
> assigned → new owner; step reassigned → new assignee; **transition** → whoever the ball moves to
> (client when it's their turn, else the next step's assignee; client-responded → matter owner;
> completion → client + owner); document review → client; document uploaded → reviewer (E-05). All
> fire-and-forget (a notification failure never breaks the action), self-notifications skipped.
> - Adaptation: delivery is the existing **30s poll** (kept per decision), not a Firestore `onSnapshot`
>   real-time listener; notifications live in a flat `notifications` collection (`recipientUid` field),
>   not `notifications/{uid}/items`. Deep-link is carried as `taskId` (the bell links to the matter).
> - ✅ ADDED (2026-06-14): the full **`/notifications` page** (`NotificationsPage.tsx`) — the complete
>   list behind the bell, with per-type icons, mark-all-read, and click-to-deep-link to the matter
>   (`taskId`). The bell dropdown gained a **"View all notifications"** link. Registered for ALL roles.
> - ⏳ Still Phase-2 / deferred: `onSnapshot` real-time upgrade; transactional **email** (E07-S02).

**Rationale**: In-app notifications replace WhatsApp pings. The Firestore real-time listener on `notifications/{uid}/items` makes them instantaneous.

**Acceptance Criteria**:
- `useNotifications.ts` — Firestore `onSnapshot` listener on `notifications/{uid}/items` ordered by `createdAt DESC`; exposes `{ notifications, unreadCount }`.
- `NotificationBell.tsx` shows `unreadCount` badge; clicking navigates to `NotificationsPage.tsx`.
- `NotificationsPage.tsx` — lists all notifications; unread items are highlighted; clicking a notification marks it read (`PATCH /api/notifications/:notifId/read`) and follows `deepLink` to the relevant screen.
- Backend writes a notification document to `notifications/{uid}/items/{notifId}` for each workflow event (step completed, document rejected, task created, approval requested).
- `deepLink` is a Portal-relative URL (e.g. `/tasks/task_abc123/steps/step_6`).
- Notifications are delivered to all roles: client, team_member, manager, admin as appropriate to the event.

**Backend endpoints needed**:
- `GET /api/notifications` (paginated list)
- `PATCH /api/notifications/:notifId/read`
- Internal notification writer (utility function called from transition handler, not a public endpoint)

**Frontend screens/components**:
- `Portal/src/pages/notifications/NotificationsPage.tsx`
- `Portal/src/hooks/useNotifications.ts`
- `Portal/src/components/layout/NotificationBell.tsx` (E01-S04 — extended here)

---

### E07-S02 — Email Automation (Transactional) [Phase 1]

**Priority**: P2 | **Complexity**: L | **Linked spec story**: US-9 | **Dependencies**: E07-S01

> **✅ BUILT (2026-06-27).** Implemented with **Gmail SMTP** (not SendGrid):
> `backend/src/services/emailService.js` (Nodemailer + App Password) wired into
> `createNotification`, so **every in-app notification also emails** the recipient
> (branded HTML + plain text + deep link). Env-driven (`GMAIL_USER`,
> `GMAIL_APP_PASSWORD`, `EMAIL_FROM`, `FRONTEND_URL`); safe no-op when unconfigured.
> Also delivers account password-setup links + the #60 resubmission email. See the
> 2026-06-27 change log (Appendix B) for details. The original SendGrid/
> `email.js`/`emailTemplateRef` design below is superseded by this simpler central
> mirror; per-step email templates remain a future enhancement.

**Rationale**: Every workflow event that creates an in-app notification also sends an email with a deep-link. This is a hard requirement in the spec.

**Acceptance Criteria**:
- `triggerNotificationsForTransition()` (backend utility) — called after each transition; looks up the `emailTemplateRef` for the triggered step; renders the template with event context; queues delivery via SendGrid/SMTP.
- Emails are sent to all addresses in the target user's `emailIds[]` (or the single `email` field if `emailIds` is empty).
- Each email includes a deep-link back to the relevant Portal screen (e.g. `https://portal.legalterminus.com/tasks/:taskId`).
- At minimum, emails are triggered for: step completed (client notification), document rejected (client with remark + deep-link to re-upload), task created (client welcome), payment reminder (configurable frequency), approval requested (manager/admin).
- Default email templates exist for all trigger types; admin can override via E07-S04.

**Backend endpoints needed**:
- `POST /api/notifications/send-email` (internal — called by `emailTriggerActor` from XState)
- SMTP/SendGrid integration in `backend/src/utils/email.js` (new or extend existing)

**Frontend screens/components**: None (backend only).

---

### E07-S03 — Email Delivery Failure Alerts [Phase 2]

**Priority**: P2 | **Complexity**: S | **Linked spec story**: US-9 | **Dependencies**: E07-S02

**Rationale**: Admin must know when email delivery fails to manually follow up with clients.

**Acceptance Criteria**:
- SendGrid/SMTP webhook or polling detects delivery failures (bounce, invalid address, full mailbox).
- On failure, backend writes an in-app notification to all admin and manager UIDs: "Email delivery failed for [clientEmail] — [reason]."
- Admin `NotificationsPage` shows delivery failure alerts distinctly (different icon/colour from workflow notifications).

**Backend endpoints needed**:
- `POST /api/notifications/email-webhook` (SendGrid webhook receiver)

**Frontend screens/components**: None (uses existing `NotificationsPage`).

---

### E07-S04 — Email Template Management [Phase 2]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-9 | **Dependencies**: E07-S02

**Rationale**: Admin must be able to customise email content and branding without a code deployment.

**Acceptance Criteria**:
- `POST /api/notifications/email-templates { templateId, subject, bodyHtml, variables[] }` — admin creates/updates a template stored in Firestore `emailTemplates/{templateId}`.
- `GET /api/notifications/email-templates` — admin lists all templates.
- Templates use `{{variable}}` placeholders for `clientName`, `stepName`, `deepLink`, etc.
- `WorkflowSettingsPage` (Epic 10) links each step's `emailTemplateRef` to a template ID.

**Backend endpoints needed**:
- `POST /api/notifications/email-templates`
- `GET /api/notifications/email-templates`

**Frontend screens/components**:
- Email template editor (can be part of `WorkflowSettingsPage` or a standalone admin screen)

---

### E07-S05 — Admin Broadcast Notifications [Phase 2]

**Priority**: P3 | **Complexity**: M | **Linked spec story**: US-16 | **Dependencies**: E07-S02

**Rationale**: Marketing and operational announcements. P3, Phase 2.

**Acceptance Criteria**:
- Admin creates a broadcast: title, body, target (all clients / by state / by service type), optional email toggle.
- `POST /api/notifications/broadcast { title, body, target, sendEmail? }` — backend writes notification to each target client's `notifications/{uid}/items`; optionally queues emails.
- Clients see the broadcast as an in-app banner/modal with dismiss; `deepLink` is empty for broadcasts.
- Email delivery failures are reported per E07-S03.

**Backend endpoints needed**:
- `POST /api/notifications/broadcast`

**Frontend screens/components**:
- Admin broadcast creation form (new page or modal in admin dashboard)

---

## E-08 — Reports & Master Sheet

**Goal**: Provide admin and manager with all 13 enumerated report types covering task status, payment collection, workload, delays, clients, storage, and a CSV-exportable master sheet.

---

### E08-S01 — Report Shell + All Tasks, Completed, Pending [Phase 1]

**Priority**: P2 | **Complexity**: L | **Linked spec story**: US-7 | **Dependencies**: E02-S03, E03-S03

> **✅ DONE (verified 2026-06-14).** Built in a prior session; confirmed complete this session.
> Shell grid ([ReportsPage.tsx](../../Portal/src/pages/reports/ReportsPage.tsx)) + the three task
> reports ([AllTasksReport.tsx](../../Portal/src/pages/reports/AllTasksReport.tsx),
> [CompletedTasksReport.tsx](../../Portal/src/pages/reports/CompletedTasksReport.tsx),
> [PendingTasksReport.tsx](../../Portal/src/pages/reports/PendingTasksReport.tsx) grouped by reason:
> payment / document / client_action / government) + Master Sheet. Backend
> `GET /api/reports/{all-tasks,completed,pending,master-sheet}` return real data
> ([reports.controller.js](../../backend/src/controllers/reports.controller.js)); routes admin/manager.
> Routes registered in appRoutes; date-range filters present.
> ✅ 2026-06-14: the Pending report now includes `pending_admin_approval` matters as a distinct
> **"Awaiting Approval"** bucket (alongside payment/document/client_action/government).

**Rationale**: The three core task reports are needed immediately after tasks exist. The report shell (selector page) provides the navigation scaffold for the remaining 10 reports.

**Acceptance Criteria**:
- `ReportsPage.tsx` — grid of all report type cards; clicking a card navigates to the specific report; accessible to `admin` and `manager`.
- `AllTasksReport.tsx` — `GET /api/reports/all-tasks?status=&serviceType=&teamMember=&paymentStatus=&startDate=&endDate=` — filterable, sortable table of all tasks.
- `CompletedTasksReport.tsx` — `GET /api/reports/completed` — shows completion date, service type, team member, payment status.
- `PendingTasksReport.tsx` — `GET /api/reports/pending` — sub-categorised by reason: payment pending / document pending / client action pending / government pending.
- Each report has a date range filter; results render in a Tailwind table; loading state uses `LoadingSpinner`.

**Backend endpoints needed**:
- `GET /api/reports/all-tasks`
- `GET /api/reports/completed`
- `GET /api/reports/pending`

**Frontend screens/components**:
- `Portal/src/pages/reports/ReportsPage.tsx`
- `Portal/src/pages/reports/AllTasksReport.tsx`
- `Portal/src/pages/reports/CompletedTasksReport.tsx`
- `Portal/src/pages/reports/PendingTasksReport.tsx`

---

### E08-S02 — Workload, Delay & Escalation Reports [Phase 2]

**Priority**: P2 | **Complexity**: L | **Linked spec story**: US-7 | **Dependencies**: E08-S01

**Rationale**: Operational management reports needed after the core workflow is running.

**Acceptance Criteria**:
- `WorkloadReport.tsx` — `GET /api/reports/workload` — per team member: count of pending, completed, delayed tasks; drill-down to task list; "Reassign" action on task row calls `POST /api/portal/users/:uid/bulk-reassign`.
- `DelayReport.tsx` — `GET /api/reports/delays` — categorised: Due to LT / Due to Client / Due to Govt; each bucket segmented by age: 0–2 / 3–5 / >5 days.
- `EscalationReport.tsx` — `GET /api/reports/escalations` — steps past `deadline` grouped by team member; shows escalation age and audit trail link.

**Backend endpoints needed**:
- `GET /api/reports/workload`
- `GET /api/reports/delays`
- `GET /api/reports/escalations`

**Frontend screens/components**:
- `Portal/src/pages/reports/WorkloadReport.tsx`
- `Portal/src/pages/reports/DelayReport.tsx`
- `Portal/src/pages/reports/EscalationReport.tsx`

---

### E08-S03 — Payment Collection Report [Phase 2]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-7 | **Dependencies**: E06-S01

**Rationale**: Finance visibility — breakdown by payment mode, monthly trend, outstanding dues.

**Acceptance Criteria**:
- `PaymentReport.tsx` — `GET /api/reports/payments` — total collected, breakdown by mode (Bank Transfer / Cash / UPI / Cheque / Credit Card), monthly bar/line chart, outstanding dues list, advance payments.
- Date range filter applies to both chart and list.

**Backend endpoints needed**:
- `GET /api/reports/payments`

**Frontend screens/components**:
- `Portal/src/pages/reports/PaymentReport.tsx`

---

### E08-S04 — Service, Client, Login Mapping & Storage Reports [Phase 2]

**Priority**: P2 | **Complexity**: L | **Linked spec story**: US-7, US-14 | **Dependencies**: E09-S02

**Rationale**: Client management and storage visibility reports.

**Acceptance Criteria**:
- `ServiceReport.tsx` — `GET /api/reports/services` — tasks grouped by service type; count, revenue, average completion time.
- `ClientListReport.tsx` — `GET /api/reports/clients` — all clients: name, ref/group, email IDs, active task count, mobile, last activity.
- `LoginMappingReport.tsx` — `GET /api/reports/login-mapping` — email → client profile mapping; orphan emails (Firebase Auth but not in any `emailIds[]`) flagged.
- `StorageReport.tsx` — `GET /api/reports/storage` — per-client storage usage, total system usage, alert if within 20% of provisioned limit.

**Backend endpoints needed**:
- `GET /api/reports/services`
- `GET /api/reports/clients`
- `GET /api/reports/login-mapping`
- `GET /api/reports/storage`

**Frontend screens/components**:
- `Portal/src/pages/reports/ServiceReport.tsx`
- `Portal/src/pages/reports/ClientListReport.tsx`
- `Portal/src/pages/reports/LoginMappingReport.tsx`
- `Portal/src/pages/reports/StorageReport.tsx`

---

### E08-S05 — Master Sheet & CSV Export [Phase 2]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-7 | **Dependencies**: E08-S01

**Rationale**: The master sheet is the most-used summary view for daily management.

**Acceptance Criteria**:
- `MasterSheetReport.tsx` — `GET /api/reports/master-sheet` — table of all tasks: client name, service, current step, assigned team member, payment status, amount paid, amount due, last updated.
- "Export CSV" button calls `GET /api/reports/master-sheet?format=csv`; backend returns `Content-Type: text/csv` with `Content-Disposition: attachment`.
- Table supports column sort and text search filter (client-side for performance).

**Backend endpoints needed**:
- `GET /api/reports/master-sheet`
- `GET /api/reports/master-sheet?format=csv`

**Frontend screens/components**:
- `Portal/src/pages/reports/MasterSheetReport.tsx`

---

### E08-S06 — Contact Leads Report [Phase 1]

**Priority**: P2 | **Complexity**: S | **Linked spec story**: US-7 | **Dependencies**: E09-S02

**Status**: ✅ IMPLEMENTED (2026-06-13)

**Rationale**: The public marketing site (`Frontend/`) captures enquiries into the `contactLeads` Firestore collection. Admins, managers, and team members need to review and follow up on these leads from the portal, and immediately see whether a lead is already a registered client (to avoid duplicate onboarding and to route follow-up correctly).

**Access requirement**: `ContactLeadsReport` is accessible to **`admin`, `manager`, and `team_member`** (the internal staff roles). Clients have no access.

**Acceptance Criteria**:
- `ContactLeadsReport.tsx` — accessible to `admin`, `manager`, and `team_member`.
- `GET /api/leads` — returns all `contactLeads` docs, each enriched with a `registered` boolean indicating whether the lead's email matches a `users` doc (by primary `email` OR any entry in `emailIds[]`), plus `registeredUid` and `registeredRole`.
- Each lead row shows: name, company, email, phone, state, message, service/source, preferred call time, status (`new`/`contacted`/`closed`), received date, and a **Client / New lead** tag from the `registered` flag.
- Filters: status tabs (All/New/Contacted/Closed with counts), registered-vs-new-lead tabs, and free-text search across name/email/phone/company/service.
- Mobile-first: desktop table + mobile card layout; tappable `mailto:`/`tel:` links.
- Reachable via a "Contact Leads" card on `ReportsPage` (admin + manager), a dashboard tile (all three roles), and direct link. No standalone sidebar entry.

**Implementation Notes** (2026-06-13):
- ✅ Backend controller: `backend/src/controllers/leads.controller.js` (`getContactLeadsReport`) — fetches `contactLeads` + `users` in parallel, builds an email→user map (incl. `emailIds[]`), flags each lead.
- ✅ Backend route: `backend/src/routes/leads.routes.js` mounted at `/api/leads` with `verifyToken, requireRole('admin', 'manager', 'team_member')`. Mounted in `server.js`.
- ✅ Frontend page: `Portal/src/pages/reports/ContactLeadsReport.tsx`.
- ✅ API helper + types: `getContactLeadsReport()` and `ContactLead` interface in `Portal/src/api/reports.ts`.
- ✅ Registered as a single `AppRoute` at canonical role-neutral path `/reports/leads` with `roles: ['admin', 'manager', 'team_member']` in `Portal/src/routes/appRoutes.tsx`.
- ⚠️ Reuses existing `contactLeads` data + existing `POST/GET/PATCH/DELETE /api/contact` endpoints; this story only adds the read-with-enrichment report endpoint.
- ✅ DONE (2026-06-14): **inline status update** from the report — a status `<select>` on each row (and
  the drawer) PATCHes the lead without opening the drawer. **Convert lead → client**: `POST /api/leads/:id/convert`
  (admin/manager) creates or links a `client` user from the lead via the shared `upsertUser` path, stamps
  the lead `convertedAt/convertedBy/convertedUid`; the `registered` tag then resolves live from the users
  collection. Surfaced as a "Convert to client" action on each unregistered-lead row, mobile card, and in
  the drawer; refreshes both the leads list and the Users grid. Client/admin role-gated via `canConvert`.

**Backend endpoints needed**:
- ✅ `GET /api/leads` — enriched contact-leads list (admin, manager, team_member)

**Frontend screens/components**:
- ✅ `Portal/src/pages/reports/ContactLeadsReport.tsx`

---

### ⚠️ ARCHITECTURE DECISION (2026-06-13) — Declarative role-based routing

**Decision**: Route access control is data-driven from a **single source of truth**: `Portal/src/routes/appRoutes.tsx` (`APP_ROUTES`). Each route declares `{ path, element, roles, nav? }`. The router guards (`routes/index.tsx`) and navigation (`components/layout/navConfig.ts`) both **derive** from this table.

**Rules**:
- To grant a role access to a page → add the role to that route's `roles` array (one line).
- Shared multi-role pages use a **role-neutral canonical path** (e.g. `/reports/leads`) and list every allowed role. **Do NOT** create per-role duplicate routes (`/admin/reports/leads` + `/team/leads`).
- Role-prefixed paths (`/admin/*`) are URL-clarity only; the `roles` array is the access mechanism.

Full pattern documented in `architecture.md` §2.2 and `.github/copilot-instructions.md`.

---

## E-09 — User & Client Management

**Goal**: Enable admin to create and manage team members and clients; enable manager to create/edit clients; enforce multi-email client login resolution; support bulk step reassignment.

---

### E09-S01 — Create & Edit Team Members [Phase 1]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-8 | **Dependencies**: E01-S02

**Status**: ✅ IMPLEMENTED with Hybrid Auth UPSERT (2026-06-01) | ✅ CONSOLIDATED into unified Users page (2026-06-13)

**Rationale**: Team members must exist before tasks can be assigned to them. Admin creates them; Firebase Auth accounts are created server-side. **Updated: Now supports UPSERT pattern to handle existing users and hybrid auth scenarios.**

**Acceptance Criteria**:
- `UserListPage.tsx` (role=team_member mode) — required fields: full name, mobile, email, designation, date of joining, role; optional: father's name, date of birth, address.
- On submit, calls `POST /api/team-members { ...fields, role: "team_member" }`; backend implements UPSERT pattern:
  - **If user exists** (by Firebase Auth email or Firestore email lookup) → UPDATE role, preserve auth providers, sync profile
  - **If user is new** → CREATE Firebase Auth account, sends password-reset email, writes user profile
  - Returns `{ isUpdate: boolean }` flag for frontend feedback
- `TeamMembersPage.tsx` — lists all team members (`GET /api/team-members`); shows name, email, phone, designation, role (color-coded badge), joining date; clickable rows or edit button.
- `TeamMemberForm.tsx` — modal form for creating/editing; email field disabled on edit (cannot change); role selector; all required and optional fields supported.
- Manager cannot delete users — delete button only available to admin role; delete via `DELETE /api/team-members/{uid}`.
- **NEW: Supports Scenario 3 merge** — If admin creates joe@gmail.com as manager and Joe later signs in via Google, the system:
  1. Looks up joe@gmail.com in Firestore (finds admin-created record)
  2. UPDATEs the record with authProviders=['email','google'], signInMethod='both'
  3. PRESERVEs role='manager' from admin assignment
  4. SYNCs profile data from Google provider
  5. Preserves admin-created status and metadata

**Implementation Notes** (Updated 2026-06-13):
- ✅ Frontend UI: `Portal/src/pages/admin/UsersPage.tsx` (unified list with role filter tabs — All/Clients/Team Members/Managers/Admins)
- ✅ Frontend UI: `Portal/src/pages/admin/UserFormPage.tsx` (unified form page; reads `:type` param to render TeamMemberForm or ClientForm)
- ✅ Frontend UI: `Portal/src/components/admin/TeamMemberForm.tsx` (reusable form component)
- ✅ Routes registered: `/admin/users`, `/admin/users/new/:type`, `/admin/users/edit/:type/:uid` in `Portal/src/routes/index.tsx`
- ✅ Navigation: Single "Users" sidebar entry; navigate to `/admin/users/new/member` or `/admin/users/edit/member/:uid`
- ⚠️ DESIGN DECISION (2026-06-13): Clients, Team Members, and Users are all roles — they live on ONE page with filter tabs. Do NOT create separate pages per role.
- ✅ Mobile-friendly: Full-screen forms work better on mobile than modals; responsive padding and sizing applied
- ✅ Backend: `backend/src/controllers/team-members.controller.js` implements UPSERT pattern with email lookup
- ✅ Backend: `backend/src/routes/team-members.routes.js` (routes mounted at `/api/team-members`)
- ✅ Backend mounted: `backend/src/server.js` imports and mounts team-members routes
- ✅ Firebase Auth integration: `createTeamMember` creates Auth account OR updates existing user
- ✅ Firestore integration: `/users/{uid}` document created/updated with role='team_member'
- ✅ Hybrid auth support: Searches Firestore by email FIRST, then Firebase Auth, for existing user detection
- ✅ authProviders tracking: Stores array of auth methods (['email'], ['google'], or ['email','google'])
- ✅ signInMethod field: Tracks 'email', 'google', or 'both'
- ✅ Custom claims set automatically: `admin.auth().setCustomUserClaims(uid, { role })`
- ✅ BUG FIX (2026-06-13): `getTeamMembers` query changed from `type == 'team_member'` to `type in ['team_member', 'manager', 'admin']` — previously managers and admins created via the team member form were invisible in the list
- ✅ BUG FIX (2026-06-13): `updateTeamMember` changed from `.update()` to `.set(clean({...}), { merge: true })` — prevents Firestore failure when optional fields are undefined or document doesn't exist yet
- ⏳ TODO: Email sending via SendGrid (password reset link)
- ⏳ TODO: Role-based permission enforcement (manager cannot delete)
- ⏳ TODO: Admin-only endpoint guards (verify req.user.role === 'admin')

**Backend endpoints needed**:
- ✅ `POST /api/team-members` — Create with Firebase Auth account
- ✅ `GET /api/team-members` — List all
- ✅ `GET /api/team-members/:uid` — Get single
- ✅ `PATCH /api/team-members/:uid` — Update (cannot change email)
- ✅ `DELETE /api/team-members/:uid` — Delete (admin only)

**Frontend screens/components**:
- ✅ `Portal/src/pages/admin/TeamMembersPage.tsx`
- ✅ `Portal/src/components/admin/TeamMemberForm.tsx`

> **⚠️ SESSION UPDATE (2026-06-13) — supersedes the stale notes above.** The
> separate `/api/team-members` + `/api/clients` endpoints and the role-prefixed
> `/admin/*` paths described above **no longer exist**. See the consolidated
> current state in the shared note under E09-S02.

---

### E09-S02 — Create & Edit Clients [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-8, US-14 | **Dependencies**: E01-S02

**Status**: ✅ IMPLEMENTED (2026-05-31)

**Rationale**: Clients must exist before tasks can be created for them. Admin and manager can create clients.

**Acceptance Criteria**:
- `ClientsPage.tsx` — lists all clients (`GET /api/clients`); searchable by name/email; shows name, email, phone, organisation, email IDs (primary + secondary list), created date.
- `ClientForm.tsx` — displays full profile; edit button opens form; shows no task count yet (Phase 2 integration).
- Create client form — required: full name, mobile, primary email, address; optional: organisation name, GST, PAN, Aadhaar, additional email IDs, state, business name.
- `POST /api/clients { ...fields, role: "client" }` creates Firebase Auth account and Firestore profile; `emailIds[]` is initialised with `[primaryEmail]` plus any secondary emails provided.
- Admin or manager can add/remove secondary emails from `ClientForm` — `PATCH /api/clients/:clientId { emailIds: [...] }`.
- Manager cannot delete clients — `DELETE` is admin-only.
- Multi-email display: Shows primary email and list of secondary email IDs with remove (✕) button.
- Email validation: Prevents adding primary email as secondary; prevents duplicate emails in `emailIds[]`.

**Implementation Notes** (Updated 2026-06-13):
- ✅ Frontend UI: `Portal/src/pages/admin/UsersPage.tsx` (unified list; filter to "Clients" tab to see clients only)
- ✅ Frontend UI: `Portal/src/pages/admin/UserFormPage.tsx` (unified form page; `:type=client` renders ClientForm)
- ✅ Frontend UI: `Portal/src/components/admin/ClientForm.tsx` (reusable form component with full-page and modal modes; multi-email support)
- ✅ Routes registered: `/admin/users/new/client`, `/admin/users/edit/client/:uid` in `Portal/src/routes/index.tsx`
- ✅ Navigation: "Add Client" button on UsersPage navigates to `/admin/users/new/client`
- ⚠️ DESIGN DECISION (2026-06-13): No standalone /admin/clients route. All user management at /admin/users.
- ✅ Mobile-friendly: Full-screen forms work better on mobile than modals; responsive padding and sizing applied
- ✅ Backend: Refactored `backend/src/controllers/client.controller.firestore.js` to integrate Firebase Auth + Firestore
- ✅ Backend routes: `backend/src/routes/client.routes.js` already existed; POST/GET/PATCH/DELETE mapped
- ✅ Backend mounted: Routes already mounted at `/api/clients` in `backend/src/server.js`
- ✅ Firebase Auth integration: `createClient` creates Auth account with temporary password
- ✅ Firestore integration: `/clients/{uid}` document with emailIds array, `/users/{uid}` document with role='client'
- ✅ Multi-email support: emailIds array stored and managed; primary email locked on edit
- ✅ BUG FIX (2026-06-13): `createClient` and `updateClient` changed from `.update()` to `.set(clean({...}), { merge: true })` — prevents Firestore NOT_FOUND failure when client doc doesn't exist yet, and Firestore undefined value rejection for optional fields
- ✅ BUG FIX (2026-06-13): `toggleClientStatus` changed from `.update()` to `.set({...}, { merge: true })` — same NOT_FOUND protection
- ⏳ TODO: Email sending via SendGrid (password reset link)
- ⏳ TODO: Role-based permission enforcement (manager cannot delete)
- ⏳ TODO: Admin-only endpoint guards (verify req.user.role === 'admin')
- ⏳ TODO: Task count display in list (requires JOIN with tasks collection)

**Backend endpoints needed**:
- ✅ `POST /api/clients` — Create with Firebase Auth account and multi-email support
- ✅ `GET /api/clients` — List all
- ✅ `GET /api/clients/:clientId` — Get single (field: uid or clientId)
- ✅ `PATCH /api/clients/:clientId` — Update with emailIds array support
- ✅ `DELETE /api/clients/:clientId` — Delete (admin only)

**Frontend screens/components**:
- ✅ `Portal/src/pages/admin/ClientsPage.tsx`
- ✅ `Portal/src/components/admin/ClientForm.tsx`

> **⚠️ SESSION UPDATE (2026-06-13) — current state of user management (E09-S01 + E09-S02).**
> Supersedes the stale `/api/team-members`, `/api/clients`, `/clients/{uid}`,
> and `/admin/*` references in both stories above.
>
> **Unified, role-neutral API + UI:**
> - Single endpoint `/api/portal/users` ([portalUsers.controller.js](../../backend/src/controllers/portalUsers.controller.js), [portalUsers.routes.js](../../backend/src/routes/portalUsers.routes.js)) for ALL roles. `GET /` (list, paginated), `GET /counts`, `GET /:uid`, `POST /`, `PATCH /:uid`, `DELETE /:uid`. Backed by the single `users` collection (the `clients` collection is gone). GET/POST/PATCH require `admin|manager`; DELETE is `admin` only.
> - Single page [Portal/src/pages/users/UsersPage.tsx](../../Portal/src/pages/users/UsersPage.tsx) at role-neutral `/users` (not `/admin/users`). Forms at `/users/new/:type` and `/users/edit/:type/:uid`. Components under `Portal/src/components/users/`.
> - Role logic is centralized in the role services ([Portal/src/lib/roles.ts](../../Portal/src/lib/roles.ts), [backend/src/config/roles.js](../../backend/src/config/roles.js)); privilege-escalation guards via `canAssignRole` (manager cannot mint admin/manager).
>
> **Data grid (2026-06-13):** UsersPage now uses **TanStack Table + TanStack Virtual** (replaced the hand-rolled virtualized table). Sortable columns, global search (name/email/role/phone/designation/org), role-tab filtering, virtualized scroll (~70vh, no pagination), Cal.com styling. Column order: User → Role → Contact → Added → Actions (actions always visible).
>
> **Delete now cleans up related data (E09-S01/S02 delete path):**
> - Refuses to delete a user who still has tasks (`clientUid` or `assignedTo`) → `409` with task count; admin must reassign/close first.
> - Deletes the `users/{uid}/payments` subcollection (Firestore does not cascade), then the user doc, then the Auth account.
> - Firestore-first ordering (no orphan on partial failure); tolerates `auth/user-not-found` so legacy/Google-only docs without an Auth account can still be deleted.
>
> **Critical bug fixed (2026-06-13):** the Users list returned **0 rows / 500** — root cause was the `validate(paginationSchema,'query')` middleware doing `req.query = ...`, which throws in **Express 5** (getter-only `req.query`). Fixed in [validate.middleware.js](../../backend/src/middleware/validate.middleware.js) via `Object.defineProperty`. Also fixed: role-filtered list 500'd needing a `role+createdAt` composite index → now sorts in memory when filtering (see TD-01). Backfilled missing `role`/`createdAt` on legacy docs.
>
> **Source-of-drift fix:** the marketing Frontend wrote `users` docs directly via client SDK (Signup/Login/ProCheckoutModal), bypassing `upsertUser` — producing docs with no `role` and Timestamp-vs-ISO `createdAt` drift. Those now route through `POST /api/auth/register` → `upsertUser` ([Frontend/src/utils/registerUser.js](../../Frontend/src/utils/registerUser.js)).
>
> **Bug fix (2026-06-13) — new/edited user didn't appear in the grid without a manual refresh.** Neither user form invalidated the React Query cache on save; `UsersPage` loads `['portalUsers']` with `staleTime: 30s` and only invalidated on delete, so the cached list was shown after create/edit. Fix: both [ClientForm.tsx](../../Portal/src/components/users/ClientForm.tsx) and [TeamMemberForm.tsx](../../Portal/src/components/users/TeamMemberForm.tsx) now invalidate `['portalUsers']` (and `['portalUser', uid]` on edit) in their mutation `onSuccess`, so the grid refetches immediately.

---

### E09-S03 — Role Management & Custom Claims [Phase 1]

**Priority**: P2 | **Complexity**: S | **Linked spec story**: US-8 | **Dependencies**: E09-S01

> **✅ BUILT (status reconciled 2026-06-21).** Role is changed via `PATCH /api/portal/users/:uid`
> (guarded `requireRole('admin','manager')`); `canAssignRole` enforces that a manager cannot mint
> admin/manager. Backend persists `users/{uid}.role` and best-effort syncs the Firebase custom claim
> via `admin.auth().setCustomUserClaims(uid, { role })`. The **self-role-change guard** blocks a user
> from changing their own role. Auth middleware reads the claim (with a short role cache) so changes
> take effect without forced logout.

**Rationale**: Role changes must take effect promptly and reliably, without forcing the user to log out or wait for a token to expire.

**Acceptance Criteria**:
- Role is changed via the unified user edit form (`PATCH /api/portal/users/:uid`); `role` is admin/manager-assignable per `canAssignRole` (manager cannot mint admin/manager). Backend persists `users/{uid}.role` and best-effort syncs the Firebase custom claim.
- The new role takes effect within ≤60s for the affected user with **no logout required**.

> **⚠️ UPDATED 2026-06-13 — authorization model changed.** The original design above relied on the **token custom claim** taking effect "on next login / token refresh", which left a stale-token window of up to ~1h (a real bug: changing a user's role didn't apply until their cached token expired). **Now `verifyToken` resolves the role from Firestore `users/{uid}.role` as the authoritative source** (cached 60s), treating the token claim as a fallback only. Consequences:
> - Role up/down-grades propagate within ≤60s for everyone (self or admin-initiated) — no re-login, no token-refresh/revocation dance.
> - **`role` is the single source of truth.** The legacy `type` mirror field is fully removed (no code reads/writes it; `backfill-remove-user-type.js` cleared existing docs).
> - Security note: the Firestore read is server-side, so the client cannot influence the resolved role; trusting it over the signed claim stays secure. Cost: ≤1 Firestore read per user per minute (cached).
> - Implementation: `backend/src/middleware/auth.middleware.js` (`verifyToken`).
> - ✅ DONE (2026-06-14): the **self-role-change guard** and **role-change confirmation** are now built.
>   Server: `updateUser` rejects a role change where `uid === req.user.uid` (403 — an admin can't self-demote
>   and lock the org out; another admin must do it). UI: `TeamMemberForm` disables the role buttons + shows
>   "You can't change your own role" when editing yourself, and prompts a `useConfirm()` dialog before any
>   role change ("X will become Manager. This immediately changes what they can access.").

> **⚠️ BUG FIX 2026-06-13 — clients could not be promoted.** Since **every new user defaults to `client`**, promotion (client → staff) is the common path, but it was unreachable from the UI: editing a client opened `ClientForm`, which hardcoded `role: 'client'` with no selector, and only `TeamMemberForm` had a role picker (staff roles only). The backend already authorized the change via `canAssignRole`. Fix: added a **Role & Access** section to [ClientForm.tsx](../../Portal/src/components/users/ClientForm.tsx) — shown only when editing an existing user and only if the actor can assign a non-client role (`assignableRolesFor`). Selecting a staff role reveals a **required Designation** field (backend requires designation for staff). On save, `role` is sent only when changeable, `designation` only for staff roles. Create still always makes a client; promotion happens on a later edit.

**Backend endpoints needed**:
- `PATCH /api/portal/users/:uid` (role is one of the updatable fields; authz via `canAssignRole`)

**Frontend screens/components**:
- `Portal/src/components/users/TeamMemberForm.tsx` (role selector for staff users, gated by `assignableRolesFor`)
- `Portal/src/components/users/ClientForm.tsx` (role selector to promote a client to staff, gated by `assignableRolesFor`)

---

### E09-S04 — Bulk Step Reassignment [Phase 1 — core built; pulled forward from Phase 2]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-8 | **Dependencies**: E09-S01

> **✅ BUILT (2026-06-14) — core flow.** Pulled forward because it's the companion to the delete guard
> (E11-S02): offboarding was a dead end without it. `POST /api/portal/users/:uid/reassign { toUid }`
> (admin only) batch-moves BOTH matter-level (`tasks.assignedTo`) and step-level (collection-group
> `steps.assignedTo`) ownership to another **staff** user (rejects clients / self), stamps `updatedAt`,
> returns `{ mattersMoved, stepsMoved }`. UI: `UsersPage` delete now catches the 409 "user has work"
> and opens a **Reassign work** modal (pick a team member → reassign → user becomes deletable). `apiFetch`
> now attaches `status`/`body` to errors so the 409 can be branched on.
> - ⏳ Deferred (need other epics): per-task `auditLog` entry + destination-user notification (E-07);
>   triggering reassignment from the Workload report (E08-S02); the standalone `UserDetailPage` button
>   (today it's driven from the Users grid delete flow, which is the actual offboarding path).

**Rationale**: When a team member leaves, all their open steps must be reassigned without manual step-by-step editing.

**Acceptance Criteria**:
- Admin can trigger bulk reassignment from `UserDetailPage` — "Reassign all open steps" button; opens a team member picker for the destination.
- `POST /api/portal/users/:uid/bulk-reassign { toUid: "..." }` — backend queries all `taskSteps` where `assignedTo == uid AND status IN ['active', 'pending']`; batch-updates `assignedTo → toUid`; writes audit entries; notifies the destination user.
- Action is logged: `auditLog` entry per task with `action = 'bulk_reassign'`.
- Workload report (E08-S02) can trigger reassignment from within the report.

**Backend endpoints needed**:
- `POST /api/portal/users/:uid/bulk-reassign`

**Frontend screens/components**:
- `Portal/src/pages/users/UserDetailPage.tsx` (bulk reassign button)

---

### E09-S05 — Multi-Email Login Resolution [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-14 | **Dependencies**: E09-S02

> **🚧 PARTIAL (status reconciled 2026-06-21) — data model + UI built; login resolution NOT wired.**
> Built: clients carry an `emailIds[]` secondary-email array (`user.schema.js`, defaults to `[email]`),
> the `ClientForm` lets staff add/remove secondary emails, and the **leads** report already matches a
> contact against both primary `email` and `emailIds[]` (`array-contains-any`).
> **Still TODO (the core of this story):**
> - `getUserByEmail`/`userService` and auth middleware resolve a logged-in user **by primary `email` only**
>   (`.where('email','==',email)`) — they do NOT consult `emailIds[]`, so signing in with a secondary
>   email does not resolve to the profile. Add an `emailIds array-contains` fallback + set `req.clientUid`.
> - Secondary-email banner in the Portal ("logged in via secondary email; primary: …").
> - Ambiguous-resolution rule (prefer the profile where it is primary; else most-recent + admin alert).
> - No e2e coverage (`Portal/e2e` has no multi-email spec).

**Rationale**: Clients often have both personal and business emails. Any registered email must resolve to the correct profile.

**Acceptance Criteria**:
- On login with a secondary email: Firebase Auth ID token contains the secondary email; backend middleware (`verifyToken`) checks if `req.user.email` is in any `emailIds[]` across `users` collection; sets `req.clientUid` to the matching profile UID.
- If the email is a secondary email, the Portal shows a subtle banner: "You are logged in via a secondary email. Primary email: [primaryEmail]."
- If the same secondary email appears in multiple profiles, the backend returns the profile where it is the primary email; if not primary anywhere, returns the most recently created profile and creates an admin alert notification ("Ambiguous email resolution — please review client profiles for [email]").
- `GET /api/reports/login-mapping` (E08-S04) flags orphan emails.

**Backend endpoints needed**:
- Modification to `verifyToken` middleware: after verifying the ID token, perform the `emailIds[]` lookup for `client` role tokens.

**Frontend screens/components**:
- `Portal/src/pages/auth/LoginPage.tsx` (secondary email banner — shown post-login on dashboard)

---

### E09-S06 — User Detail (Read-Only View Mode) [Phase 2 — BACKLOG]

**Priority**: P3 | **Complexity**: S | **Linked spec story**: US-1 | **Dependencies**: E09-S01, E09-S02

**Rationale**: On the Users page, clicking a user row only opens **edit** mode — there's no way to just *view* a user's full details without entering the edit form. Users want a read-only detail view that shows all fields at a glance (opening edit only when they choose to change something).

**Acceptance Criteria**:
- Clicking a user in the Users grid opens a **read-only detail view** showing all of that user's fields (profile, role, client/professional mapping, emails, etc.).
- An explicit **Edit** action switches from view → edit; viewing never mutates.
- Consistent for both team members and clients.

**Frontend screens/components**:
- `Portal/src/pages/users/UsersPage.tsx` (+ a UserDetail view/drawer component).

---

## E-10 — Workflow Configuration

**Goal**: Give admin a UI to edit the Firestore config layer (step metadata: labels, deadlines, email template refs, default assignee roles) without a code deployment, and detect when the XState code layer is out of sync with the config layer.

---

### E10-S01 — Workflow Settings Screen [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-17 | **Dependencies**: E02-S01, E01-S03

**Rationale**: Without this, every deadline or label change requires a code deployment. The spec explicitly calls for the admin-editable config layer.

**Acceptance Criteria**:
- `WorkflowSettingsPage.tsx` — accessible only to `admin` role (`/workflow-settings`); 403 for all other roles.
- Lists all workflows (`GET /api/workflows`); admin selects one to expand step list.
- `GET /api/workflows/:workflowId/steps` — returns all config-layer step documents; each row shows: step number, label, description, deadline days, default assignee role, email template ref, reminder days.
- Admin editable fields (inline editing or edit modal): `label`, `description`, `deadlineDays`, `defaultAssigneeRole`, `documentRequirementText`, `emailTemplateRef`, `sendReminderAfterDays`.
- `PATCH /api/workflows/:workflowId/steps/:stepNumber { ...editableFields }` — backend validates that only admin-editable fields are changed (read-only fields `paymentGated`, `allowedWithoutPayment`, `parallelGroup`, `branches` are rejected if included).
- Changes apply to **new tasks only**; a tooltip clarifies "Existing in-progress tasks are not affected."
- Non-editable fields (`paymentGated`, `allowedWithoutPayment`, etc.) are shown as read-only badges for context.

**Backend endpoints needed**:
- `GET /api/workflows`
- `GET /api/workflows/:workflowId`
- `GET /api/workflows/:workflowId/steps`
- `PATCH /api/workflows/:workflowId/steps/:stepNumber`

**Frontend screens/components**:
- `Portal/src/pages/workflow/WorkflowSettingsPage.tsx`

> **✅ PARTIAL (2026-06-13) — visual workflow review shipped (read-only).** Admins/managers/team_members can now **view** a service's configured workflow as an interactive diagram: from `/services`, each card has a "View workflow →" link to a new service detail page `/services/:serviceKey` ([ServiceDetailPage.tsx](../../Portal/src/pages/services/ServiceDetailPage.tsx)). The diagram is auto-derived from the XState machine (no hand-maintained chart) and stays in sync with code:
> - [machineToGraph.ts](../../Portal/src/workflows/machineToGraph.ts) derives nodes/edges (labels + kind: step/payment_gate/waiting/branch/final) from `machine.config.states`.
> - [layoutGraph.ts](../../Portal/src/workflows/layoutGraph.ts) lays out via dagre; [WorkflowDiagram.tsx](../../Portal/src/components/workflow/WorkflowDiagram.tsx) renders read-only React Flow (`@xyflow/react` + `@dagrejs/dagre`).
> - [registry.ts](../../Portal/src/workflows/registry.ts) maps `serviceKey → machine` (only `incorporation` wired; others show "No workflow configured yet").
> - **Still the hardcoded machine is the source of truth.** This is review/visualization only — NOT the DB-backed editable config layer this story specifies (no `workflowTemplates` collection, no `/api/workflows*` endpoints yet, no inline step-metadata editing). The editable config layer remains TODO.

> **✅ UPDATE (2026-06-13) — DB-backed definitions now exist (read side); editor UI deferred.**
> The data-driven foundation this story needs is **built**: workflows are stored in
> `workflowDefinitions/{id}` (versioned) and compiled at runtime (see architecture.md §1.3).
> Read endpoints exist: `GET /api/workflow-definitions`, `GET /api/workflow-definitions/:id`.
> The visualizer reads from these (no longer the hardcoded machine). **What remains for this
> story** is the WRITE/edit side, deferred to its own phase below.

> **🔜 FUTURE PHASE — Admin Workflow Editor (E10-S01 write side).** Scoped & deferred 2026-06-13.
> The seed script is a one-time migration; ongoing flow changes (we edit flows talking to business,
> and will author 50+ flows) must be doable from the UI. Planned scope:
> - Backend: CRUD on `workflowDefinitions` — create/update/**publish** (publish bumps `version`;
>   `createTask` already pins version so in-flight tasks are unaffected). Reuse `validateDefinition`
>   + a Zod schema; invalidate the workflow cache on write.
> - Portal: flesh out the stub `WorkflowSettingsPage` — list definitions, **edit step metadata**
>   (title, assignedRole, effects, deadlines, reorder, active), live-preview via the existing
>   visualizer/compiler, publish → new version.
> - **v1 scope = step-metadata editing only** (NOT topology rewiring, NOT authoring brand-new flows
>   from scratch — those are later sub-phases). Build sequence: after Phase 2 (step execution).

> **✅ BUILT (2026-06-21) — write side shipped, incl. topology editing.** Admin-only editor.
> Backend: `POST /api/workflow-definitions` (create) + `PATCH /api/workflow-definitions/:id` (update),
> both run the shared `validateDefinition` before persisting and **bump `version`** (in-flight matters
> are version-pinned, so unaffected); serviceKey collisions are rejected; `invalidateWorkflowCache()`
> is now called on every write (it was defined but never invoked — also retrofitted into the existing
> step-eta / step-assignee writes). Portal: `WorkflowEditorPage.tsx` (`/services/:serviceKey/edit`) —
> add/remove/reorder steps, edit every step field (title, description, type, role, ETA, phase, effects,
> client CTA), wire transitions + payment-gate targets, manage phases, with **live inline validation**
> and a **live diagram preview** via the same compiler the runtime uses. Reached from a service's
> "Edit workflow" button (admin only). e2e: `Portal/e2e/workflow-editor.spec.ts` (load, validation
> gating, publish round-trip with version bump, 422 on invalid, 403 for clients).
> **Note (2026-06-21):** per-step `clientVisible` + a merged single per-step settings block
> (assignee + ETA + client-visible) are being added on top of this — see the combined-settings work.

> **✅ UX REDESIGN + CREATE-FROM-SCRATCH (2026-06-27).** The editor was rebuilt for
> non-technical admins: plain-language controls ("What kind of step?", "What
> happens next?" with named step pickers, automatic-action toggles, "Who does
> this?"), an **ⓘ tooltip on every field**, "Stages" terminology, plain-language
> validation, and a collapsed "Advanced (raw)" escape hatch. A **"+ New workflow"**
> entry on the Service Catalog (`/workflows/new`) lets admins author a brand-new
> workflow from scratch in the same editor (→ `POST /api/workflow-definitions`).
> No engine/schema change — presentation layer over the existing definition model.

---

### E10-S02 — Config Sync Warning [Phase 1]

**Priority**: P1 | **Complexity**: S | **Linked spec story**: US-17 | **Dependencies**: E10-S01

> **✅ BUILT (2026-06-14) — adapted to the data-driven model.** The original two-layer check
> (`workflowTemplates.totalSteps` vs config step-doc count) is obsolete — workflows are now single
> `workflowDefinitions` documents compiled at runtime, so there's no second layer to drift from. The
> faithful equivalent is a **definition health check**: `GET /api/workflow-definitions/:id/sync-check`
> runs `validateDefinition` (hard errors: dangling transitions/gates, dangling phaseIds, dup step
> numbers) plus soft warnings (unreachable steps; steps with no phase).
> ([workflowDefinitions.controller.js](../../backend/src/controllers/workflowDefinitions.controller.js))
> - **`ServiceDetailPage`** shows a red banner (hard errors → "new matters blocked") or amber banner
>   (warnings) when the workflow isn't clean.
> - **`createTask` blocks** on hard errors with **409 `WORKFLOW_OUT_OF_SYNC`** (the spec's
>   "reject new task creation until in sync"), so a broken workflow can't spawn an unrunnable matter.

**Rationale**: When a developer updates the XState machine topology (adds a step, changes a branch), the Firestore config layer may be missing metadata for new steps. The sync check prevents broken task instantiation.

**Acceptance Criteria**:
- `GET /api/workflows/:workflowId/sync-check` — backend compares `workflowTemplates/{workflowId}.totalSteps` (set by developer on deploy, derived from machine config) with the count of `workflowTemplates/{workflowId}/steps` documents.
- If counts differ, returns `{ inSync: false, machineTotalSteps: N, configStepCount: M, missingStepNumbers: [...] }`.
- `WorkflowSettingsPage.tsx` calls `sync-check` on mount; if `inSync === false`, shows a yellow warning banner: "⚠ Config out of sync — the machine has N steps but config has M. Fill in metadata for steps [list] before using this workflow in new tasks."
- Admin can click "Fill in missing steps" to open an edit form pre-populated with blank metadata for each missing step number.
- The workflow is blocked from new task creation (`POST /api/tasks` returns 409 "Workflow config out of sync") until all steps have config entries.

**Backend endpoints needed**:
- `GET /api/workflows/:workflowId/sync-check`
- Modification to `POST /api/tasks`: call sync-check for the selected `workflowType`; reject with 409 if out of sync.

**Frontend screens/components**:
- `Portal/src/pages/workflow/WorkflowSettingsPage.tsx` (sync warning banner)

---

### E10-S03 — Collapsible Sections on Workflow Config Screens [Phase 2]

**Priority**: P3 | **Complexity**: S | **Linked spec story**: US-17 | **Dependencies**: E10-S01

**Rationale** (#68): The Workflow Editor and Service Detail config screens stack several tall sections (Workflow meta, Stages/Phase Assignment, Steps, Step Settings, Live preview), forcing a lot of scrolling. The ticket asked to *remove* the Phase Assignment section, but stakeholder direction was to keep it functional and instead let admins **collapse** sections to reclaim space.

**Acceptance Criteria**:
- On the **Workflow Editor** ([WorkflowEditorPage.tsx](../../Portal/src/pages/workflow/WorkflowEditorPage.tsx)), each section — **Workflow**, **Stages**, **Steps**, **Live preview** — is independently collapsible via a header toggle.
- On the **Service Detail** page ([ServiceDetailPage.tsx](../../Portal/src/pages/services/ServiceDetailPage.tsx)), **Configured Workflow**, **Phase Assignments**, and **Step Settings** are collapsible.
- Collapse state **persists per section** (localStorage) across reloads.
- **Live preview** additionally collapses to a slim **vertical rail** and is **drag-resizable** (reuses `useRail`), so the editor column widens; width + state persist.
- No section is removed; all config functionality (phase assignment, step settings, etc.) is unchanged.

**e2e**: `workflow-editor.spec.ts` (`#68` sections collapse and persist on reload); `service-catalog.spec.ts` / `services-eta.spec.ts` / `step-settings.spec.ts` (section titles are collapse toggles).

**Frontend screens/components**:
- New shared `Portal/src/components/common/CollapsibleSection.tsx`; `WorkflowEditorPage.tsx`, `ServiceDetailPage.tsx`, `useResizablePanels` (`useRail`).

---

## E-11 — Matter Creation, Pre-Assignment, Priority & UI Platform

**Goal**: Make matter creation a first-class action from the Matters page, let staff
**pre-configure who owns each phase** of a service's workflow so steps are auto-assigned
on creation, make **Urgent** priority visible where staff actually look (My Tasks +
dashboard) including approval to-dos, and standardise the app's list/confirm UX
(reusable data grid, in-app confirm dialog, clearer task-detail layout). Raised 2026-06-14.

> **Why these together**: S01–S04 form one operational loop — *create a matter → its work is
> already routed to the right people → the urgent/pending items surface on each person's
> worklist* — building on the assignment model (E-03 status block) and the approval chain
> (E03-S04). S05–S08 are the **UI platform** work that emerged while polishing that loop:
> the flame priority icon (S05), a reusable DataGrid + list→grid migration (S06), an in-app
> confirmation dialog replacing `window.confirm` (S07), and the task-detail Activity sidebar (S08).
>
> **Story status (all 2026-06-14):** S01 ✅ · S02 ✅ · S03 ✅ · S04 ✅ · S05 ✅ · S06 ✅ · S07 ✅ · S08 ✅.

---

### E11-S01 — Create Matter from the Matters Page [Phase 1]

**Priority**: P1 | **Complexity**: S | **Linked spec story**: US-3 | **Dependencies**: E02-S03

> **✅ BUILT (2026-06-14).** "Create Matter" button (admin/manager) on the Matters page header opens
> [CreateMatterModal.tsx](../../Portal/src/components/tasks/CreateMatterModal.tsx) — searchable client
> picker + workflow-backed service picker → `POST /api/tasks`. Client-profile "Assign Service" retained.

**Rationale**: Today a matter can only be created from a client's profile ("Assign Service" on
`ClientForm`). Staff managing the Matters list have no direct way to start a new matter — they
must navigate to the client first. A **"Create Matter"** action on the Matters page closes that
gap with a client picker + service picker, reusing the existing `POST /api/tasks`.

**Acceptance Criteria**:
- A **"Create Matter"** button on the Matters page header (admin/manager only; hidden for client
  and team_member) opens a **modal** (chosen over a separate route for mobile-friendliness).
- The modal has: a **searchable client picker** (from `GET /api/portal/users?role=client`) and a
  **service picker** limited to workflow-backed, active services (services ∩ `workflowDefinitions`).
- On submit → `POST /api/tasks { clientUid, serviceKey, serviceName }` (existing endpoint, incl. the
  E03-S04 approval gate). On success the modal closes, the list invalidates (`['tasks']`), and the
  new matter appears.
- The existing client-profile "Assign Service" flow is **retained** (both entry points work).
- Validation + error states (no client / no service selected; API error shown inline).

**Backend endpoints needed**: none new — reuses `POST /api/tasks`, `GET /api/portal/users`,
`GET /api/service-config`, `GET /api/workflow-definitions`.

**Frontend screens/components**:
- `Portal/src/pages/tasks/TasksPage.tsx` (header button + modal)
- `Portal/src/components/tasks/CreateMatterModal.tsx` (new)

---

### E11-S02 — Per-Phase Default Assignees (Service-Level Config) [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-3 / US-8 | **Dependencies**: E11-S01, E04-S08 (phases)

> **✅ BUILT (2026-06-14).** Collection `workflowPhaseAssignments/{definitionId}` + endpoints
> `GET`/`PUT /api/workflow-definitions/:id/phase-assignments` (read staff / write admin+manager;
> validates phaseId exists + assignee is staff). Editor section on
> [ServiceDetailPage.tsx](../../Portal/src/pages/services/ServiceDetailPage.tsx) ("Phase Assignments").
> `createTask` applies each phase's assignee onto its steps at creation. **Delete-guard extended**:
> `removeUser` now also counts `collectionGroup('steps').where('assignedTo','==',uid)` so a user owning
> steps (via pre-assignment / Step owner) can't be deleted and orphan them — folds in the
> "delete user with matters" requirement / TD-07.
>
> **Extension (2026-06-20) — per-STEP default assignees.** Beyond per-phase defaults, a specific step can
> now be pre-assigned to a team member. Stored as `defaultAssigneeUid` ON the step in the definition
> (version-pinned per matter, like ETAs). Endpoints `GET`/`PUT /api/workflow-definitions/:id/step-assignees`
> (read staff / write admin+manager; validates step exists + assignee is staff). UI: `StepAssigneeEditor`
> on the service detail page (one staff dropdown per step). Precedence in `createTask`: a step's own
> `defaultAssigneeUid` **overrides** its phase default; neither set → shared pool. Tests: `services-eta.spec.ts`.
>
> **UI merge (2026-06-20):** the former separate "Phase Assignments" and "Step Assignees" sections are now a
> single **"Assignments"** editor (`AssignmentsEditor` in `ServiceDetailPage.tsx`) — each phase shows its
> default-assignee dropdown with its steps nested beneath; a step defaults to "Inherit from phase" and can
> override. One Save button persists both phase and step changes (each only if edited). Steps without a
> phase render under an "Unphased steps" group.

**Rationale**: A firm runs the same workflow the same way each time — a given phase's tasks always
go to the same person/team. Configuring this **once per service workflow** means every new matter is
pre-routed: each step inherits its phase's default assignee at creation, so work lands in the right
person's "My Tasks" without manual per-step assignment.

**Decision (2026-06-14)**: Store the phase→assignee map in a **separate config collection**
`workflowPhaseAssignments/{definitionId}` (NOT on the versioned definition), so ops can re-route a
phase without bumping the workflow version. Edited in the **Services section** (the service workflow
detail page), keeping definition topology and staffing concerns separate.

**Acceptance Criteria**:
- New collection `workflowPhaseAssignments/{definitionId}` = `{ definitionId, assignments: { [phaseId]: uid|null }, updatedAt, updatedBy }`.
- Backend: `GET /api/workflow-definitions/:id/phase-assignments` (staff read) and
  `PUT /api/workflow-definitions/:id/phase-assignments { assignments }` (admin/manager write) —
  validates each `phaseId` exists on the definition and each `uid` is a staff user (rejects clients).
- The **service workflow detail page** (`ServiceDetailPage`) gains a **"Phase assignments"** section:
  for each phase of the definition, a staff-user dropdown (default "Unassigned"). Saving calls the PUT.
- **On matter creation** (`createTask`): for each instance step, resolve its `phaseId` → look up the
  phase's default assignee → set `step.assignedTo`. The matter-level `assignedTo` stays null (these are
  per-step routings, not a single matter owner). Steps in phases with no configured assignee stay
  unassigned (shared pool).
- Re-configuring assignments affects **new matters only**; in-flight matters are unchanged (consistent
  with the version-pinning model). A later edit/reassign still works per the existing step/matter
  assignment controls.
- If a configured assignee is later deleted, matter creation degrades gracefully (step left unassigned;
  no failure).
- **Delete-guard extension (folds in TD-07 / the "delete user with matters" ask, 2026-06-14):** because
  pre-assignment routes users onto *steps* (not just matter-level `assignedTo`), the user-delete guard
  ([portalUsers.controller.js](../../backend/src/controllers/portalUsers.controller.js) `removeUser`)
  must ALSO refuse deletion when the user owns any step (`collectionGroup('steps').where('assignedTo','==',uid)`),
  not only matter-level `clientUid`/`assignedTo`. Otherwise pre-assignment creates orphaned steps pointing
  at a dead UID. The 409 count includes step ownership.

**Backend endpoints needed**:
- `GET /api/workflow-definitions/:id/phase-assignments`
- `PUT /api/workflow-definitions/:id/phase-assignments`
- Modification to `POST /api/tasks` (`createTask`): apply phase assignees to seeded steps.
- Modification to `DELETE /api/portal/users/:uid` (`removeUser`): include step-assignee count in the guard.

**Frontend screens/components**:
- `Portal/src/pages/services/ServiceDetailPage.tsx` (Phase assignments editor section)
- `Portal/src/api/workflowDefinitions.ts` (get/put phase-assignments helpers)

---

### E11-S03 — Urgent Priority Visibility on My Tasks & Dashboard [Phase 1]

**Priority**: P2 | **Complexity**: S | **Linked spec story**: US-10 | **Dependencies**: E03-S01, E03-S05

> **✅ BUILT (2026-06-14).** `my-steps` rows now carry EFFECTIVE urgency (matter `isUrgent` OR active
> step `isUrgent`). **My Tasks** has an "Urgent — waiting on you" section above the assigned queue;
> the staff **dashboard** has a [MyWorkWidget.tsx](../../Portal/src/components/dashboard/MyWorkWidget.tsx)
> "Urgent — waiting on you" card. Reuses `isUrgent` (no new data model).

**Rationale**: The `isUrgent` flag already exists (E03-S05) on matters and steps, but it's not
surfaced where staff plan their day. Staff need to immediately see **which urgent items are waiting
on them**. This reuses `isUrgent` (no new data model) and adds the *visibility* layer.

**Acceptance Criteria**:
- `GET /api/tasks/my-steps` carries urgency that reflects **either** the matter `isUrgent` **or** the
  active step `isUrgent` (an urgent step makes the row urgent even if the matter isn't).
- **My Tasks**: urgent rows are visually flagged and an **"Urgent — waiting on you"** grouping/treatment
  surfaces a user's urgent assigned items first (above the rest of their assigned queue).
- **Dashboard**: a staff widget **"Urgent tasks waiting on you"** shows the count + a short list of the
  user's urgent assigned steps, linking into each matter. Zero-state hidden or shows "None".
- Urgency continues to clear naturally as steps complete (existing behaviour); no urgent item lingers
  after its step is done.

**Backend endpoints needed**:
- `GET /api/tasks/my-steps` (extend the row with effective urgency; already exists).

**Frontend screens/components**:
- `Portal/src/pages/tasks/MyTasksPage.tsx` (urgent grouping)
- `Portal/src/pages/dashboard/DashboardPage.tsx` (+ a new urgent widget component)

---

### E11-S04 — Approvals as Worklist Items [Phase 1]

**Priority**: P1 | **Complexity**: S | **Linked spec story**: US-13 | **Dependencies**: E03-S04, E03-S01

> **✅ BUILT (2026-06-14) — fixes "approvals not appearing in My Tasks".** `GET /api/tasks/my-steps`
> now also returns `approvals` (matters awaiting the caller's approval, via role-derived
> `canApprove(user, matter)` — admin + `pending_admin_approval` today, extensible). **My Tasks** shows
> an "Awaiting your approval" section; the staff **dashboard** widget shows the count + list. Each links
> to the matter's approval banner (Approve/Reject from E03-S04).
> *(Update 2026-06-14: the reassignment-offers section that briefly shared this feed was removed when
> reassignment became direct — see E03-S02.)*

**Rationale**: A matter `pending_admin_approval` (E03-S04) has no `active` step, so it never appeared
in My Tasks — yet approving it **is** a to-do for the approver. Approvals must surface as worklist
items. The approver is **role-derived, not hardcoded** (today admin approves a manager-created matter;
the model must extend to future approval rules without a rewrite).

**Acceptance Criteria**:
- A `canApprove(user, matter)` notion (helper) determines who sees a pending matter as an approval
  to-do. v1: admin + matter status `pending_admin_approval`. Designed to extend (e.g. manager approving
  team-member-created matters) without changing call sites.
- Backend: `GET /api/tasks/my-steps` (or a sibling field/endpoint) returns the set of matters awaiting
  the caller's approval, enriched (client, service, who created it, age).
- **My Tasks**: an **"Approvals"** section at the top (for users who can approve) listing pending-approval
  matters; each links to the matter's approval banner (Approve / Reject live there, E03-S04).
- **Dashboard**: the count is reflected in the urgent/approvals widget area ("N matters awaiting your
  approval").
- Non-approvers never see the section. A matter leaving `pending_admin_approval` drops out immediately.

**Backend endpoints needed**:
- Extend `GET /api/tasks/my-steps` (or add `GET /api/tasks/my-approvals`).

**Frontend screens/components**:
- `Portal/src/pages/tasks/MyTasksPage.tsx` (Approvals section)
- `Portal/src/pages/dashboard/DashboardPage.tsx` (approvals count)

---

### E11-S05 — Urgent Priority Icon (Flame) [Phase 1]

**Priority**: P3 | **Complexity**: S | **Linked spec story**: US-10 | **Dependencies**: E11-S03 | **Raised**: 2026-06-14

> **✅ BUILT (2026-06-14).** Replaced the text "Mark urgent" toggle button with a more intuitive
> **flame icon** (per user request). Filled red when urgent, grey outline when not, used consistently
> app-wide: matter header (icon button) + step hero (labelled) on the task detail, and the Urgent
> badges in the Matters grid, My Tasks, and the dashboard widget. `aria-pressed` for a11y. Reuses the
> existing `isUrgent` flag — no data change.

**Acceptance Criteria**:
- The urgent control is a flame icon (toggle), filled+red when active; consistent across matter header,
  step hero, list/grid badges and the dashboard widget.
- My Tasks work grid has a sortable + searchable **Priority** column (Urgent / Normal), urgent on top.

**Frontend screens/components**:
- `Portal/src/pages/tasks/TaskDetailPage.tsx`, `MyTasksPage.tsx`, `TasksPage.tsx`,
  `Portal/src/components/dashboard/MyWorkWidget.tsx`.

---

### E11-S06 — Reusable Data Grid + List→Grid Migration [Phase 1]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: — | **Dependencies**: E09 (Users grid pattern) | **Raised**: 2026-06-14

> **✅ BUILT (2026-06-14).** Extracted the Users-page table pattern into a single reusable
> **`DataGrid<T>`** ([Portal/src/components/common/DataGrid.tsx](../../Portal/src/components/common/DataGrid.tsx)):
> sortable headers, global search, client-side pagination, desktop div-grid table + optional mobile-card
> renderer, loading/error/empty states, and an **`onRowClick`** that makes whole rows clickable
> (cursor + hover). Migrated these list pages from ad-hoc tables/cards to `DataGrid`:
> - **Matters** ([TasksPage.tsx](../../Portal/src/pages/tasks/TasksPage.tsx)) — sortable Client/Service,
>   Status, Payment, Progress, Updated, Actions; row → matter detail.
> - **My Tasks** ([MyTasksPage.tsx](../../Portal/src/pages/tasks/MyTasksPage.tsx)) — two grids: "Awaiting
>   your approval" + "My work" (assigned + pool combined with a sortable **Queue** column; Priority column).
> - **Reports** — All / Completed / Pending (per reason group) / Master Sheet
>   ([reportColumns.tsx](../../Portal/src/pages/reports/reportColumns.tsx) shared columns); server-side
>   status/payment/date filters retained, CSV export retained; rows → matter detail.

**Acceptance Criteria**:
- One `DataGrid<T>` component is the shared basis for Users-style lists; supports sort, search, pagination,
  mobile cards, and optional `onRowClick`.
- Matters, My Tasks (both sections), and all four report pages render via `DataGrid` with clickable rows
  that open the matter (`/tasks/:id`).
- Pre-existing server-side report filters and CSV export are preserved.

**Frontend screens/components**:
- `Portal/src/components/common/DataGrid.tsx` (new), `Portal/src/pages/reports/reportColumns.tsx` (new),
  `TasksPage.tsx`, `MyTasksPage.tsx`, `reports/*`.

---

### E11-S07 — App Confirmation Dialog (replace window.confirm) [Phase 1]

**Priority**: P3 | **Complexity**: S | **Linked spec story**: — | **Dependencies**: E01-S04 | **Raised**: 2026-06-14

> **✅ BUILT (2026-06-14).** Native `window.confirm()` for destructive actions replaced with a styled,
> promise-based in-app dialog — `ConfirmProvider` + `useConfirm()`
> ([ConfirmDialog.tsx](../../Portal/src/components/common/ConfirmDialog.tsx),
> [confirmContext.ts](../../Portal/src/components/common/confirmContext.ts)), mounted at the app root.
> Usage: `if (await confirm({ title, message, tone: 'danger', confirmLabel: 'Delete' })) …`. Wired into
> the **delete matter**, **delete user**, and **delete lead** flows.
> - ✅ DONE (2026-06-14): `window.alert()` error popups (mutation onError handlers across
>   tasks/services/users/reports) replaced with an in-app **toast** system — `ToastProvider` +
>   `useToast()` ([ToastProvider.tsx](../../Portal/src/components/common/ToastProvider.tsx),
>   [toastContext.ts](../../Portal/src/components/common/toastContext.ts)), mounted at the app root.
>   `toast.error/success/info`; errors linger longer, all auto-dismiss + manually dismissable. No
>   `window.alert()` remains in `Portal/src`.

**Acceptance Criteria**:
- A single app-wide confirm dialog (our UI, not the browser's) is used for all destructive confirmations.
- Delete matter / user / lead use it with a danger tone and explicit confirm label.

**Frontend screens/components**:
- `Portal/src/components/common/ConfirmDialog.tsx`, `confirmContext.ts`; `TasksPage.tsx`,
  `users/UsersPage.tsx`, `reports/ContactLeadsReport.tsx`, `main.tsx`.

---

### E11-S08 — Task Detail: Activity in a Sticky Sidebar [Phase 1]

**Priority**: P3 | **Complexity**: S | **Linked spec story**: US-1 | **Dependencies**: E-03 redesign | **Raised**: 2026-06-14

> **✅ BUILT (2026-06-14).** UX review flagged that the Activity feed stacked *below* the current step
> competed with the action zone and pushed the step list down. Moved Activity into a **sticky right
> sidebar** (xl+) beside the hero/steps, capped height with internal scroll; on smaller screens it
> collapses below the content. ([TaskDetailPage.tsx](../../Portal/src/pages/tasks/TaskDetailPage.tsx))

**Acceptance Criteria**:
- On wide screens Activity is a sticky right column; on narrow screens it stacks below the step content.
- The step list is reachable without scrolling past the full activity history.

---

## E-12 — Client vs Internal View Separation

**Goal**: Ensure the client-facing view never exposes internal operational detail. A client must see a
clean, client-appropriate picture of *their* service — never internal team assignees, internal-only
activity events, or staff mechanics. Raised 2026-06-14.

> **✅ BUILT (2026-06-14).** S01 ✅ · S02 ✅ · S03 ✅. The client↔internal boundary is now hardened
> server-side: client reads get a projected payload (no `assignedTo`/owner/audit fields) and a
> whitelisted, actor-masked activity feed; the client UI hides Step-owner controls. Don't rely on
> hiding in the UI — the API itself withholds internal data from clients.

---

### E12-S01 — Hide Internal Assignees & Owner Controls from Clients [Phase 1]

**Priority**: P1 | **Complexity**: S | **Linked spec story**: US-1 | **Dependencies**: E-03, E-04

> **✅ BUILT (2026-06-14).** `projectTaskForClient()` strips `assignedTo`/`createdBy`/`adminOverride`/
> internal step fields from `getTask`+`listTasks` for clients; `TaskDetailPage` hides the Step-owner
> block for clients (`!role.isClient`). Matter-owner controls were already `canAssign`-gated (staff only).

> **✅ EXTENDED (2026-06-21) — per-step client visibility.** Steps now carry a `clientVisible`
> boolean on the workflow definition (default `true`). `getTask` for a client DROPS steps whose
> definition marks `clientVisible === false` (`clientVisibleStepSet()` + `projectTaskForClient(task,
> visibleSet)`), so internal-only steps (e.g. "DSC preparation", "Form Check") never appear in the
> client's step list — matching the business sheet's "Steps viewed in client interface" column.
> Configurable per step in two places: the service **Step Settings** block and the **Workflow Editor**
> (a "Visible to client" toggle). The company-incorporation seed was rewritten to the 44-step sheet
> with `clientVisible` set on the 16 client-facing steps. e2e: `Portal/e2e/step-settings.spec.ts`
> (combined settings + client-projection filtering).

**Rationale**: Clients should not see *who internally* is working their matter (Step owner, Matter owner,
assignee names, reassignment controls). These are internal staffing details.

**Acceptance Criteria**:
- The client task view shows no Step-owner / Matter-owner pickers, assignee names, or reassign controls.
- Backend: `GET /api/tasks/:id` and `/steps` responses for a **client** omit (or null) `assignedTo` and
  any internal-only fields — defence at the API, not just the UI.
- Staff views are unchanged.

**Backend/Frontend**:
- `backend/src/controllers/tasks.controller.js` (role-aware projection for client reads).
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (client branch hides owner/assignee UI).

---

### E12-S02 — Client-Safe Activity Feed [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-1 | **Dependencies**: E03-S06 (events), E12-S01

> **✅ BUILT (2026-06-14).** `listTaskEvents` filters to a `CLIENT_EVENT_WHITELIST`
> (COMPLETE_STEP, BRANCH_DECISION, CLIENT_APPROVE/REJECT, GOVT_APPROVE/REJECT, RECORD_PAYMENT) for
> clients; internal events (STEP_REASSIGNED, TASK_APPROVED/REJECTED, ADMIN_OVERRIDE_PAYMENT) are dropped.
> Actor names are masked to "You" (own actions) / "Our team" (everyone else); `byRole` is nulled. Staff
> still get the full feed with real names.

**Rationale**: The activity thread currently records internal events (reassignments, step-owner changes,
internal comments, payment-override mechanics, govt-step internals). A client should see only events
meaningful to them — their own approvals/rejections, status/stage changes, document requests, completion.

**Acceptance Criteria**:
- A **client-safe event whitelist** governs what `GET /api/tasks/:id/events` returns to a client (e.g.
  matter created/approved, stage completed, client-action requested, client approve/reject, matter
  completed). Internal events (`STEP_REASSIGNED`, internal `COMPLETE_STEP` detail, payment overrides,
  internal comments) are excluded for clients.
- Event actor identity is generalised for clients ("Our team") rather than naming internal staff.
- Filtering is enforced **server-side** by role; staff still get the full feed.
- The client task view's Activity reflects only the whitelisted, client-friendly entries.

**Backend/Frontend**:
- `backend/src/controllers/tasks.controller.js` `listTaskEvents` (role-aware whitelist + actor masking).
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (client Activity copy).

---

### E12-S03 — Client View Audit Pass [Phase 1]

**Priority**: P2 | **Complexity**: S | **Linked spec story**: US-1 | **Dependencies**: E12-S01, E12-S02

> **✅ DONE (verified 2026-06-14).** Swept every client-reachable surface. Findings:
> - `getTask`/`listTasks`/`listTaskEvents` — the only client-reachable task data paths — all projected (S01/S02).
> - Reports (`/api/leads`, `/api/reports/*`) are `requireRole('admin','manager')` (+team_member for leads) — no client access.
> - `my-steps` 403s clients. Matters grid (TasksPage) shows clients only Service/Status/Payment/Progress — no assignee column.
> - StepHeroPanel Step-owner block hidden for clients; matter-owner picker is staff-only (`canAssign`).
> No remaining leaks. (Approval/rejected status labels are unreachable by clients since clients never create matters.)

**Rationale**: A holistic sweep of every client-facing surface to catch any remaining internal leakage
(labels, tooltips, step internal notes, "with our team" vs internal role names, urgent flags meant for
ops, etc.).

**Acceptance Criteria**:
- Reviewed: client task list, task detail (Steps/Documents/Payments), journey/stage cues, and any
  client-visible report/profile surfaces — none expose internal assignees, internal events, or staff-only
  controls.
- Findings tracked and fixed; documented in this story.

---

## E-13 — Per-Step ETAs & SLA Tracking

**Goal**: Make every matter time-aware. Each step in a service's workflow can be configured with an
expected duration (an ETA / SLA), and the system derives a per-step and whole-matter **due date** as a
matter progresses, surfaces what's **running late**, and exposes "time on step" / "time to complete" for
ops visibility. Configured once at the **service (workflow definition) level**; applied automatically to
every matter created from that service. Raised 2026-06-14.

> **✅ PHASE-1 BUILT (status reconciled 2026-06-21).** The time-aware core shipped: ETA config
> (S01), derived per-step + whole-matter due dates (S02), and "running late" visibility (S03) are all
> in code. ETA config lives on the definition's steps (`typicalDurationDays`); due dates are computed
> server-side at matter creation / on each transition and stored on the step instance so reports and
> worklists sort/filter by lateness without recomputation.
> **Still pending (Phase 2):** SLA / Delay report (S04) and SLA breach notifications (S05, gated on E-07 email).

**Why now**: We already pre-assign work per phase and flag urgency manually (E-11). The missing piece is
*objective* timeliness — without ETAs, "running late" is guesswork and the journey tracker (E04-S08) has
no time dimension. This turns the workflow config into an SLA engine.

---

### E13-S01 — Per-Step ETA Configuration (Service Level) [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-9, US-10 | **Dependencies**: E10-S02, E11-S02

> **✅ BUILT (2026-06-14).** Used the definition schema's existing `typicalDurationDays` field (already
> documented there as "powers ETA + delay states") rather than a new `etaDays`. `validateDefinition`
> now rejects a negative/non-numeric ETA; `syncCheckDefinition` warns on partial coverage
> (some-but-not-all steps have an ETA). Write path:
> `GET/PUT /api/workflow-definitions/:id/step-etas` (admin/manager write) sets `typicalDurationDays` on
> the matching steps and **bumps `version`** (definitions are version-pinned per matter, so in-flight
> matters are unaffected; new matters inherit the change). UI: `StepEtaEditor` on the service detail page
> beside Phase Assignments (per-step day input + live total), edits-overlay + cache-write pattern.
>
> **Update (2026-06-20):** steps with no configured ETA now default to **2 days** (`DEFAULT_STEP_ETA_DAYS`
> in `tasks.controller.js` `etaDaysOf`), so every step — and therefore every matter — gets a projected
> due date out of the box. An explicit per-step value in Workflow Settings still overrides the default.

**Rationale**: Each step of a service workflow should carry an expected duration so the system can compute
due dates. Configured on the workflow definition (per service), the same place per-phase assignees are
set — one config, applied to all matters of that service.

**Acceptance Criteria**:
- A workflow step can carry an `etaDays` (or `etaHours`) value in the definition schema (optional;
  unset = untracked). Validated by `validateDefinition` (non-negative number).
- An admin/manager can edit each step's ETA from the service detail page (alongside Phase Assignments),
  persisted to the definition; `getWorkflowSyncCheck` flags definitions with partial/missing ETAs as a
  *warning* (not an error).
- Editing ETAs does not alter in-flight matters (definitions are version-pinned per matter); applies to
  matters created after the change.

**Backend/Frontend**:
- `shared/workflows/definitionSchema.js` (add `etaDays` to step shape + validation).
- `backend/src/controllers/workflowDefinitions.controller.js` (persist step ETAs; surface in sync-check).
- `Portal/src/pages/services/ServiceDetailPage.tsx` (per-step ETA editor near PhaseAssignmentsEditor).

---

### E13-S02 — Derived Due Dates on Matter Steps [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-9 | **Dependencies**: E13-S01

> **✅ BUILT (2026-06-14).** `createTask` stamps the active first step's `startedAt`/`dueAt` and the
> matter's `matterDueAt` (now + sum of remaining step ETAs); deferred to `approveTask` for
> manager-created matters (the clock starts when work actually starts). `transitionTask` stamps the
> completed step's `onTime` (completedAt ≤ its `dueAt`), starts the newly-active step's clock, and
> re-projects `matterDueAt` from the landing step. Steps without an ETA get no `dueAt` (and contribute 0
> to the projection). All computed server-side (single source of truth). Helpers: `addDaysIso`,
> `etaDaysOf`, `projectMatterDueAt` in `tasks.controller.js`.

**Rationale**: When a matter is created and as it advances, each step needs a concrete **due date** so
lateness is objective and sortable.

**Acceptance Criteria**:
- On matter creation, the first/active step gets `startedAt` (now) and `dueAt` (= startedAt + step ETA).
- On each forward transition, the newly-active step is stamped `startedAt`/`dueAt`; the completed step
  records `completedAt` and `onTime` (completedAt ≤ dueAt). Steps without an ETA get no `dueAt`.
- A whole-matter projected completion (`matterDueAt`) is derived from the sum of remaining step ETAs and
  stored/denormalized on the task for list display.
- Due dates are computed server-side in `createTask` + `transitionTask` (single source of truth).

**Backend**:
- `backend/src/controllers/tasks.controller.js` (`createTask`, `transitionTask` stamp `startedAt`/`dueAt`/`onTime`).

---

### E13-S03 — "Running Late" Visibility (My Tasks, Matters, Dashboard) [Phase 1]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-9, US-10 | **Dependencies**: E13-S02

> **✅ BUILT (2026-06-14).** Shared `lib/dueDate.ts` (`dueInfo` → tone/label/days + `DUE_BADGE_CLASS`)
> drives all surfaces. My Tasks work grid: sortable **Due** column (overdue sorts to top; untracked
> last) + due badge on mobile cards (`my-steps` now returns the active step's `dueAt`). Matters grid:
> a **Due** column (staff only — clients don't see an internal SLA) off `matterDueAt`. Dashboard
> `MyWorkWidget`: an "Overdue — waiting on you" section mirroring the urgent one. All lateness derived
> client-side from `dueAt`/`matterDueAt` vs now — no extra backend calls.

**Rationale**: Computed due dates are only useful if late work is visible where staff already look.

**Acceptance Criteria**:
- My Tasks gains a **Due / lateness** column (sortable): "Overdue by Nd", "Due today", "Nd left". Overdue
  rows are visually flagged (like urgent).
- The Matters grid shows a due/late indicator; the staff dashboard widget gains an "Overdue — waiting on
  you" section (mirrors the urgent widget).
- Lateness is derived from `dueAt` vs now on the client; no extra backend calls (data already on the row).

**Frontend**:
- `Portal/src/pages/tasks/MyTasksPage.tsx`, `TasksPage.tsx`, `components/dashboard/MyWorkWidget.tsx`.

---

### E13-S04 — SLA / Delay Report [Phase 2]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-9 | **Dependencies**: E13-S02, E08-S02

> **✅ BUILT (2026-06-21).** `GET /api/reports/sla` (admin/manager) aggregates lateness across all
> in-flight matters from server-stamped per-step `dueAt`/`onTime` (E13-S02 — never recomputed):
> `breaches[]` = every ACTIVE step that is overdue or at-risk (within an `atRiskDays` window) with
> service / phase / assignee / breach-age; plus `onTimeByService` and `onTimeByPhase` completion-rate
> summaries. Portal: `SlaReport.tsx` (`/reports/sla`) — summary chips, an at-risk-window control, a
> searchable DataGrid (rows link to the matter), and on-time-rate bars; linked from the Reports hub.
> e2e: `Portal/e2e/sla-report.spec.ts` (page + aggregation contract + client 403/route gating).

**Rationale**: Management needs an aggregate view of where matters are slipping (which service, which
phase, which assignee) — the reporting counterpart to E08-S02 (Workload/Delay).

**Acceptance Criteria**:
- A report lists overdue/at-risk steps across all matters with filters (service, phase, assignee, age of
  breach) and sortable lateness, reusing the shared DataGrid; rows link to the matter.
- On-time-completion rate per service/phase is summarized.

**Frontend/Backend**:
- `backend/src/controllers/reports.controller.js` (SLA aggregation), `Portal/src/pages/reports/` (new report).

---

### E13-S05 — SLA Breach Notifications [Phase 2]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-9 | **Dependencies**: E13-S02, E-07

**Rationale**: Proactive alerting when a step is overdue (or approaching its due date) so work is chased
before it breaches — depends on the notification/email subsystem (E-07).

**Acceptance Criteria**:
- A scheduled check flags steps past `dueAt` (and optionally approaching it) and notifies the step
  assignee + matter owner via the E-07 in-app/email channels.
- Configurable thresholds (e.g. notify at due, +1 day, +3 days); de-duplicated so one breach doesn't spam.

**Backend**:
- Scheduled job + `EFFECT_HANDLERS` (NOTIFY/SEND_EMAIL) once E-07 lands.

---

## E-14 — Matter Detail UX — Collapsible/Resizable Panels & Activity History

**Goal**: Give staff more usable horizontal space and a less noisy activity feed on the matter detail screen. The three-column layout (Stages rail | content | Activity) stays, but each rail becomes collapsible and user-resizable, and the Activity feed defaults to the current step with older steps behind an expander. The header is compacted (Back moved into it, destructive actions behind a ⋮ menu) to reclaim vertical space, and tables across the app wrap/resize instead of overflowing.

**Source**: GitHub #72 (remove/expand — reinterpreted as *collapsible + resizable* per stakeholder decision, keeping Stages), #73 (activity history), #88 (table column overflow).

---

### E14-S01 — Collapsible & Resizable Matter Panels [Phase 2]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-2 | **Dependencies**: E11-S08

**Rationale**: Stakeholder rejected outright removal of the Stages rail (#72). The real pain is fixed-width panels that waste/limit space. Instead: keep Stages, Activity, and the app's left navigation, but let the user collapse each and drag to resize — persisted so the layout sticks.

**Acceptance Criteria**:
- On the matter detail screen ([TaskDetailPage.tsx](../../Portal/src/pages/tasks/TaskDetailPage.tsx)), the **Stages rail** and the **Activity rail** each have a collapse/expand toggle. Collapsed rails free their width for the content column.
- Both rails are **drag-resizable** via a divider handle; the content column reflows. Widths are clamped to sane min/max.
- The app's **left navigation** (sidebar) is collapsible (icon-rail) as well.
- Collapsed/expanded state and rail widths **persist per user** (localStorage) across reloads.
- Mobile/`lg` fallbacks (existing MobileStagePicker, inline Activity) continue to work; resize/collapse affordances are desktop-only (`xl`).
- No change to workflow navigation or data — purely presentational.

**Header compaction (added — #72 follow-up):**
- "Back to Matters" moves **into the page header** (via a `PageShell` `back` slot) instead of a separate row that pushed content down, removing the large empty band above the tabs.
- Destructive admin actions (**Archive**, **Stop workflow**) collapse into a header **⋮ actions menu** instead of full-width buttons.
- Page-header vertical spacing tightened.

**e2e**: `matter-layout.spec.ts` (rails collapse/persist, sidebar icon-rail), `stop-workflow.spec.ts` (⋮ menu offers Archive + Stop on active matters).

**Frontend screens/components**:
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (rails, header, `MatterActionsMenu`), `PageShell.tsx` (`back` slot), sidebar component, `useResizablePanels` (`useRail`) hook.

---

### E14-S02 — Activity Feed: Current Step by Default + "Show Previous Steps" [Phase 2]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-2 | **Dependencies**: E14-S01

**Rationale** (#73): The Activity feed shows the whole history at once, which is noisy. Default to just the current step's activity, with older steps behind an expander.

**Acceptance Criteria**:
- The Activity panel shows only events for the **most recent / current workflow step** by default.
- A **"Show Previous Steps"** control expands to reveal earlier steps' activity, grouped by step.
- Long comments **wrap** fully (no overflow/overlap) and **preserve line breaks/whitespace** (e.g. `whitespace-pre-wrap`).
- Multiple comments on the same step render in **chronological order**.
- Applies to both internal and client activity views (client sees only client-visible events, unchanged).

**e2e**: `matter-layout.spec.ts` (`#73` Activity defaults to current step + "Show previous steps" expander).

**Frontend screens/components**:
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (ActivityFeed / Section rendering).

> **Follow-up (2026-07-11).** The client clarified the default was too narrow: hiding the *immediately-previous* step's activity by default (e.g. current = Step 23, but Step 22's "Documents requested / Reminder sent / Awaiting response" were hidden until expanding) still caused confusion. **Default now shows the CURRENT step's activity PLUS the immediately-PREVIOUS step's** — only step N-2 and earlier hide behind "Show previous steps". "Previous" is resolved from the ordered DEFINITION sequence (not `stepNumber − 1`, which can skip over gaps — #66). e2e: a new `matter-layout.spec.ts` case leaves distinct remarks on two consecutive plain steps and asserts the immediately-previous one is visible by default while the one before it is not (until expanded).

---

### E14-S03 — Table Column Overflow: Wrap + User-Resizable Columns [Phase 2]

**Priority**: P2 | **Complexity**: S | **Linked spec story**: US-2 | **Dependencies**: E08-S06

**Rationale** (#88): Across the app, table cell text overflowed into neighbouring columns (e.g. an email overlapping the service name, `pending_admin_approval` overlapping priority), making grids unreadable.

**Acceptance Criteria**:
- Cell content **wraps** (`break-words`) inside its column instead of spilling into adjacent columns; any legacy `truncate` styling is neutralised to wrap.
- Columns are **user-resizable** by dragging the header edge; the handle is exposed as `role="separator"` / `aria-label="Resize column"`.
- Adjusted widths **persist across reloads** per table (localStorage, keyed by a `tableId`).
- Fixed once in the shared **DataGrid** so **every** table benefits (all report grids + Tasks / My Tasks / Users).

**e2e**: `master-sheet.spec.ts` (`#88` columns resizable + width persists).

**Frontend screens/components**:
- `Portal/src/components/common/DataGrid.tsx` (wrap + resize + `columnSizing` persistence); `tableId` wired into all report and task grids.

---

### E14-S04 — Archive Available for Completed Matters [Phase 2]

**Priority**: P3 | **Complexity**: XS | **Linked spec story**: US-2 | **Dependencies**: E14-S01

**Rationale**: The header ⋮ actions menu was gated to `active`/`pending` matters, so a **completed** matter had no way to be archived even though the backend already permits archiving from any non-archived status.

**Acceptance Criteria**:
- The ⋮ actions menu is available on **completed** matters (admin-only) and offers **Archive**.
- **Stop workflow** is **not** offered on completed matters (a finished workflow can't be stopped).
- Archiving a completed matter transitions it to `archived` (backend unchanged; it already allowed this).

**e2e**: `stop-workflow.spec.ts` (completed matter can be archived; ⋮ offers Archive but not Stop).

**Frontend screens/components**:
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (`MatterActionsMenu` `canStop` flag + status gate).

---

### E14-S05 — Stopped Matters Are Frozen: Restart Is Admin-Only [Phase 2]

**Priority**: P1 | **Complexity**: S | **Linked spec story**: US-2 | **Dependencies**: E14-S01

**Rationale** (#89): When an admin **stops** a workflow it becomes `cancelled`. Restart is already admin-only (`restartTask`), but the **transition endpoint had no status guard** — so any staff member (e.g. a manager) could complete a step on a cancelled matter, which silently **re-activated** it, bypassing the admin-only restart. Stopped work must stay stopped until an admin explicitly restarts it.

**Acceptance Criteria**:
- A `cancelled` (admin-stopped) matter **cannot be advanced** by anyone via `POST /api/tasks/:id/transition` — the backend rejects it (`409 MATTER_NOT_ACTIVE`, message "This matter was stopped. Only an admin can restart it.").
- The same freeze applies to other terminal states (`completed`, `rejected`, `archived`).
- The **only** way to reactivate a cancelled matter remains the admin-only restart (`restartTask`), unchanged.
- **UI**: the current-step action panel (Complete Step / approve / etc.) is **not shown** on a non-advanceable matter (only `active`/`pending` show it), so a non-admin never sees a way to move a stopped matter forward.

**e2e**: `stop-workflow.spec.ts` (a stopped matter can't be advanced by a manager — API 409 + no Complete Step control; only an admin can restart).

**Backend/Frontend**:
- `backend/src/controllers/tasks.controller.js` (`transitionTask` terminal-status guard).
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (`isAdvanceable` gate on the step hero panel).

---

### E14-S06 — Admin-Approval Steps: Client-Hidden, Admin-Only Action [Phase 2]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-13 | **Dependencies**: E11-S02, E12-S01

**Rationale** (#90): Steps that require **admin approval** were exposed to the client (visible + a working Approve button) and completable by non-admin staff. An admin-approval step must be an internal control: the client should never see or act on it, and only an **admin** may approve/complete it — a **manager can view but not act**.

**Model** (chosen: reuse assignee = admin): a step is an "admin-approval step" when its **active step's `assignedRole === 'admin'`** (declared on the definition step / phase, stamped onto the step at matter creation). No new step type or schema migration.

**Acceptance Criteria**:
- **Client-hidden**: an admin-approval step is excluded from the client projection — the client never sees it in the step list, progress tracker, or as an actionable step (regardless of any `CLIENT_APPROVE` transition it carries).
- **Admin-only action**: completion/approval events on an admin-approval step are accepted **only** from `role === 'admin'`. A manager, team member, or client is rejected (`403 ADMIN_APPROVAL_REQUIRED`), including the client-approve path — so a client can't approve it even via the API.
- **Manager view-only**: a manager can open the matter and SEE the admin-approval step, but the UI shows no approve/complete control for them.
- Existing non-admin steps are unaffected (team/client/govt behaviour unchanged).

**e2e**: `step-execution.spec.ts` / a dedicated case — a client cannot see or approve an admin-approval step (API 403 + not in client projection); a manager sees it but has no action (API 403); an admin can complete it.

**Backend/Frontend**:
- `backend/src/controllers/tasks.controller.js` (`transitionTask` admin-approval gate; client projection excludes `assignedRole === 'admin'` steps).
- `Portal/src/pages/tasks/TaskDetailPage.tsx` (hide the action for non-admins on an admin-approval step).

---

## E-15 — Document Naming & Step Configuration (Visibility, Status/Notes, Descriptions)

**Goal**: Make workflow steps configurable and legible: uploaded documents show their type name; the client-visibility toggle actually works; each step carries **independent** internal vs client status/notes; and admins can attach multiple audience-tagged descriptions per step.

**Source**: GitHub #79, #80, #81, #82.

---

### E15-S01 — Display Document Type Name for Uploads [Phase 2]

**Priority**: P2 | **Complexity**: S | **Linked spec story**: US-5 | **Dependencies**: E05-S01

**Rationale** (#79): Uploaded documents render generically; users can't tell a PAN from an Address Proof at a glance.

**Acceptance Criteria**:
- Each uploaded document displays its selected **document type name** (e.g. PAN, TAN, Address Proof) in the document card.
- The name is shown consistently in **both internal and client** document views.
- Documents without a captured type fall back gracefully to the file name.

**Backend/Frontend**:
- `documents.controller.js` (persist/return `docType`/`label`), `DocumentsPanel.tsx`, upload flow captures the type.

---

### E15-S02 — Fix Client-Visible Toggle in Step Configuration [Phase 2]

**Priority**: P1 | **Complexity**: S | **Linked spec story**: US-6 | **Dependencies**: E10-S01, E12-S01

**Rationale** (#80): The "Client Visible" checkbox on a step does not correctly gate client visibility.

**Acceptance Criteria**:
- Checking **Client Visible** on a step makes that step (and its client-facing content) visible to the client; unchecking hides it.
- Enforced consistently on **both** the client view and the internal view, and on the **backend** projection that filters client-facing data (not UI-only).
- Existing workflow execution logic is unaffected.

**Backend/Frontend**:
- Workflow definition step flag (`clientVisible`), `projectTaskForClient`/client projection in `tasks.controller.js`, Workflow Editor step settings.

> **Re-verified (2026-07-11).** The client reported it was "Not working" again after the original fix. Re-audited the full path end to end and added a genuine UI-DRIVEN e2e test (`step-settings.spec.ts`) that clicks the actual checkbox in the browser, saves, and checks the client's rendered step list (not just an API call) — it passes: unchecking hides the step for the client, re-checking restores it, both observed through real navigation. No code defect found in this pass; the mechanism works correctly today. If it's still reported as broken, the next step is a live screen-share/repro session, since static analysis and automated UI testing both show correct behavior.

---

### E15-S03 — Independent Internal vs Client Status & Notes per Step [Phase 2]

**Priority**: P2 | **Complexity**: L | **Linked spec story**: US-6 | **Dependencies**: E15-S02

**Rationale** (#81): Steps need two independent presentation channels — what internal staff see vs what the client sees — without one leaking into the other.

**Acceptance Criteria**:
- Step settings expose two sections: **Internal View** (Internal Status, Internal Notes) and **Client View** (Client Status, Client Note/Description), gated behind the Client-Visible toggle for the client side.
- Internal users see only internal status/notes + internal actions (assignee, priority, uploads); clients see only client status/notes + client actions.
- The two are **fully independent** — editing one never changes the other.
- **Admin-only** to modify; admin can add/edit/clear either.
- **Existing workflows migrate automatically** with no data loss (new fields default empty/derived from current values).

**Backend/Frontend**:
- Workflow definition step schema (`internalStatus`, `internalNotes`, `clientStatus`, `clientNote`), migration on load/seed, Workflow Editor, TaskDetailPage rendering split by audience.

> **Bug found & fixed (2026-07-11).** The client reported the configured status "isn't showing/updating" for the active step, with a screenshot of the editor's Client Status field. Root cause: `statusFor()`/`descFor()` (the audience-aware readers) were only ever passed to `ExpandableStepRow` — the collapsed step-LIST row — and never to `StepHeroPanel`, the current-step ACTION card that's the primary place a user looks and acts. So a step's configured status/description had no visible home while it was the active step; it only appeared once the step was completed and the list row was inspected. Fixed by threading `statusLabel`/`description` into `StepHeroPanel` too: the status renders as a badge next to "Current step · N", and the audience-tagged description(s) replace the legacy raw `step.description` (falling back to it). Same fix serves #82 (multi-description) since `descFor()` already joins all of the viewer-audience descriptions. e2e: `hero-status-notes.spec.ts` proves staff see internal-only content and clients see client-only content, scoped to the hero panel specifically (not just the list row).

---

### E15-S04 — Multiple Audience-Tagged Descriptions per Step [Phase 2]

**Priority**: P3 | **Complexity**: M | **Linked spec story**: US-6 | **Dependencies**: E15-S03

**Rationale** (#82): One description per step is limiting; admins want several, each targeted at internal or client audiences.

**Acceptance Criteria**:
- Step settings provide **Add Description**; admin can add unlimited descriptions, **edit**, and **delete** each.
- Each description is tagged **Internal** or **Client**; only descriptions for the viewer's audience render.
- Admin-only to modify; existing single descriptions migrate into the list.

**Backend/Frontend**:
- Step schema `descriptions: [{ id, audience, text }]`, Workflow Editor list editor, TaskDetailPage renders the audience-filtered set.

> **Bug fixed alongside #81 (2026-07-11)**: multi-descriptions had the same hero-panel gap — see the #81 follow-up above (same fix, `descFor()` now reaches `StepHeroPanel`).
>
> **Separate, NOT-YET-IMPLEMENTED ask surfaced in the client's latest comment**: configurable **structured comment/input fields** per step (e.g. "Comment 1: Company Name", "Comment 2: Business Object") — distinct from admin-authored *description* text, this is a mini-form the step's actor fills in. Out of scope for this fix; needs its own design (field definitions on the step schema, an input UI, and where the entered values are stored/surfaced). Flagged for a follow-up issue rather than silently reinterpreted as "more descriptions."

---

## E-16 — Comment Draft Autosave

### E16-S01 — Save Draft / Autosave for Comment Boxes (Internal & Client) [Phase 2]

**Priority**: P3 | **Complexity**: M | **Linked spec story**: US-2, US-5 | **Dependencies**: E03-S06

**Rationale** (#83): Users lose in-progress comments when they navigate away. Autosave/Save-Draft protects the work.

**Acceptance Criteria**:
- Every comment box (internal and client) autosaves the draft as the user types (debounced) — or offers an explicit **Save Draft**.
- The draft **restores automatically** when the same box is reopened.
- A status line shows **"Draft saved" / "Last saved: N minutes ago"**, distinct from a submitted comment.
- Users can keep editing a restored draft; on **successful submit** the draft is **cleared**.
- Drafts are scoped **per step and per user** (no cross-user/cross-step leakage); only the owner can access their draft.
- Client-side persistence (localStorage keyed by `taskId:stepNumber:uid`) is acceptable for Phase 2; no backend endpoint required.

**e2e**: `interactions.spec.ts` (comment draft autosaves, restores on reopen, clears on submit) — see coverage audit.

**Frontend**:
- A `useCommentDraft(taskId, stepNumber, uid)` hook + wiring into the comment inputs in `TaskDetailPage.tsx` (and any client comment box).

---

## E-17 — Professional Assignment on Matters

### E17-S01 — "Professional" Field on Create Matter + Filters/Reports [Phase 2]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-3, US-7 | **Dependencies**: E11-S01

**Rationale** (#85): Matters should record the responsible **professional**; used for filtering and reporting.

**Acceptance Criteria**:
- Create Matter/Service form has an **optional Professional dropdown** listing active professionals (searchable/filterable).
- Existing matters work without a professional (nullable, no forced backfill).
- Matters can be **filtered/searched by professional**; the field appears in **Excel exports and relevant reports**.
- The assigned member can **update** the professional after creation.

**Backend/Frontend**:
- `task.professionalUid`/`professionalName`, `taskCreateSchema` + patch path, `CreateMatterModal.tsx`, matter list filter, report columns.

---

## E-18 — Centralized Reporting Module

**Goal** (#84): One centralized reporting system. The existing **Master Sheet** is the primary Admin report; standalone reports are generated from the same underlying task/payment/client data with **Excel (.xlsx) download, search, filter, sort, and real-time auto-update**. Clients see only their own reports.

**Cross-cutting requirements (all reports)**:
- **Excel (.xlsx)** export (not just CSV) — use a spreadsheet lib (e.g. `exceljs`/`xlsx`) server-side or a client-side generator.
- **Search**, **column filter**, **column sort**.
- **Real-time auto-update** — reports refetch on an interval / React Query `refetchInterval` (or invalidate on relevant mutations).
- Role-gated: admin/manager for internal reports; clients restricted to their own (E18-S05).

---

### E18-S01 — Master Sheet Expansion + .xlsx/Search/Filter/Sort/Auto-update [Phase 2]

**Priority**: P1 | **Complexity**: L | **Linked spec story**: US-7 | **Dependencies**: E08-S05, E17-S01

**Rationale**: The Master Sheet becomes the central report. Add the missing operational/payment/workflow fields and the cross-cutting capabilities.

**Acceptance Criteria**:
- Master Sheet adds columns: **Task Creation Date, Current Workflow Step, Pending Reason, Pending From (Client/LT/Department), Priority Level, Assigned Team Member, Approval Pending From (Admin/Manager/Client), Total Fees, Payment Mode, Referral Source, Professional**.
- **.xlsx download** (replaces/augments CSV), plus **search + per-column filter + sort**.
- **Auto-update** so the sheet reflects live changes without a manual reload.

**Backend/Frontend**:
- `GET /api/reports/master-sheet` (+ `format=xlsx`), `MasterSheetReport.tsx`.

---

### E18-S02 — Payment & Revenue Reports [Phase 2]

**Priority**: P2 | **Complexity**: L | **Linked spec story**: US-7 | **Dependencies**: E06-S01, E18-S01

**Acceptance Criteria** — implements #84 reports: **1 Payment Status** (Fully/Partly/Unpaid; client, service, total fees, received, due, status, mode, date), **10 Revenue Analytics** (monthly, service-wise, team-wise revenue; outstanding/collected/pending), **14 Paid Work**, **15 Partly Paid Work**, **16 Unpaid Work**. All with .xlsx/search/filter/sort/auto-update.

---

### E18-S03 — Client & Service Reports [Phase 2]

**Priority**: P2 | **Complexity**: L | **Linked spec story**: US-7 | **Dependencies**: E09-S02, E18-S01

**Acceptance Criteria** — #84 reports: **2 Client-wise Work** (per client: total services, completed/pending/delayed, service-wise status, payment status, assignee), **3 Service-wise Client** (clients per service; current status, payment status, assignee), **7 Referred Client** (referred by, services taken, revenue, status), **8 Inactive Client** (last service date, last login, follow-up, assigned manager).

---

### E18-S04 — Operational Reports (Team, Priority, Pending-Reason, Approval, Storage) [Phase 2]

**Priority**: P2 | **Complexity**: L | **Linked spec story**: US-7 | **Dependencies**: E13-S02, E18-S01

**Acceptance Criteria** — #84 reports: **4 Team Performance** (assigned/completed/pending/delayed, avg completion time, pending-approval), **5 Priority Task** (High/Medium/Normal; pending since, status), **6 Reason-based Pending** (Client/LT/Department/Signature/Approval/Payment/Document; current step, pending since, responsible person), **9 Approval Pending** (Admin/Manager/Client approval type, pending since, assignee), **11 Storage Usage** (total/remaining, per-client document storage, alert level).

---

### E18-S05 — Client-Facing Reports [Phase 2]

**Priority**: P2 | **Complexity**: M | **Linked spec story**: US-7 | **Dependencies**: E12-S01, E18-S01

**Acceptance Criteria** — #84 reports **12/13/14/15/16** scoped to the logged-in client only: **All Work** (service, status, pending action, timeline, assigned team), **Paid Work** (paid amount, payment date, invoice number), **Partly Paid**, **Unpaid**. Client can only ever see their own services/payments; enforced server-side.

---

### E18-S06 — Reporting Infrastructure: .xlsx Export + Table Toolkit [Phase 2]

**Priority**: P1 | **Complexity**: M | **Linked spec story**: US-7 | **Dependencies**: E08-S01

**Rationale**: Shared plumbing so every report gets export/search/filter/sort/auto-update consistently instead of duplicating logic.

**Acceptance Criteria**:
- A reusable **ReportTable** component (search box, column filters, sortable headers, loading/empty states) and an **.xlsx export** helper.
- A shared **auto-update** convention (React Query `refetchInterval`).
- Backend report helpers to centralize pending-reason / pending-from / approval-pending-from derivations reused across E18 reports.

---

### E18-S07 — Multiple-Criteria Report Filtering [Phase 2]

**Priority**: P2 | **Complexity**: S | **Linked spec story**: US-7 | **Dependencies**: E18-S01, E18-S06

**Rationale** (#91): The report search allowed only a single free-text value at a time, so a user couldn't narrow by more than one condition (e.g. "this client AND active only"). Users need to combine criteria — Client + Status, Client + Service, Service + Status — and see results satisfying **all** of them.

**Design**: reuse the existing structured `ReportFilters` (already AND-combined server-side via chained Firestore `.where()`), surfaced through the shared `ReportFiltersBar`. Structured criteria (**Status**, **Service Type**, **Payment**, date range) combine with logical **AND**; the existing free-text **search box** composes on top (client-name / assignee / reason contains-search within the filtered set). No backend change — the query params were already supported.

**Acceptance Criteria**:
- The report filter bar exposes **Status**, **Service Type**, and **Payment** selectors (plus the existing date range), all applied together as **AND**.
- Combining criteria works: e.g. Status=Active + Service=Incorporation returns only active incorporation matters; adding a client name in the search box narrows further.
- **Clear** resets every criterion at once; it is disabled when no filter is set.
- Reports whose status is intrinsic (Completed, Pending) omit the redundant Status selector but keep Service/Payment/date.
- Applied consistently across the reports that use the bar (Master Sheet, All / Pending / Completed Matters). No duplicate per-report filter controls remain.
- Purely a filtering/UX change — report data, columns and export are unchanged.

**e2e**: `reports.spec.ts` — selecting Status + Service together returns only rows matching BOTH; the free-text box further narrows; Clear resets.

**Frontend**:
- `Portal/src/components/reports/ReportFiltersBar.tsx` (built-in Status/Service/Payment criteria + `criteria` prop), `MasterSheetReport.tsx` / `AllTasksReport.tsx` / `PendingTasksReport.tsx` / `CompletedTasksReport.tsx` (drop duplicated inline filters).

> **Extended app-wide (2026-07-11).** The client called this out as valuable enough to apply everywhere, not just the report grids. Rolled the same Status/Service/Payment (AND-combined, composing with search) pattern onto the **Matters / My Services grid** (`TasksPage.tsx`) — previously free-text search only, now the single highest-traffic table in the app has structured filtering too. Implemented client-side (the grid already holds the full role-scoped row set from `getTasks()`, so no new backend endpoint was needed): Service options are derived from the tasks' own `serviceName` values (not the full catalog — `workflowType` is a definition id, not the catalog's `serviceKey`, so filtering against catalog keys wouldn't have matched); Payment is staff-only (not meaningful framed as "My Services" for a client). `Users` (role tabs + search) and `MyTasksPage` (already scoped to "mine") were reviewed and left as-is — they already have adequate multi-criteria filtering for their scope. e2e: `matters.spec.ts` proves Status + Payment combine with AND and Clear resets both.
>
> **Excel-style per-COLUMN filters, all DataGrid tables (2026-07-12).** Client escalated #91 to a grid-level capability: every table should filter like Excel — per column. Built ONCE in the shared `DataGrid`: a funnel button in each column header opens a popover listing that column's **distinct values as checkboxes** (computed from TanStack's faceted row model, i.e. respecting the other columns' active filters — exactly Excel's behaviour), with a type-to-narrow box and Select all / Clear. Ticked sets AND across columns and compose with the global search + the structured toolbar filters. Default ON for every DataGrid table (9 report grids + Matters/My Services + My Tasks); columns opt out via `columnDef.meta.disableColumnFilter` — applied to timestamp/day-count columns (Updated/Created/Due) where every value is unique and a picker is useless; display-only action columns are excluded automatically (no accessor). When a filter excludes every row the grid keeps the header row + a "no rows match / Clear filters" note (never a dead-end that hides the funnels). **Follow-up:** `UsersPage` uses its own bespoke table (not DataGrid) — migrating it to DataGrid to inherit the funnels is deferred (higher-risk refactor; the page already has role tabs + search). e2e: `matters.spec.ts` — tick a non-matching Status value → row hidden; Clear → row returns.
>
> **Numeric columns → RANGE filters (feedback, 2026-07-12).** Checkboxes over amounts (₹0 / ₹5000 / ₹7000…) are useless. A column whose (non-blank) faceted values are ALL numeric now renders **Min–Max inputs** instead of the value picker; the shared filter fn handles both shapes (`string[]` set vs `{min,max}` range; a range excludes blank/non-numeric cells). e2e: `master-sheet.spec.ts` — Min above every fee hides the row; Clear restores.
>
> **#101 edge regression (feedback, 2026-07-12).** After the border-solid fix, the owner edge STILL only painted on the FIRST step row: the list container's `divide-hairline-soft` sets the border-color **shorthand** on every child except the first (`> :not([hidden]) ~ :not([hidden])`, higher specificity), silently overriding `border-left-color` on rows 2+. Replaced the border with an **absolutely-positioned background bar** (`w-1 bg-teal/amber/violet-500`) that no border utility can touch. e2e: `matter-layout.spec.ts` asserts EVERY step row (not just the first) contains a colour bar.

---

### E18-S08 — Trademark Reports on a shared worksheet engine (#210) [Phase 2] ✅ Released in v1.6.0-lt.9

**Priority**: P1 | **Complexity**: L | **Dependencies**: E18-S06

**Rationale**: The firm keeps five trademark registers in Excel (TM Master, Register TM, Opposition Raised, Opposition Received, TM Assignment) and asked for them inside the portal, "like Marketing Reports": one dropdown, the firm's own columns, upload of the existing files, then work continues in the portal.

**Firm decisions (29 Oct 2026, on the issue)**: upsert by **Application No.**; remove Register TM *COLUMN 1, COLUMN 2, %* and TM Assignment *COLUMN 1, COLUMN 2, NETSTAT SEI* and the empty last column; renewal milestones (9, 9.5, 10, 10.5, 11 years) **calculated**; **one record per trademark** — common details entered once and shown in every report the trademark belongs to; each record links to its trademark matter; admin, manager and team member all view and edit.

**Acceptance Criteria**:
- `/reports/trademark` — dropdown of the five reports, each with the issue's columns (minus the removed ones), in the firm's order and under each report's own heading.
- A trademark can be in several reports; editing a common field in one shows in all of them.
- Add / edit (in place, and as a full form) / delete (admin) records; filter on every column, sort ascending/descending, Ctrl+F-style search that highlights and narrows; Download Excel of the rows on screen.
- Upload .xlsx: headings matched case/space/punctuation-insensitively, with the firm's label variants as aliases and a unique-prefix fallback; dry run showing *N new, M updated, unknown columns*; blank cells never clear data; unknown headings reported, not dropped; calculated columns in the file ignored.
- Add column / hide / delete column (admin); a deleted standard column is hidden and its values kept.
- Logo column: per-record image upload (JPEG/PNG/WebP ≤ 2 MB), streamed back through the API. Logos pasted inside an Excel file are not imported (said in the upload screen).
- Matter column: picker limited to the sheet's linked services (default *Trademark Application*); shows a link to the matter.

**e2e**: `Portal/e2e/trademark-reports.spec.ts`. **Unit**: `backend/src/__tests__/worksheetEngine.test.js`.

---

### E18-S09 — Company Worksheets with KYC reminders (#217) [Phase 2] ✅ Released in v1.6.0-lt.9

**Priority**: P1 | **Complexity**: M | **Dependencies**: E18-S08 (same engine)

**Rationale**: Thirteen company registers (Incorporation, Auditor Master, KYC, Annual Filing, ROC Register, Strike Off, Auditor Registration (ADT-3), Startup Odisha, Startup India, GST, Udyam, Professional Tax, FSSAI) in one place, some linked to their matters, with automatic KYC reminders.

**Acceptance Criteria**:
- `/worksheets` (sidebar entry for admin, manager, team member) — dropdown of the thirteen sheets, same engine and features as E18-S08.
- Columns are **proposals** (the firm gave none) — see the 2026-10-29 change-log entry; the firm adjusts them with Add / Hide column.
- Incorporation, Auditor Master, ADT-3, Strike Off, GST, Udyam, Professional Tax and FSSAI link to matters of their services (admin can change the linked services).
- KYC: *Next KYC Due* = filing date + 3 years (calculated). Admins and managers are notified 30 days and 7 days before, and on the day — once per milestone.

**e2e**: `Portal/e2e/worksheets.spec.ts`.

---

### E18-S10 — TDS Sheet in Worksheets, with editable dropdowns (#280) [Phase 2] 🔄 In review

**Priority**: P1 | **Complexity**: S | **Dependencies**: E18-S09 (same engine)

**Rationale**: The firm keeps its TDS register in Excel and asked for it in Worksheets, in its own
layout, with the yellow columns as dropdowns whose choices staff manage.

**Acceptance Criteria**:
- "TDS Sheet" in the Worksheets dropdown, after GST Sheet, with the columns of the firm's file in its
  order and spelling (see the 2026-11-10 change-log entry); "Sl. No." is the row number.
- Add record, Upload Excel (matched by TAN NO), Edit columns (admin), Search, Download Excel — as every sheet.
- **Edit dropdowns** (admin, manager, team member) for every dropdown column of every worksheet and report.
- **Assigned to** and **Checker** list the portal's staff (admin, manager, team member) by name, not a
  typed list (firm, 11 Nov — see the 2026-11-19 change-log entry).

**e2e**: `Portal/e2e/worksheets.spec.ts` (#280 tests).

---

### E18-S11 — GST Return Filing sheet under Reports, fed by the GST matters (#279) [Phase 2] 🔄 In review

**Priority**: P1 | **Complexity**: M | **Dependencies**: E18-S10 (editable dropdowns), #219 (GST return matters)

**Rationale**: The firm tracks every client's monthly and quarterly GST return in one Excel register.
It asked for it under Reports, filled from the GST workflows, with a Monthly / Quarterly dropdown
whose two views never mix.

**Acceptance Criteria**:
- `/reports/gst-returns` (Reports hub tile; dashboard tile for admin, manager, team member) with a
  Monthly / Quarterly dropdown over the firm's columns plus Return Period and Matter.
- Rows of GST return matters are created and kept up to date from the workflow when the sheet is
  opened; staff add rows and edit any cell; last change wins per cell.
- Monthly and Quarterly never share or reach each other's records; columns and dropdowns are shared.

**e2e**: `Portal/e2e/gst-return-filing.spec.ts`.

---

### E18-S12 — Filing Month and filing dates on GST return matters (#292, #294) [Phase 2] 🔄 In review

**Priority**: P1 | **Complexity**: S | **Dependencies**: E18-S11 (#279 sheet rules), #219 (GST return matters)

**Rationale**: GST return matters for the same client look alike month after month; the team
and the client asked to see which month a matter is for, and when GSTR-1 and GSTR-3B were
actually filed, on the matter itself.

**Acceptance Criteria**:
- A GST return matter (sweep-opened, or of a service linked to the GST Return Filing sheet) shows
  its Filing Month ("September 2026" / "Q2 2026-27") as a tag in its header and in the matters
  list, for staff and the client; other matters do not.
- ~~The GSTR-1 and GSTR-3B filing tasks, once completed, show "Filed on: <date>" with their
  completion date~~ — superseded 2026-11-19 (firm, 17 Nov): when the matter reaches the GSTR-1 or
  GSTR-3B filing task, staff (admin, manager, a team member working the matter) press **Add
  Filing Date** beside it, save the actual filing date, then complete the task. Completing never
  sets a date; completing without one is allowed (no date shown, still addable from the header).
  The saved date shows next to the task and in the header, for staff and the client; it can be
  changed or removed — a real date, not in the future, not before the period ended — and every
  save is in the matter's history; clients and professionals cannot.
- Tasks completed before manual dates went live keep the date they showed.
- The period and the tasks are identified by the sheet's rules (no second rule); the sheet's date
  column shows the saved date (one reader, `filedOnDateOf`), matter → sheet only.
- A matter updates only its own row (its client and return period, Monthly or Quarterly); the
  Matter cell cannot tie a matter to another client's or period's row or to a second row, and the
  sync releases such links instead of writing to them (#294 wrong-record fix).

**e2e**: `Portal/e2e/gst-return-filing.spec.ts` (#292 / #294 tests).

---

---

## E-19 — Client 360 (Per-Client Status for Staff) [Phase 2]

**Goal**: Answer "what is going on with this client?" on one screen. The data model is
matter-centric — balances, stuck steps, renewals and activity all live per matter — so a firm that
thinks in client relationships has to reconstruct that picture by opening matters one at a time.
This epic aggregates it per CLIENT.

**Ported from**: the cometflow portal (Epic 30, "Client 360"), adapted to single-tenant. Nothing here
is workspace-shaped: it reads `users where role == 'client'` — the same collection and role
Legal-Terminus already uses — so it is ADDITIVE to the consolidated `/admin/users` page
(see `feedback-users-one-page`), not a replacement for it.

---

### E19-S01 — Per-Client Relationship Rollups (service) [Phase 2]

**Priority**: P2 | **Complexity**: L | **Dependencies**: E09 (users), E13-S02 (step ETAs)

> **✅ BUILT (2026-09-19).** `clientRollup.service.js` + `clientProfile.service.js`, ported with
> ZERO workspace coupling. Verified against live data: 11 clients, correct per-client figures
> (2 active / 2 overdue / ₹1,000 outstanding / ₹1,100 collected for the first row).

**Rationale**: The roster and the Client 360 screen both need per-client aggregates. Computing them
in the Portal would mean fetching every matter for every client on screen; computing them per
request, page-bounded, keeps the cost proportional to what is actually displayed.

**Acceptance Criteria**:
- A service returns, per client: `activeMatters`, `withClient` (awaiting the client), `overdue`,
  `outstanding`, `lifetimeCollected`, `nextRenewalAt`, `lastActivityAt`.
- Aggregation is **page-bounded**: a roster page holds ≤25 clients; their matters are read with
  chunked `where('clientUid','in',chunk)` queries rather than one read per client.
- **No figure is derived from `currentStepNumber` as a position.** Step numbers are identity only
  (see `project-authored-step-order`, #117/#55/#189) — "overdue" comes from step `dueAt`/status and
  progress from `completedStepCount`, never from arithmetic on the step id.
- A client with no matters returns zeroes, not nulls or a missing key.
- The service never throws on a malformed matter: it skips it and still returns the rest.

**Backend**:
- `backend/src/services/clientRollup.service.js` (new)
- `backend/src/services/clientProfile.service.js` (new)

---

### E19-S02 — Clients Roster [Phase 2]

**Priority**: P2 | **Complexity**: M | **Dependencies**: E19-S01

> **✅ BUILT (2026-09-19).** `GET /api/clients` (admin/manager), `/clients` page. `/tags` is
> declared BEFORE `/:uid` so it is not captured as a client id. Client and team-member access
> both refused (tested).

**Rationale**: Staff need to scan the whole client base with the figures that matter, then drill in.

**Acceptance Criteria**:
- `GET /api/clients` returns the paged roster with each client's E19-S01 rollup.
- Staff-only (admin/manager/team_member). A client calling it receives 403 — never another
  client's data.
- The roster page lists clients with their key figures and links each row to the Client 360.
- Sorting/searching by name, and filtering to clients that need attention (overdue or outstanding).

**Backend**: `backend/src/controllers/clients.controller.js` (new), `routes/clients.routes.js`
**Frontend**: `Portal/src/pages/clients/ClientsPage.tsx`, `Portal/src/api/clients.ts`

---

### E19-S03 — Client 360 Detail Screen [Phase 2]

**Priority**: P2 | **Complexity**: L | **Dependencies**: E19-S01, E19-S02

> **✅ BUILT (2026-09-19).** `GET /api/clients/:uid` + `ClientDetailPage` with the KPI strip,
> matters list and money panels. A STAFF uid 404s through this route — that role check is the
> only thing standing between it and a staff record.

**Rationale**: One screen for health, value, commitments and coverage. Composed of small components
deliberately — the matter page had to be broken up at ~2,900 lines; this one starts assembled.

**Acceptance Criteria**:
- `GET /api/clients/:uid` returns the client, their matters, and the rollup; 404 when the uid is not
  a `role === 'client'` user (never leak a staff record through this route).
- The screen renders: a **KPI strip** (active matters, with client, overdue, outstanding, lifetime
  collected, next renewal), the client's **matters list** with live state, and **money** (balances,
  renewals).
- Every figure on the screen is derived from the same data as the rows beneath it, so a count can
  never disagree with the list it counts.
- Pending-document counts come from an aggregation query, not by reading every document.

**Backend**: `clients.controller.js` (`getClient`)
**Frontend**: `ClientDetailPage.tsx` + `components/ClientKpiStrip.tsx`, `ClientMattersList.tsx`, `ClientMoney.tsx`

---

## E-20 — Dashboard Cockpits [Phase 2]

**Goal**: Replace static navigation tiles with dashboards that state the position. A client currently
gets one "My Services" tile and no figures at all; staff get tiles rather than a view of what needs
the firm.

**Ported from**: cometflow Stories 39.1–39.2.

---

### E20-S01 — Client Cockpit [Phase 2]

**Priority**: P2 | **Complexity**: M | **Dependencies**: E04 (client portal), E12 (client/internal split)

> **✅ BUILT (2026-09-19).** `markAwaitingClient` / `annotateAwaitingClient` in
> `tasks.controller.js`, wired into BOTH client list branches (the client's own and the #188
> cc-contact branch). `ClientCockpit` replaces the single static "My Services" tile.

**Rationale**: A client's dashboard answers one question — where has my work got to, and does it need
me? Today the answer is a link.

**Acceptance Criteria**:
- The client dashboard shows **Needs you**, **In progress**, **Amount due**, **Completed**, each
  linking to the filtered list.
- **The figures and the rows come from the SAME query.** This is the point: it makes the
  "0 in progress while she has active matters" class of bug structurally impossible.
- "Waiting on you" lists the matters actually awaiting client action; "Your services" lists the rest.
- The current-step label respects client visibility (#139) — a hidden step is never named to a client.
- Nothing on this screen is computed from `currentStepNumber` as a position.

**Backend**: `markAwaitingClient` + `awaitingClient` annotation in `tasks.controller.js`
**Frontend**: `Portal/src/components/dashboard/ClientCockpit.tsx`, `CockpitStat.tsx`

---

### E20-S02 — Practice Cockpit (staff) [Phase 2]

**Priority**: P2 | **Complexity**: M | **Dependencies**: E20-S01, E13 (SLA), E18 (reports)

> **✅ BUILT (2026-09-19).** `PracticeCockpit` + a new `owner` field on every SLA breach
> (`deriveOwnerType`), so "needs the firm" can be separated from "waiting on others".
> ⚠️ The statutory-deadlines panel is OMITTED — it belongs to the statutory-calendar feature,
> which is not in these epics. It slots into the marked gap when that lands.

**Rationale**: Staff need "what needs the firm" and "what are we waiting on" without opening reports.

**Acceptance Criteria**:
- **Needs the firm**: overdue steps, due-within-N-days, unassigned work, awaiting approval.
- **Waiting on others**: waiting on clients, with the registrar, open matters, fees outstanding.
- **Most overdue** lists the worst offenders, linking to the SLA report (`/reports/sla`, which
  already exists).
- Every tile links to the report or list it is drawn from, so a number is always traceable.

**Frontend**: `PracticeCockpit.tsx`, reusing `getSlaReport`/`getUnassignedReport`/`getRevenueReport`

---

## E-21 — Public API v1 & Webhooks [Phase 2]

> **✅ BUILT (2026-09-19).** All four stories. Mounted at `/api/v1` (keys only) and
> `/api/settings/api-tokens` + `/api/settings/webhooks` (admin session only).
>
> Verified end-to-end in both directions: an admin's Firebase ID token is refused on `/api/v1`
> with 401, and an API key is refused on every session route. That separation is the epic's
> whole point and is structural — separate middleware, not a branch in shared auth.
>
> Webhook headers were rebranded from `x-cometflow-*` to `x-legalterminus-*`; a copied header
> would tell every subscriber which product this really is and collide if a firm used both.

**Goal**: Let other systems read and create Legal-Terminus data without a human in a browser.

**Ported from**: cometflow Stories 33.1/33.3 (API) and its webhooks service. Measured coupling before
porting: `publicApi.controller.js` has **zero** workspace references; `apiTokens` uses `workspaceId`
only as a scoping key on the token record, which collapses to a constant in single-tenant.

---

### E21-S01 — API Keys [Phase 2]

**Priority**: P3 | **Complexity**: M | **Dependencies**: E01 (auth)

> **✅ BUILT.** scrypt-hashed secrets (a key is password-equivalent, so a leaked table is not
> directly usable), constant-time comparison, secret shown ONCE. Revocation takes effect on the
> next request. Every auth failure answers identically so valid ids cannot be enumerated.

**Acceptance Criteria**:
- Admin can mint a named key with explicit **scopes** (`read:matters`, `read:clients`,
  `read:documents_meta`, `write:matters`, `write:clients`), list keys, and revoke one.
- The key is shown **once** at creation and stored only as a hash; a lost key is replaced, not recovered.
- Revocation takes effect immediately on the next request.
- Every key action is audited (who, when, which key — never the secret).

**Backend**: `services/apiTokens.service.js`, `controllers/apiTokens.controller.js`, `middleware/apiToken.middleware.js`
**Frontend**: `Portal/src/pages/settings/ApiKeysPage.tsx`

---

### E21-S02 — Versioned Read API [Phase 2]

**Priority**: P3 | **Complexity**: M | **Dependencies**: E21-S01

> **✅ BUILT.** `GET /api/v1/matters`, `/matters/:id`, `/matters/:id/documents`, `/clients`.
> Scope-gated before any read; rate-limited per KEY (not per IP) so one noisy integration
> cannot throttle another.

**Rationale**: Versioned from day one, and reads before writes — a leaked key cannot change anything.

**Acceptance Criteria**:
- `GET /api/v1/matters`, `/api/v1/matters/:id`, `/api/v1/matters/:id/documents`, `/api/v1/clients`.
- **`/api/v1` accepts ONLY API keys; every other route accepts ONLY Firebase ID tokens.** The
  separation is structural (a separate router + middleware), not a branch inside shared auth, so a
  bug in one cannot let a credential cross into the other.
- A request without the required scope is refused 403 before any data is read.
- Responses are the external projection — internal assignment/urgency never leak (as E12 requires).
- Rate-limited per key.

**Backend**: `routes/publicApi.routes.js`, `controllers/publicApi.controller.js`

---

### E21-S03 — Write API [Phase 2]

**Priority**: P3 | **Complexity**: M | **Dependencies**: E21-S02

> **✅ BUILT.** `POST /api/v1/matters` and `/clients`, each behind its own write scope and
> validated by the SAME schema the UI uses — no second, looser path into the data.

**Acceptance Criteria**:
- `POST /api/v1/matters` and `POST /api/v1/clients`, each behind its own write scope.
- Bodies pass the SAME validation schemas as the portal routes — no second, looser path into the data.
- Every write is audited with the key id that made it.

**Backend**: `controllers/publicApiWrite.controller.js`

---

### E21-S04 — Outbound Webhooks [Phase 2]

**Priority**: P3 | **Complexity**: L | **Dependencies**: E21-S01

> **✅ BUILT.** Seven events wired at their post-commit points in tasks/documents controllers —
> fire-and-forget, so a firm's slow endpoint never delays the person who clicked the button and
> a webhook failure never fails their action.
>
> ⚠️ SSRF is the real risk here: a webhook makes the SERVER fetch a URL an admin names. Targets
> must be https and are refused if they resolve to loopback, private ranges, carrier-grade NAT,
> or link-local — which includes `169.254.169.254`, the cloud metadata endpoint that hands out
> service-account credentials. Unparseable input fails CLOSED. 11 unit tests cover exactly this.

**Acceptance Criteria**:
- Admin registers target URLs for events: `matter.created`, `matter.step_entered`,
  `matter.completed`, `payment.recorded`, `document.approved`, `matter.stuck`, `form.submitted`.
- Deliveries are signed, retried with backoff, and their history is visible per target.
- A failing target is disabled rather than retried forever, and never blocks the action that
  triggered it — emitting is fire-and-forget from the caller's perspective.

**Backend**: `services/webhooks.service.js`, `webhookTargets.service.js`, `webhookEmit.service.js`, `controllers/webhooks.controller.js`
**Frontend**: `Portal/src/pages/settings/WebhooksPage.tsx`

---

## E-22 — Matters Board & Global Search [Phase 2]

**Goal**: Two ways to find and see work that the list view does not give: a pipeline board, and
search across everything.

---

### E22-S01 — Matters Board [Phase 2]

**Priority**: P2 | **Complexity**: M | **Dependencies**: E03 (matters)

> **✅ BUILT (2026-09-19).** `GET /api/matters/board` + `/matters/board`. Required exporting
> `resolveUserNames` from `tasks.controller.js` and adapting its signature (single-tenant takes
> the uid list only). Tested that the board never shows a team member a matter their LIST would
> hide.

**Acceptance Criteria**:
- A board at `/matters/board` groups live matters into columns by their stage.
- Role scoping mirrors the matters list exactly — a team member sees what they would see in the list.
- Columns are derived from the pinned workflow definition, in AUTHORED order (never sorted by step number).
- The board and the list agree: the same matter appears in both, in the same state.

**Backend**: `controllers/mattersBoard.controller.js`
**Frontend**: `Portal/src/pages/matters/MattersBoardPage.tsx`

---

### E22-S02 — Global Search [Phase 2]

**Priority**: P2 | **Complexity**: M | **Dependencies**: E03, E09

> **✅ BUILT (2026-09-19).** `GET /api/search`. Ported with zero real coupling (both
> "workspace" hits in the source were prose). 11/11 tests, weighted to the negative cases.

**Acceptance Criteria**:
- One search box finds matters and clients by name, organisation and service.
- A query below the minimum length is rejected rather than prefix-matching half the database.
- Results are role-scoped: a user only ever sees what they may already see.

**Backend**: `controllers/search.controller.js` (zero workspace coupling — ports as-is)

---

## E-23 — Quality Fixes Ported from cometflow [Phase 2]

**Goal**: Three defects/omissions that cometflow already fixed and Legal-Terminus still carries.

---

### E23-S01 — Honest Step Progress Helper [Phase 2]

**Priority**: P2 | **Complexity**: S | **Dependencies**: #189

> **✅ BUILT (2026-09-19).** `Portal/src/lib/stepProgress.ts`. Unit-verified 6/6 against a
> gapped definition, including the #139 no-leak case.

**Rationale**: `currentStepNumber` is a stable step ID, not a position — ids are `max+1` and never
reused, so a real matter sits at "step 46" in a 21-step workflow. Treating the id as a position
renders 214%; clamping it to the total is just as wrong the other way ("21/21, 95% done" for a
matter actually at position 18).

**Acceptance Criteria**:
- A shared `stepProgress()` helper resolves a true position from the matter's ordered step list, and
  **returns null rather than guessing** when the list is unavailable.
- It prefers the server's `completedStepCount` (#189) where present: position is not progress —
  steps get skipped, and reopening one un-does finished work while the position stays put.
- A client who cannot see the current step (#139) gets no number leaked.
- Unit-tested against a GAPPED definition, not a tidy 1..N one.

**Frontend**: `Portal/src/lib/stepProgress.ts` (new)

---

### E23-S02 — Toolbar Button Remount Fix [Phase 2]

**Priority**: P3 | **Complexity**: S | **Dependencies**: #194

> **✅ BUILT (2026-09-19).** `Btn` hoisted to module scope; `disabled` passed at all 11 call
> sites.

**Rationale**: `Btn` is declared INSIDE `Toolbar`, so it is a brand-new component type on every
render: React unmounts and remounts the subtree instead of updating it, losing focus and DOM state
and defeating memoisation.

**Acceptance Criteria**:
- `Btn` is defined at module scope and takes `disabled` as a prop rather than closing over it.
- Editor behaviour is unchanged; typing no longer loses focus through toolbar re-renders.

**Frontend**: `Portal/src/components/common/RichTextEditor.tsx`

---

### E23-S04 — Backend Unit-Test Runner [Phase 2]

**Priority**: P2 | **Complexity**: S | **Dependencies**: none

> **✅ BUILT (2026-09-19).** `npm test` in `backend/` runs Node's built-in `node --test`. No new
> dependency, no config, no framework.

**Rationale**: this backend had NO automated unit coverage — Playwright e2e was the only thing
checking it, and pure functions ported from the cometflow portal arrived without their tests.
E2e cannot cheaply cover the branches that matter (a corrupt hash, an unparseable date, an
SSRF-shaped URL), because setting those states up through HTTP is slow and sometimes impossible.

**Acceptance Criteria**:
- `npm test` discovers and runs `src/__tests__/**/*.test.js`.
- Coverage targets the rules where a plausible implementation is quietly wrong, not line count.
- Every test states the CONSEQUENCE it guards, so a later reader knows what breaking it costs.

**Built**: 41 tests — clientRollup money/counts/overdue (11), awaitingClient (9), API key
secret handling (11), webhook SSRF + signing (10). Writing them caught a real misconception:
step ownership comes from `deriveOwnerType` (ownerType / payment_gate / CLIENT_APPROVE), NOT
from `assignedRole`, which silently yields "team".

---

### E23-S03 — E2E Helper Parity [Phase 2]

**Priority**: P3 | **Complexity**: S | **Dependencies**: none

> **✅ BUILT (2026-09-19).** `apiAsCredentials`, `mintIdTokenDirect`, `signUpWithPassword`,
> `createGappedDefinition`, `matterTab`. The fixture tests guard the fixtures themselves — a
> throwaway user really signs in, and is a team member NOT an admin, so permission tests built
> on them cannot pass for the wrong reason.

**Rationale**: Tests that need a *second real user* currently cannot be written: LT has no way to act
as anyone but the fixed role accounts, so "can this person actually do X?" gets answered by a shared
account that may hold access for unrelated reasons.

**Acceptance Criteria**:
- `apiAsCredentials(email, password)` — act as an arbitrary user.
- `createGappedDefinition()` — a workflow whose step ids are non-contiguous and run past the count,
  so progress logic is exercised against the shape that actually ships.
- `openMatter(page, taskId, tab)` / `matterTab(page, tab)` — navigate without hand-rolled selectors.

**E2E**: `Portal/e2e/api.ts`, `Portal/e2e/helpers.ts`

---

## E-24 — Online Payments on the Website (#28) [Phase 2]

**Goal**: A visitor pays for a service on the website by UPI, card or net banking, sees a clear
result, and — where that service has a workflow — a matter is opened for them automatically.
Raised as GitHub #28 (2026-05-25). Requirements below logged 2026-10-03; **nothing is built yet**.

**Why this is an epic and not a fix.** A payment flow already exists and cannot be finished as it
stands: the backend is written for PayU, production holds PhonePe keys only, the checkout modal
carries an empty Razorpay stub, and "Buy Now" has been hidden on all 83 pricing components since
#133 ("payment is paused"). Three gateways were started; none is live. The existing code also
charges an amount sent by the browser (one plan is priced ₹1 in the page), learns the outcome only
if the customer's browser returns, and creates nothing in the portal.

**Constraints**
- `main` deploys straight to the live site, and the live site must not be touched while this is
  built. The work is done and tested on a separate QA deployment first (E24-S00).
- Gateway: Razorpay (test mode on QA). PayU and PhonePe are removed once it is live.
- The amount is never taken from the browser (Security Standard §2).

---

### E24-S00 — A parallel QA deployment [Phase 2] ✅ Done — QA runs at https://legal-terminus-qa.web.app (deploy-qa on every merge to `main`)

> **Decided 2026-10-03 (product owner): a TEMPORARY environment in the SAME project**, no
> custom domain, no CI — deployed by hand with `scripts/deploy-qa.sh` from the `qa` branch.
> This supersedes the "separate project" criterion below.
>
> **Built:** Hosting site `legal-terminus-qa` (https://legal-terminus-qa.web.app, `noindex`),
> Cloud Run `legal-terminus-api-qa` and `legal-terminus-portal-qa`, bucket
> `legal-terminus-web-qa`, `firebase.qa.json`, `cloudbuild.qa.yaml`. The API, Portal and
> website select a named Firestore database (`FIRESTORE_DATABASE_ID` /
> `VITE_FIRESTORE_DATABASE_ID`); email is disabled on QA.
>
> **The trade-off of sharing the project:** data is separate, sign-in accounts are NOT. A role
> is a claim on the one shared account, so a real person signing in to QA would have their LIVE
> role overwritten. `TEST_ACCOUNT_EMAIL_DOMAINS=legalterminus.test` makes the QA API refuse
> every other account (`backend/src/config/testEnvironment.js`). Do not unset it.
>
> **Owner steps done 2026-10-03** (as `sales23@legalterminus.com`): the Firestore database
> `qa-data` (a database id needs 4+ characters, so not `qa`), public invoker on both QA
> services, and `legal-terminus-qa.web.app` in the Auth authorised domains.
>
> **Verified:** rules and indexes released to `qa-data` only (the production release is
> untouched); catalog, workflow and the five test users seeded; signing in as the test admin and
> calling the QA API returns QA data (5 users, 0 matters).
>
> **Still to do:** run the e2e suite against QA; sign in through the browser on the QA site.

**Rationale**: The only environment is production. The workflow is called "Deploy to QA" but
targets `legal-terminus-web` (legalterminus.com), and the e2e suite runs against live data. A
payment integration cannot be developed against live customers.

**Acceptance Criteria**:
- A separate Firebase/GCP project hosts the website, the portal and the API. It shares **no**
  Auth users, Firestore data, Storage bucket or secrets with production.
- It is reachable at its own URL, which is not indexed by search engines.
- QA never emails or messages a real client: outbound email is disabled or routed to a test
  mailbox, and only gateway **test** keys are configured there.
- QA is seeded with the service catalog, workflow definitions and the e2e role users.
- A push deploys to QA; a production deploy is a separate, deliberate step. Nothing in this epic
  reaches production until the firm approves it on QA.
- The e2e suite can target QA instead of production.

**Open**: who creates the project and under which billing account; the QA URL; the branch model
(a `qa` branch, or `main` → QA with production promoted by hand).

---

### E24-S01 — Prices come from the server [Phase 2] ✅ Released in v1.6.0-lt.8

> **Built on the `qa` branch (2026-10-03), deployed to QA only.**
> - `shared/pricing/catalog.json` — 61 products, 195 plans — generated from the 62 pricing
>   components that are reachable from the app's routes by `scripts/build-pricing-catalog.py`
>   (21 components are dead code, including the one pricing a plan at ₹1).
> - Firestore `pricingCatalog/{productKey}`, seeded by `npm run db:seed:pricing`; the seed never
>   overwrites a price already stored. `pricing.service.js` holds the rules.
> - `GET /api/public/pricing` (public read), `GET /api/pricing` (admin, manager),
>   `PUT /api/pricing/:productKey` (admin). `resolvePlan()` is what a payment will charge from.
> - The website's 62 live components keep their plans as `DEFAULT_PLANS` (the fallback and the
>   prerendered price) and read live prices through `usePlans()` (`Frontend/src/utils/pricing.js`).
> - 46 of the 61 products are linked to a portal service; 15 have none yet.
>
> **Found while building, for the firm to confirm:** `CompanyRegPlans` and `PRFlandpricing`
> were charging under another product's name (now `company-registration` and
> `partnership-registration`); the two trademark-application pages show different strikethrough
> prices for Supreme (₹15,499 and ₹22,499).
>
> **Portal screen (2026-10-04):** Settings → **Website Prices** (`/settings/pricing`,
> `WebsitePricesPage.tsx`). Admins change a plan's price, crossed-out price and whether it is on
> sale, and link the product to a portal service; managers can look. Each product shows whether a
> paid order would open a matter (its service has a workflow) or not. Plans cannot be added or
> removed there — each is a card on a website page. The API refuses switching off the last plan
> on sale (the website would fall back to its built-in prices) and a crossed-out price that is
> not higher than the price.
>
> **Product codes and page names (2026-10-04, from review on QA):** the screen named services by
> their internal key ("CIO Registration"), which told staff nothing about the page. Each product
> now has a permanent code (`SVC-001` … `SVC-061`, issued by the generator and never reused), is
> named after its website page's title, and lists the page addresses it is sold on, with a link.
> The code is for staff: it appears under Website Prices and Website Orders, and is NOT shown on
> the website, at checkout or on the result page (product owner, 2026-10-04).
>
> **Naming them by page exposed five WRONG service links.** Products had been linked to portal
> services by matching keys, and the same key means different things on each side: e.g. the
> website's `cic-registration` is the "Change of Company Name" page, the portal's is "Community
> Interest Company Registration". A payment for one would have opened a matter for the other.
> Those five (`bc-`, `cic-`, `cio-`, `cir-registration`, `company-to-llp`) are no longer linked
> automatically; 41 of 61 products are linked. **The firm should review every link** under
> Website Prices — in particular "Wholly Owned Subsidiary Registration" → "Company
> Incorporation", the only one that opens a matter today.
>
> **Not built:** the firm's confirmation of every price and every service link.

**Priority**: P1 | **Complexity**: M | **Dependencies**: E24-S00

**Acceptance Criteria**:
- One catalogue of sellable plans: id, name, amount, and — where one exists — the portal service
  (`serviceKey`) it corresponds to.
- The website sends a plan id, never an amount. The server looks the amount up; an unknown or
  inactive plan is refused.
- The pricing components read their displayed price from the same catalogue, so the page and the
  charge cannot disagree.
- The firm confirms every plan's price before launch. The ₹1 trademark plan is corrected or removed.

---

### E24-S02 — Pay with Razorpay [Phase 2] ✅ Released in v1.6.0-lt.13

> **Built 2026-10-04, on QA only.** Razorpay keys are not available, so the gateway is simulated
> (`paymentGateway.service.js`): it signs and verifies as Razorpay does and speaks its webhook
> payload, and it is refused outside a test environment. Orders are `paymentOrders/{orderId}`
> (`orders.service.js`), under `/api/orders`. The website checkout creates the order from a
> product and plan — no amount — and the result page asks the server what happened. "Buy Now" is
> shown only when the build sets `VITE_PAYMENTS_ENABLED=true` (QA).
>
> **Razorpay test keys arrived 2026-10-08.** QA now uses Razorpay in TEST mode (secrets
> `QA_RAZORPAY_KEY_ID`, `QA_RAZORPAY_KEY_SECRET`, `QA_RAZORPAY_WEBHOOK_SECRET`); the simulator
> remains for the automated tests and as the fallback when those are empty. The adapter was
> run against Razorpay's test API: creating and reading an order work. One correction came out
> of it — a payment just completed is `authorized` before it is `captured`, so a return is now
> confirmed by reading THAT payment (`fetchPayment`), not the order's paid flag.
>
> **Verified on QA against Razorpay TEST mode (2026-10-08):** a net-banking payment through
> Razorpay's own checkout — signed return verified, order paid, matter opened fully paid with
> mode "Online (Razorpay)"; a declined payment; and the deployed webhook route with a correctly
> signed message (settles), a wrongly signed one (refused) and a repeat (no change). After a
> decline Razorpay keeps its window open for another attempt, so the checkout now waits for the
> customer to pay or close it instead of showing its own "declined" screen on top.
>
> **Cut prices now reach every card (2026-10-10, from review on QA):** a cut price set in the
> portal for "Add or Remove a Director" never appeared on the website. Two causes: the website
> applied a catalogue cut price only where the card already had one built in, and nine cards had
> no place to show one at all. The cut price now follows the catalogue on every card — shown when
> it is higher than the price, absent when the firm clears it — and the nine cards draw it.
>
> **Order details for staff (2026-10-08, from review on QA):** a card payment was made on QA and
> the Website Orders screen showed only a one-line summary. Each order now opens to its full
> record: the Razorpay payment and order references (what the firm quotes to Razorpay or matches
> against a settlement), how it was paid, when, the customer's phone, how we learned of the
> payment, and a plain statement that the amount received matches the plan's price — or does not.
> The amount was already checked on the server at three points (set from the price catalogue when
> the order is made; compared with Razorpay's own payment record on return; compared again on the
> webhook); this only makes the result visible.
>
> **Still to do:** register the webhook in the Razorpay dashboard (until then a customer who
> closes the window after paying is only found by **Check payment**); try UPI and a card;
> a refund from the dashboard; live keys and the firm's go-ahead for production.

**Priority**: P1 | **Complexity**: L | **Dependencies**: E24-S01

**Acceptance Criteria**:
- UPI, cards and net banking are offered through Razorpay Checkout.
- The server creates the gateway order and stores an order record (`created`) **before** the
  customer is shown the payment screen.
- On return, the server verifies the gateway signature. An unverified return never marks an order
  paid.
- A signed webhook from the gateway confirms the outcome independently of the customer's browser,
  so a customer who closes the tab after paying is still recorded as paid.
- The browser return and the webhook may arrive in either order, or twice. The order is marked
  paid, and its consequences run, **exactly once**.
- The order record keeps: plan, amount, status (`created` / `paid` / `failed` / `refunded`), gateway
  order and payment ids, method, timestamps, and the failure reason when there is one.
- "Buy Now" returns on the pricing pages for the plans in the catalogue.

---

### E24-S03 — A paid order opens a matter [Phase 2] ✅ Built (on QA, simulated gateway)

> A paid order whose product is linked to a portal service WITH a workflow opens a matter
> through the same `createTask` an admin uses: fully paid, live at once (not waiting for
> approval), the payment in its history, assignment by the workflow's own defaults. Opened once
> per order (`websiteOrderId` on the matter). Otherwise nothing is opened and the admins are
> told to open one by hand. Staff screen: **Website Orders** (`/website-orders`).
> **Decided by default, to confirm with the firm:** live at once, and default assignment.
>
> **Changed 2026-10-13 (#212, the firm's answer):** payment alone no longer opens the matter.
> A paid order waits for a member of staff to approve it under Website Orders; the matter opens
> on approval. See the 2026-10-13 change-log entry.

**Priority**: P1 | **Complexity**: L | **Dependencies**: E24-S02

**Rationale**: Decided by the product owner (2026-10-03): for a service whose workflow is
configured, payment creates the matter. Today a website payment creates nothing in the portal, so
staff do not know someone has paid.

**Acceptance Criteria**:
- When an order is paid and its plan maps to a service **with a configured workflow**, a matter is
  created for that client on that service, with the payment recorded in the matter's payment
  history (amount, gateway, payment id).
- The matter is created once per order, however many times the confirmation arrives.
- The paying account becomes a client the firm can see; the matter appears in their portal.
- When the plan has **no** configured workflow, no matter is created. The order is still recorded
  as paid, and staff are told so they can open the matter by hand.
- Staff are notified of every paid order, and can see the order and the matter it produced.

**Open**: whether the new matter goes live immediately or waits for admin approval, as a matter
created by a manager does today; who it is assigned to.

---

### E24-S04 — Failures are handled, not lost [Phase 2] ✅ Built (on QA, simulated gateway)

> Every row below has a test in `orders.spec.ts` except two: "matter could not be created"
> (the order stays paid, is flagged, staff are told and can **Try again** — written, not
> exercised end to end) and "the database write failed" (covered by **Check payment**, which
> asks the gateway; there is no scheduled reconciliation pass yet). Abandoned orders are swept
> when the staff list is opened, after 30 minutes.

**Priority**: P1 | **Complexity**: M | **Dependencies**: E24-S02, E24-S03

Every failure below must leave a record the firm can act on, and a truthful screen for the customer.

| What goes wrong | What must happen |
|---|---|
| Payment declined or cancelled by the customer | Order marked `failed` with the reason; the customer sees why and can try again; nothing is charged or created. |
| Customer closes the tab after paying | The webhook marks the order paid; the matter is created; the customer is emailed the confirmation. |
| The webhook arrives before, or without, the browser return | Same result as above, once. |
| The same confirmation arrives twice | Second arrival changes nothing: one payment, one matter. |
| Signature does not verify | Treated as not paid. Logged as a security event. Never creates a matter. |
| Amount paid differs from the catalogue amount | Order flagged for review; no matter is created automatically; staff are alerted. |
| Payment succeeded but the matter could not be created | The order stays `paid` and is flagged "matter not created"; staff are alerted; it can be retried without charging the customer again. The customer is told the payment was received. |
| Payment succeeded but the database write failed | The gateway is the source of truth: a reconciliation pass finds paid gateway orders with no paid record and repairs them. |
| The gateway is unreachable when the order is created | The customer sees a clear "try again shortly"; no order is left half-made. |
| An order is never completed | It expires after a set time and is marked abandoned; it is not shown as owed. |
| A refund is issued at the gateway | The order is marked `refunded` and staff are told. The matter is **not** deleted automatically. |

**Acceptance Criteria**: each row above has an automated test.

---

### E24-S05 — Confirmation the customer can keep [Phase 2] ✅ Built (on QA)

> The result page takes an order reference and reads its status from the server (it used to
> draw a receipt from whatever its address said). It waits briefly for a payment still being
> confirmed. A confirmation email is sent on payment, and the order appears in **My Orders**.
> GST invoice: still an open question.

**Priority**: P2 | **Complexity**: S | **Dependencies**: E24-S02

**Acceptance Criteria**:
- The result page shows success or failure, the plan, the amount, a reference number, and — on
  success — what happens next and a link to the portal.
- A confirmation email is sent on success.
- The customer's past orders are listed in their profile.

**Open**: whether a GST tax invoice must be generated per payment, or the gateway receipt suffices.

---

### E24-S06 — One gateway, the others removed [Phase 2] ⏳ Not Started

**Priority**: P2 | **Complexity**: S | **Dependencies**: E24-S02 live in production

**Acceptance Criteria**:
- The PayU route and its request/response hashing are deleted; the PhonePe secrets and workflow
  variables are removed; the unused Razorpay stub in the checkout modal is replaced by the real flow.
- The rules file's list of public endpoints names the Razorpay webhook and nothing that no longer
  exists.

---

### E24-S07 — Trademark user type: "Proposed to be Used" or "Prior User" (#221) [Phase 2] 🔄 In Progress — PR open, not yet on QA

> **Built 2026-11-06 on `feat/221-trademark-user-type`.** A product in the price catalogue may
> now ask ONE required question whose answer adds a surcharge to every plan (`choice` on the
> product; design in architecture.md, "Website orders and payments" → "A required question
> that changes the price"). Trademark Registration (`trademark-application`, both pages that
> sell it) is the only product that asks one: **User type — Proposed to be Used (₹0) / Prior
> User (₹2,500 by default)**, on all four plans (Elemental, Enriched, Supreme, Supreme Plus).
> - Website: the question sits above the cards; nothing is chosen at first, Buy Now asks for an
>   answer, and every card's price changes at once ("Includes ₹2,500 for Prior User"). The
>   checkout shows "User type: Prior User" and the final price with GST. The cart keeps the
>   answer, shows it as a dropdown that can be changed, and blocks paying until a line that
>   needs one has one.
> - Server: the page sends `optionId` with the plan (one plan or a cart line), never a price.
>   `findPlan` adds the answer's surcharge before GST and before any coupon; a missing or
>   unknown answer is a 400 in words. The order records `optionId/optionName/optionLabel`,
>   `basePrice`, `surcharge`, and `planName` becomes "Supreme (Prior User)".
> - Portal: Website Prices shows each answer's extra charge, editable by admins and managers.
>   Website Orders shows the user type, the plan price and the extra. The matter opened on
>   approval carries it in its payment note and in `websiteOrderPlanName` / `websiteOrderOption`.
> - Tests: `backend/src/__tests__/productChoice.test.js` (both user types, unknown/missing,
>   cart line, coupon, edit, seed merge); `Portal/e2e/pricing.spec.ts` "#221"; the order and
>   coupon specs skip products that ask a question; `Frontend/tests/e2e/trademark-user-type.spec.js`.
>
> **Open for the firm:** the Elemental card's badge still reads "★ PROPOSED-TO-BE-USED", which
> now reads oddly beside a "Prior User" choice — left unchanged pending the firm's wording.
> The hints under each answer ("You have not started using this trademark yet." / "You are
> already using this trademark for your goods or services.") are ours, for the firm to confirm.

**Priority**: P1 | **Complexity**: M | **Dependencies**: E24-S01, #244 (cart), #256 (coupons)

**Acceptance Criteria**:
- A required choice above the trademark plans; Buy Now / Add to Cart with nothing chosen asks the
  customer to choose (no silent default).
- Prior User adds the firm's surcharge (default ₹2,500, editable under Website Prices) to every
  plan; prices update on change and the final price is shown before paying.
- The amount is computed on the server from the plan id and the answer id, for one plan and for a
  cart line, with coupons and GST on the surcharged amount; an unknown answer is a 400.
- Staff see the user type on the order and on the matter it opens.

---

**Not in this epic**: paying a matter's outstanding balance from inside the portal; refunds issued
from the portal; guest checkout (the customer signs in before paying, as the modal requires today).

**Inputs needed from the firm**: Razorpay key id, key secret and webhook secret (test, then live),
and confirmation that their Razorpay KYC is complete; the price of every plan; the answers to the
items marked **Open** above.

---

## E-25 — Website Redesign in Theme C, on a Shared Stylesheet (#209) [Phase 2]

**Goal**: The website looks like the approved Theme C concept — on every page — without a
single word of content changing. Raised as GitHub #209 (2026-10-09); Theme C chosen by the
firm; the revised concept (all of #209's points applied) is what we build from.

**Why this is an epic and not a restyle of two pages.** The website has 115 pages built from
1,194 components, each with its own CSS file (1,118 of them) and its own class-name prefix, on
53 lines of global CSS. There is no design system: restyling Home changes nothing on any other
page. Measured 2026-10-10: the components are copies of about eight families — 85 pricing cards,
78 FAQs, 68 document sections, 53 process/steps, 82 benefits/types, 131 tab sections — and the
copies are literal (`CIRplans.css` and `CIOplans.css` differ by **zero lines** once the class
prefix is ignored). So the redesign is done once, as a **shared stylesheet**, and the copies are
pointed at it. After that, a change to the shared card or pricing style applies everywhere.

**Decisions (product owner, 2026-10-10)**
- **Content is untouched.** Every heading, paragraph, list item, label, link, image and video
  stays exactly as in the source. Known content faults stay too until the firm answers the three
  questions on #209: the Private Limited FAQ answers describe a *Public* Limited company; the
  footer reads "Registration Srvices"; two price sets exist for the Private Limited plans.
- **Palette stays the site's greens** (`#16a34a` / `#15803d` / `#166534` / `#22c55e`, ink
  `#0f172a`, canvas `#f8f9fa`). Theme C contributes structure, type (Figtree), shapes, spacing
  and hover behaviour — not colour.
- **Behind a build switch.** `VITE_THEME_C=true` is set only in the QA website build
  (`deploy-qa.yml`, beside `VITE_PAYMENTS_ENABLED`). The live build leaves it unset and renders
  exactly as today, so a production release for other work (#207, #208) can go at any time.
  The switch is removed in the last story, when the firm signs off.
- **Styles become shared; components do not merge.** The 85 pricing components stay 85
  components with their own `DEFAULT_PLANS` text — merging them means moving text into data,
  which is the content risk the firm will not take. Only the CSS is shared.
- **Home and Private Limited first**, deployed to QA for the firm to see; then the families.

**Source of truth for the design**: the revised Theme C concept at
https://legal-terminus-redesign.web.app/c/home and `/c/service`, generated into
`../redesign-concepts/c/home.html` and `service.html` (sibling folder of this repo, **not
committed**; the generator `build.py` / `content.py` sits beside it). Its `<style>` block
(~380 lines, tokens at `:root`) is the starting point for `theme.css`. Where the concept and
#209 disagree, #209 and lokesh-infynia's 2026-10-10 reply on it win (two items were changed
deliberately: left-aligned text at ~68 characters instead of justified; the Steps timeline keeps
its exact layout in Theme C colours).

**Constraints every story inherits**
- Pricing cards keep `usePlans()`, `PAYMENTS_ENABLED`, Buy Now and `<CutPrice />` (E24-S01).
  A restyle wraps them; it never copies the concept's static prices in.
- `npm run build` in `Frontend/` must pass, including the prerender (`scripts/prerender.mjs`).
  Fonts: load Figtree from Google Fonts in `index.html` with `preconnect`, or self-host it
  under `public/fonts/` — never block render on it.
- `Frontend/tests/e2e` (`all-pages.spec.js` and the chunks) must stay green; they assert text
  and a visible `nav`, not class names. Do not weaken them.
- Mobile first: no horizontal scroll at 360px; tap targets ≥ 44px; the header collapses to the
  menu button before anything wraps.
- Accessibility: visible focus state on links and buttons (token `--focus`); the FAQ accordion
  and tabs keep keyboard operation; hover effects are decorative only, never the sole cue.
- Commits: `feat(website): …` or `style(website): …` with `(#209)` and the story id in the body.
  One story per agent; a story is done only when its acceptance criteria are met, the QA deploy
  succeeded and the page was looked at (screenshot at 1280 and 390 wide in the commit body or
  the story note).

**How the switch works** (set in E25-S00, used by every story): `Frontend/src/utils/theme.js`
exports `THEME_C = import.meta.env.VITE_THEME_C === "true"`. `App.jsx` adds the class `theme-c`
to the app root when it is on. `theme.css` is imported unconditionally but every rule is scoped
under `.theme-c`, so with the switch off nothing in it applies. A component that needs different
markup for Theme C (rare; most need only classes) branches on `THEME_C` with the same text in
both branches. Shared class names carry the `lt-` prefix (`lt-card`, `lt-plans`, `lt-faq`,
`lt-steps`, `lt-tabs`, `lt-docs`, `lt-btn`, `lt-section`).

---

### E25-S00 — The switch and the shared stylesheet [Phase 2] ✅ Built (2026-10-10)

> Everything else stands on this. It must be small, reviewed, and merged before any page work.
>
> **Built.** `Frontend/src/utils/theme.js` (`THEME_C`, `applyTheme()` — puts `theme-c` on
> `<html>` and loads Figtree, only when the switch is on, so the live `index.html` is untouched);
> `Frontend/src/theme/` — `index.css` imports `theme.css` (tokens + `lt-*` classes), `shell.css`,
> `home.css`, `pvtltd.css`, `families.css`. **Tokens are `--lt-*`**, not the bare names in the
> concept: `Footer.css` and others declare `:root { --accent … --muted … }` and would clobber
> them. One rule moves the site to Figtree (components set Poppins/Inter on ~800 selectors).
> Tools: `Frontend/scripts/theme/shot.mjs` (screenshots) and `content-check.mjs` (compares the
> text nodes, link targets and media sources of two URLs — the content-fidelity test).

**Scope**
- `VITE_THEME_C` in `Frontend/.env.example` (documented, empty), set `'true'` in
  `deploy-qa.yml`'s *Build Frontend* step only. `utils/theme.js`; the `theme-c` root class.
- `Frontend/src/theme.css`: the Theme C tokens from the concept's `:root` (colours already the
  site's greens), typography scale, `.lt-section` spacing, `.lt-container` width, `.lt-btn`
  (primary / secondary / ghost), `.lt-card` with the one shared hover (green hairline border,
  2px lift, soft shadow — used by *every* "add border and hover" item in #209), `.lt-badge`,
  `.lt-grid` helpers, focus ring, reduced-motion rule. All under `.theme-c`.
- Figtree loaded as above; `body` font switches to it only under `.theme-c`.

**Acceptance Criteria**
- With the switch off, the built site is byte-for-byte the same HTML and the same visual as
  before (prerender output diff is empty apart from the stylesheet link).
- With it on, body text is Figtree, the canvas and ink tokens apply, and nothing else changes
  yet.
- `npm run build` and `tests/e2e` pass both ways.

**Priority**: P1 | **Complexity**: S | **Dependencies**: none

---

### E25-S01 — Header and footer [Phase 2] ✅ Built (on QA, 2026-10-10)

> Shared by all 115 pages, so this is the first thing the firm sees everywhere on QA.
>
> **Built** in `theme/shell.css`, CSS only — the Navbar and Footer markup, links, logo images
> and social links are untouched (product owner, 2026-10-10: keep the real logos, social links
> and videos). Menu on one line; below 1120px it gives way to the existing menu button. The
> contact strip is kept (it is content) and made a slim dark bar. Footer is the concept's light
> footer with the brand column first; the white-lettered logo sits on a dark chip.
> **Not done from the story as written:** the concept's "Free Consultation" button in the
> header — the site's header has no such button and adding one is a content change.

**Scope**: `Components/Navbar` (1,209 lines of JSX with mega-menus; keep every item and link)
and `Components/Footer`, restyled to the concept's header and footer under `.theme-c`.

**Acceptance Criteria** (#209 Home 1)
- The menu never wraps to a second line at any width; below the width where it would, it is
  the menu button. Mega-menus open as today with the same entries.
- Sticky, translucent header (`--nav-bg`), brand mark at the left, sign-in and the consultation
  button at the right as in the concept.
- Footer: the concept's column layout; same links, same text (including "Registration
  Srvices"); copyright line unchanged.
- Checked on QA at 1440, 1280, 1024, 768 and 390 wide.

**Priority**: P1 | **Complexity**: M | **Dependencies**: E25-S00

---

### E25-S02 — Home page [Phase 2] ✅ Built (on QA, 2026-10-10) — item 7 open

**Scope**: the 12 components of `Pages/Home/Home.jsx`, mapped to the concept's sections:

| Component | Concept section | #209 item |
|---|---|---|
| `Herosection` | `hero` | 2 (fits one screen), 3 (six tabs link to their service pages) |
| `Premiumbusiness` | `premium` | 4 (card hover) |
| `HomePdfToolsCta` | `pdf` | — |
| `WorkingProcessPro` | `process` | 5 (border + hover) |
| `Legalhelp` | `services` | 6 (alignment; category tabs with a solid-green selected state) |
| `HomeCertisfiedClient` | `band` | 7 (count-up from 0 to the exact figure on scroll-in; pale green background) |
| `HomeAboutExperiance` | `about` | 8 (alignment; hover on the three rings) |
| `Whoweare` | `who` | 9 (existing video with poster + play, steps as a numbered list beside it) |
| `Featureslegalservice` | `features` | 10 (border + hover) |
| `Testimonials` | `testimonials` | 10 (one featured review + small cards; auto-rotate with arrows) |
| `Contactus` | `contact` | — |
| `HomeLatestBlog` | `blog` | — |

**Acceptance Criteria**
- Every #209 Home item (1–10) is visibly met on QA; item 3's six links go to the same routes
  the current site's tabs go to (take them from the existing component; if the current tabs
  have no links, use the matching `App.jsx` routes and list them in the commit body).
- Count-up lands exactly on the source figures ("1K+", "120+"…), runs once, and is skipped
  under `prefers-reduced-motion`.
- Text content of the page (`document.body.innerText` with whitespace collapsed) is identical
  before and after the switch — this is the content check, and the story note records it.
- Hero fits within 800px of viewport height at 1280 wide with the six quick links visible.

**Priority**: P1 | **Complexity**: L | **Dependencies**: E25-S01

---

### E25-S03 — Private Limited page [Phase 2] ✅ Built (on QA, 2026-10-10)

> The route `/setting-up-a-business/profit-making-structures/private-limited-company-registration-in-india`
> renders **`Pages/PrivateLimitedCopy2`** — not `PrivateLimited` or `PrivateLimitedCopy`, which
> are unrouted copies. Restyle the routed one; leave the copies alone.

**Scope**: `Breadcrum` (the hero with the consultation form), `PvtltdPlanandPricing`,
`PvtltdGovtCosts`, `PvtltdTermsCondition`, `PvtltdZolvitPremium`, `PvtltdTabs` (the section
navigation), `PvtltdCompanyTab`, `CopyPvtTypes`, `PvtltdRequirementsTab`, `PvtltdProcess`,
`CopyPvtDocument`, `PvtltdFAQ`.

**Acceptance Criteria** (#209 Private Limited 1–10)
- Hero: smaller headline, balanced two-column layout with the form, the three statistics in
  green, fits the first viewport as far as the form allows.
- Plans: all cards `lt-card` hover; Enriched keeps the green border and "Most Popular";
  Supreme Plus is a white card with a dark navy header strip and "Full-Service". Prices still
  come from `usePlans`; Buy Now still works on QA (place a simulated-gateway or Razorpay test
  order after the restyle and record the order id).
- Order: Plans → Government Costs (full width) → Terms & Conditions, as now.
- Section tabs centred, single row on desktop, hover, smooth scroll to the ids already on the
  page (`#company`, `#types`, `#requirements`, `#process`, `#documents`, `#faq`).
- Paragraphs left-aligned at a comfortable reading width (`max-width: 68ch`), not justified.
- The Pvt Ltd vs LLP vs OPC comparison table (#209 item 5) is the one already in
  `PvtltdCompanyTab`, restyled — if it is not there, stop and ask; do not author a table.
- Types, Benefits, Documents cards: `lt-card` hover, equal heights, green document icons.
- Steps: the existing central timeline with alternating cards, numbered markers, connecting
  lines and day-range badges, in Theme C colour and type only.
- FAQ: the existing accordion, restyled; keyboard operable.
- Same `innerText` check as E25-S02.

**Priority**: P1 | **Complexity**: L | **Dependencies**: E25-S01

---

### E25-S04 … S09 — Service-page families [Phase 2] ✅ Built (on QA, 2026-10-10) — done differently, see note

> First of the family stories, and the template for the rest. Each family story has the same
> shape: (1) write the shared classes while restyling the page instance in S02/S03 — so they
> already exist; (2) a script under `Frontend/scripts/theme/` rewrites each copy's class names
> to the shared ones and deletes the copy's now-unused CSS rules; (3) a screenshot of every
> page the family appears on, before and after, at 1280 and 390; (4) hand-fix the copies that
> were not identical (the script reports any file whose normalised CSS differs from the family
> reference).

**Acceptance Criteria**
- All 62 routed pricing components render through `.lt-plans`; the 21 unrouted copies are
  deleted (they are dead code — see E24-S01 — and would otherwise rot).
- `usePlans`, `PAYMENTS_ENABLED`, `<CutPrice />` intact in every one; the catalogue's
  `components` field in `shared/pricing/catalog.json` still points at existing files
  (`scripts/build-pricing-catalog.py --check`, or a dry run, passes).
- Per-component CSS files shrink to only what is specific to that card (usually nothing).

**Priority**: P2 | **Complexity**: M | **Dependencies**: E25-S03

---


Same shape, acceptance and verification as E25-S04. Each depends on E25-S03 and is
independent of the other family stories, so they can run in parallel — one agent per family,
each on its own branch merged to `main` in turn (a page may contain several families; merge
conflicts are confined to its page file and are expected to be trivial).

**Priority**: P2 | **Complexity**: M each

---

### E25-S10 — Service hero and the remaining one-offs [Phase 2] ✅ Built (on QA, 2026-10-10)

**Scope**: the three hero components (`Breadcrum` is done in S03; `CompanyRegHero`,
`TrademarkHero`), the landing pages (`CompanyRegistrationLanding`, Odisha pages), About,
Contact, Blog list and post, Login / Sign-up / Forgot-password, and any component the family
scripts reported as unmatched.

**Acceptance Criteria**: every route in `tests/e2e/all-pages.spec.js` looks Theme C at 1280
and 390 with no leftover old-style section; a list of routes and screenshots in the story note.

**Priority**: P2 | **Complexity**: L | **Dependencies**: E25-S04 … S09

---

### E-25 — What was actually built (2026-10-10), and how it differs from the plan above

**The families were not what the plan assumed.** Measured with `Frontend/scripts/theme/clusters.py`
(two stylesheets are copies when they are identical after each class name is replaced by its
order of first appearance): 825 component stylesheets, 553 of them in 74 clusters of structural
copies, 272 unique. The Private Limited page turned out to be nearly one of a kind (its components
have 1–6 copies). The routed service pages belong mostly to two other generations: the
"Add or Remove a Director" generation (clusters of 16–34) and the "One Person Company" generation,
whose ~35 pages reuse the OPC class names **literally** (their stylesheets `@import` OPC's).

**So no class was renamed and no component merged.** Instead:
- A restyle is written once against a reference component in `Frontend/src/theme/ref/*.css` under
  a `/* @ref <stylesheet> */` banner. `scripts/theme/fanout.py` rewrites each class into an
  `:is(…)` list of its counterparts in every structural copy and writes the GENERATED
  `src/theme/families.css` (`fanout.py --check` fails when it is stale). 41 references.
- Literal reuse is styled directly: `pvtltd.css` (Private Limited and the pages reusing its class
  names), `opc.css` (the OPC generation, plus hand-kept `:is()` lists for one-off copies — a new
  page copy with a new prefix must be added to those lists by hand).
- `home.css`, `pages.css` (about, contact, media, blog, sign-in pages, policies, PDF tools,
  not-found, the Odisha landing pages), `shell.css`.
- **Zero JSX edits outside five files**, each branching on `THEME_C` with identical text: the
  About rings count-up, Who We Are and Testimonials layouts on Home, header-height tracking for
  the sticky section tabs, and `main.jsx`.
- **The stylesheet is loaded only where the switch is on** (`main.jsx` imports it dynamically
  and waits for it). It is ~510 KB (≈55 KB gzipped) because of the `:is()` lists; the live build
  contains none of it. Shrinking it is part of E25-S11 (shared classes in the markup, once the
  firm has signed off and content risk no longer forbids touching the components).

**Tools** (`Frontend/scripts/theme/`): `coverage.mjs` — per route, the full-width bands no
Theme C rule touches (the work list; 82 routes, all reached); `content-check.mjs` /
`content-check-all.mjs` — text, link targets and media sources of two URLs must match (rotating
carousels are left out: they differ between two loads of the same page); `shot.mjs`,
`slices.mjs` — screenshots. `tests/e2e/all-routes.spec.js` reads the routes from `App.jsx`:
the older `all-pages`/`chunk-NN` specs list 73 short paths, most of which now render the
not-found page and pass anyway.

**Review round 1 (product owner, 2026-10-11)**
- **Buy Now popup** was not styled (the agents could not open it locally with payments off).
  Now `theme/checkout.css`: the site's pill buttons, fields, thin headings and green; the
  floating call/chat buttons step aside while it is open (they covered its buttons on a phone).
- **Home testimonials are the same as on every other page**: under Theme C, `Home.jsx` renders
  the shared Google-reviews slider (`PvtltdTestimonial`) instead of Home's own block of five.
  This DOES change which reviews Home shows (15 Google reviews, heading "Testimonials", a
  "Write a Review on Google" link; four of Home's five reviewers are among them) — decided by
  the product owner. With the switch off Home is unchanged.
- **Public Limited popular plan** is marked on the card itself under Theme C
  (`PublicltdRightPlan.jsx`), so the highlight no longer needs the Buy Now button.

**Review round 2 (product owner, 2026-10-11)**
- **Home testimonials are Home's own five again.** Round 1 swapped them for the shared
  Google-reviews slider, which changed which reviews Home shows — a divergence from the live
  site, and the opposite of what the content check exists to guarantee. `Home.jsx`,
  `Testimonials.jsx` and the `tst-c` rules in `theme/home.css` are back to their state before
  round 1: the same five reviews and words as the live Home, in the Theme C layout.
- **The Buy Now popup no longer scrolls inside itself on a laptop.** On a 768px-high window the
  order summary was about 30px taller than the popup may be: a scrollbar down the rounded edge
  and "Proceed to Checkout" cut in half. `theme/checkout.css` tightens the vertical spacing
  (about 80px), removes the scrollbar strip (a longer plan still scrolls), and keeps the main
  button in view at the bottom.
- **Video testimonials are hidden until the firm supplies real videos** (product owner,
  2026-10-11). 43 components embedded the same four placeholder YouTube videos under clients'
  names — two are a well-known joke video, one is YouTube's first upload, one a stock sample.
  They date from the original build (January 2026), not from Theme C, and showed on 62 of the
  78 prerendered pages. Each of those components now renders nothing while
  `REAL_VIDEOS_READY` (`Frontend/src/utils/videoTestimonials.js`) is false. This applies with
  Theme C on or off, so it reaches the live site at the next release. To restore one section:
  put the real links in its list and delete its guard line.
- **Media Coverage and the process video are hidden too** (product owner, 2026-10-11): the
  Media page's six videos under TV channel names, and the "Watch Video" buttons in
  `ProcessSection` (which is not on any live page). Print Media stays. Each has its own switch
  beside `REAL_VIDEOS_READY`.
- **`docs/website-hidden-content.md`** lists everything hidden, why, what the firm must send
  to bring each back, and what else was found. Measured by opening all 79 pages in a browser
  and scrolling: the video section was on 63 pages before and is on none now. (The "62 of 78"
  in the line above came from the prerendered snapshots, which miss lower sections.)

**Open — needs the firm or the product owner**
- **#209 Home 7 (count-up on 1K+ / 120+):** `HomeCertisfiedClient` has its figures commented out
  (`f0633e5d`), so the band is empty on the live site too. `theme/CountUp.jsx` and the band's CSS
  are ready; switching the figures back on is a content decision.
- **Private Limited section tabs:** the slide-in sidebar that opened on a tab click is hidden
  under Theme C (the sticky tab strip replaces it) — a removed behaviour.
- **Private Limited hero** does not fit one screen at 1280×800: the description is long and the
  form has five fields; shortening either is a content change.
- **Contact banner:** the decorative stock photo behind the banner is replaced by the gradient.
- **Contact form:** placeholders only, as today; visible labels need markup.
- **`/tools/*` PDF tool pages** are static HTML outside the app; not restyled.
- The three content questions on #209 (FAQ answers, footer typo, price sets) are unchanged.
  *Answered 22 Oct:* prices ₹5,999 / ₹8,999 / ₹13,999 / ₹24,999; footer typo fixed
  (round 3, 2026-10-29); new FAQ content to follow from the firm.

---

### E25-S11 — Sign-off, switch removal, release [Phase 2] ⏳ Not Started

**Scope**: the firm approves QA on #209; then remove `VITE_THEME_C`, the `.theme-c` scope
and the old CSS the switch was protecting; close #209; release by tag per `docs/delivery.md`.

**Acceptance Criteria**
- No `THEME_C` reference remains; `theme.css` rules are unscoped; `npm run build` passes;
  prerendered HTML of every route contains the same text as before the epic.
- The three content questions on #209 are either answered and applied (as separate
  `content(website):` commits) or explicitly carried to a new issue.

**Priority**: P2 | **Complexity**: S | **Dependencies**: E25-S10, firm sign-off

---

## E-26 — Android App (Capacitor wrapper of the Portal) (#267) [Phase 2]

**Goal**: The Portal runs as an Android app from the same code as the website, for the same
four roles, installable from Google Play. The website must not change in any way.

**Status (2026-11-02)**: built and tested on emulators against **QA only**. **Not released.**
Nothing has been uploaded to Google Play and production is untouched.

**Decisions**
- App id `com.legalterminus.app` (registered in Play Console; cannot change after first upload).
- The app is a thin native shell in `MobileApp/` around `Portal/` built with `--mode mobile`
  (served from `/` instead of `/portal/`). Native behaviour lives in `Portal/src/lib/native.ts`
  and is guarded by `Capacitor.isNativePlatform()`, so a browser never runs it.
- Capacitor 8 (Firebase 12 only works with the 8.x sign-in plugin).

| Story | What | Status |
|---|---|---|
| E26-S01 | Native shell, `build:mobile`, QA env, emulator tooling | ✅ Completed |
| E26-S02 | Sign-in: native Google sign-in, IndexedDB session, role read after token (a restart demoted every role to Client); an unreadable role (offline) shows "try again" instead of the Client screens | ✅ Completed. Google: the account flow opens, a full sign-in is untested (no Google account on the emulator) |
| E26-S03 | Files: View, zip, Excel/CSV export and image zoom hand the file to the phone (blob links do not open in a WebView); Master Sheet CSV sends the sign-in token | ✅ Completed |
| E26-S04 | Emailed sign-in / password links open the app (QA host only) | ✅ Completed on emulator; real phones need `assetlinks.json` on the host |
| E26-S05 | Icon and splash from the official mark; minimum WebView 111 with an "update WebView" page | ✅ Completed |
| E26-S08 | A refused account says why: the API's `{ error, code }` answer (QA accepts only test accounts, production refuses test accounts) shows its text, not "API error", and the app signs the person out instead of leaving them half signed in. `Portal/src/api/client.ts`, `LoginPage.tsx`; Playwright `google-sign-in.spec.ts` (mocked 403). | ✅ Completed. Message logic covered by Playwright; the sign-out after a refused Google account is checked on a device only |
| E26-S06 | Push notifications (FCM) | ⏳ Not started (needs `google-services.json`) |
| E26-S07 | Release: production key, production origin on the API and bucket, `assetlinks.json`, store listing, internal test track | ⏳ Not started |

**Tested** (emulator, Android 16; Admin / Manager / Team Member / Client / Professional):
sign-in, restart, back button, rotation, small screen (720x1280), uploads and multi-file,
size limit, submit / approve / reject-with-remark / re-upload, create matter and steps,
exports, Worksheets upload and download, account links, release build. **Not tested**: native
Google sign-in, push, a real device, Android 7 on a real WebView, signed production build.

**Known open points**: minimum Android version (24) vs WebView 111 is undecided until Play
shows which devices are excluded; the Master Sheet step number differs from the matter page
(website too); "created by a manager" wording on an Admin-created matter.

---

## E-27 — Coupon Codes at the Website Checkout (#256, #257, #260) [Phase 2]

**Goal**: A client can lower what they pay on the website only by typing a valid coupon code at
checkout. Admins and managers create and control the codes, and a report shows every use.

**Why this is an epic.** Raised by the firm on 2026-11-06 as three issues that only make sense
together: #256 (discounts by code, management, the report), #257 (one-time or time-based
validity) and #260 (general, specific-service or minimum-amount codes). A discount changes the
amount charged, which E-24 deliberately keeps on the server; it therefore touches the price
rule, the order lifecycle, the payment transaction, both apps and a new report. Design in
architecture.md, "Website orders and payments" → "Coupon codes".

**Constraints**: the amount is still the server's — the page sends a code, never a price or a
discount (Security Standard §2); a payment settles once, so a code is counted once; a bad code
never stops a client paying without it.

| Story | What | Status |
|---|---|---|
| E27-S01 | Coupons and their rules: `coupons/{CODE}` (unique by construction), percent or fixed, general / services / minimum amount, one-time or a period of IST days; admin and manager create, edit, switch on/off, delete an unused one (`/api/coupons`, `COUPON_MANAGER_ROLES`) | ✅ Released in v1.6.0-lt.19 |
| E27-S02 | Pricing with a code: the discount comes off before GST, GST re-worked per line; fixed amounts capped and split by price; under ₹1 refused; `POST /api/orders/quote`; `POST /api/orders` takes `couponCode` | ✅ Released in v1.6.0-lt.19 |
| E27-S03 | One-time codes: held 30 minutes by the checkout that took them, used up by its payment inside `settlePaid`, then refused to everyone; a late payment is honoured and noted | ✅ Released in v1.6.0-lt.19 |
| E27-S04 | Coupon & Discount report: each use (`couponRedemptions/{orderId}`) with its own figures, uses per coupon, IST date filter, CSV | ✅ Released in v1.6.0-lt.19 |
| E27-S05 | Screens: Portal Settings → Coupons (list + full-page forms), Reports → Coupon & Discount, discount on Website Orders; website checkout "Have a coupon code?", the cart's note, the result page and the email | ✅ Released in v1.6.0-lt.19 |

**Acceptance Criteria**
- Only admin and manager can create, edit, switch on or off and delete coupons, and read the
  report — on the screen and on the API (team member, client, professional: refused).
- Each code is unique; creating a second with the same code is refused in words.
- Discount types: a percentage (1–100) or a fixed amount in rupees.
- Coupon types: **General** (every service, the whole cart); **Specific services** (only the
  services chosen; the others in the cart pay full price); **Minimum order amount** (the whole
  cart, once its price before GST reaches the amount).
- Validity: **One-time use** — one successful payment, then inactive for everyone; **Time period**
  — 7 days, 30 days or chosen dates (India time, first to last day inclusive), any number of
  clients, inactive after.
- At checkout the client sees the original price, the discount with the code, the GST and the
  final payable amount, and pays exactly that; the server prices the order again from the code.
- Clear messages: not valid; not started yet ("can be used from …"); expired ("expired on …");
  already used; in another checkout ("Try again in a few minutes"); "This code applies only to:
  …"; "This code needs an order of at least ₹X before GST — add ₹Y more."; below ₹1 refused.
- The report shows, per use: code, discount type and value, created by, coupon creation date,
  client name and email, services, original amount, discount, final paid amount, date used;
  and the number of uses per coupon. CSV export. Editing a coupon later does not change it.

**Tests**: `backend/src/__tests__/coupons.test.js` (22: pricing, every validity case, hold and
consume, redemption figures, schemas); `Portal/e2e/coupons.spec.ts` (6: each type created on the
screen, manager allowed and team/client refused, server pricing and every refusal message, a
tampered amount refused, one-time hold → payment → used, the report and CSV, switching off);
`auth-rbac.spec.ts` (coupons refused to team and client); `Frontend/tests/e2e/cart.spec.js`
(the cart's note).

**Open / not done**
- The website checkout's coupon field has no automated browser test: it needs a signed-in
  website session, which the website suite cannot stub. Its server side is covered above.
- A payment held for **review** (wrong amount received) does not use up its code; staff settle
  such an order by hand.
- One code per order; codes do not stack. No per-client limit on a period code.

---

## E-28 — Sign-up: Password Rules and Terms Agreement (#35) [Phase 2]

**Goal**: Everyone who makes an account chooses a strong password, sees the rules while typing it,
and agrees to the Terms & Conditions and Privacy Policy before the account exists, with the date
they agreed recorded.

**Why this is an epic.** #35 (raised 2026-06-01) touches every place a person chooses their own
password: three sign-up forms (the website's Sign Up page, the website checkout's "Create your
account", the Portal's sign-up, which the Android app also shows) and the Portal's
create/reset-password page from an emailed link. It also adds a recorded agreement to the
account. It fits no existing epic. Design in architecture.md, "Sign-up: password rules and terms
(#35)".

**Constraints**: the rules hold with no Firebase password policy configured (that is a console
setting on the shared sign-in project, the owner's decision); the website keeps its own copy of
the rules because it is built and deployed from `Frontend/` alone; `POST /api/auth/register`
runs on every sign-in and the Android build in review sends the old body, so a missing agreement
is never refused there.

| Story | What | Status |
|---|---|---|
| E28-S01 | One rule set (`shared/auth/passwordRules.js`, twin `Frontend/src/utils/passwordRules.js`, a unit test keeps them equal): 8+ characters, upper, lower, number, special character | 🔄 In review |
| E28-S02 | A live checklist under the password field on every form above; a weak password is refused in words before Firebase is called; Firebase's `auth/weak-password` and `auth/password-does-not-meet-requirements` become the same sentence | 🔄 In review |
| E28-S03 | A required "I agree to the Terms & Conditions and Privacy Policy" box on the email sign-up forms; "By continuing with Google you agree…" beside every Google button | 🔄 In review |
| E28-S04 | `termsAccepted: true` on `POST /api/auth/register` records `users.termsAcceptedAt` (ISO time) the first time; later sign-ins do not move it | 🔄 In review |

**Acceptance Criteria**
- The rules show under the password field and tick one by one as they are met; the state is told
  by a tick and words, not colour alone.
- Sign-up with a password missing any rule, or with the Terms box unticked, does not create an
  account and says why.
- The Terms and Privacy links open the website's policy pages in a new tab (in the app, on the
  website's address).
- A new account's profile carries the time its owner agreed.

**Tests**: `backend/src/__tests__/passwordRules.test.js` (the rules, the website copy equal to the
shared one, the agreement record); `Frontend/tests/e2e/signup.spec.js` (checklist, weak password
and unticked box stop the form, links, the Google line on sign-up and sign-in, a 360px phone);
`Portal/e2e/signup-rules.spec.ts` (the same on the Portal sign-up, the Google line on sign-in).
Firebase's sign-up call is answered by the specs, so no account is created.

**Open / not done**
- Firebase still accepts a 6-character password from any client that skips these forms (an old
  app build, a script). Switching on the project's password policy with the same rules (Firebase
  console → Authentication → Settings → Password policy, "Notify" mode first so existing users
  can still sign in) closes that; it is the owner's decision on the shared sign-in project.
- Staff-created employee passwords (`employeeCreateSchema`, minimum 6) are set by staff, not by
  the person, and were left as they are.
- Accounts made before this change have no `termsAcceptedAt`.

---

## E-29 — iOS App (Capacitor wrapper of the Portal, App Store) (#268) [Phase 2]

**Goal**: The Portal runs as an iPhone app from the same `MobileApp/` shell as the Android app
(E-26), for the same roles, installable from the App Store in India. The website must not change
in any way, and nothing on the live site may point at the app until its launch is approved.

**Status (2026-11-19)**: 🔄 In progress. **Redesigned to one app on the hosted Portal (D7, owner
2026-11-19, story E29-S13).** Both apps are `com.legalterminus.app`, "Legal Terminus", and open
`https://legal-terminus-qa.web.app/portal/` until they are switched to
`https://legalterminus.com/portal/`. Nothing of the Portal is bundled; no localhost or
`capacitor://` origin is allowed anywhere. The QA app `com.legalterminus.app.qa` (TestFlight builds
5–7) and the split into `iOSApp/` / `iOSAppProd/` (branch `feat/ios-android-app-split`, not merged)
are retired. Everything that needs the firm's Apple Developer account, Firebase registrations or a
real iPhone is open — the owner checklist is in `docs/mobile-release.md`. **Next steps for Akash:
E29-S13 below.**

**Why this is an epic.** It is the Android epic again on a second platform, but four things are
different enough to be their own stories: the iOS WebView served a bundled app from
`capacitor://localhost`, which the API's allowlist refused by name (resolved 2026-11-19 by not
bundling at all: the app opens the hosted Portal, D7); App Store rules force a
decision on sign-in (guideline 4.8) and require that account deletion can be *started inside the
app* (5.1.1(v)) — which Android's open point D2 also needs, so it is built once here; emailed links
need Apple's Universal Links instead of Android's App Links; and the build is made on a Mac in
Xcode, so the release process has to be written down rather than automated.

**How the two apps are built and released** — `docs/mobile-release.md` (new in this epic, story
E29-S09). The rule, taken from the BeatMyEMI apps: **Android is built and signed by the GitHub
pipeline on a release and attached to a GitHub Release "vX.Y.Z (Build N)"; iOS is archived and
uploaded to App Store Connect from Xcode on the Mac.** One version name and one build number for
both platforms per release; the build number only ever goes up; secrets never in the repo.

**Code guidance per story** — `docs/ios-app-implementation-guide.md`: the config blocks, the
`corsOrigins.js` change and its tests, the CSS hooks, the entitlements and AASA, the deletion
endpoint's shape, the guard script and the Android job. Read it with the story.

**Prerequisites that are a person's, not code** (E29-S01): an Apple Developer **organisation** (the firm is getting it, 2026-11-10)
account for LEGAL TERMINUS PRIVATE LIMITED (needs a D-U-N-S number; US$99 a year), a Mac with
Xcode 16, a real iPhone, and the decisions below.

**Decisions (all recorded 2026-11-10)**

| # | Decision | Recommendation |
|---|---|---|
| D1 | **Sign-in on iOS.** Google is the primary sign-in method and must work in the iOS app. Guideline 4.8: an app that offers Google sign-in must also offer Sign in with Apple. | **Decided 2026-11-10: native Google sign-in on iOS, same as Android, plus Sign in with Apple in the same build** (E29-S04 and E29-S11 ship together). BeatMyEMI shipped exactly this pair. Email + password and the sign-in link stay. |
| D2 | **Account deletion.** 5.1.1(v): deletion must be startable in the app; a web link alone is refused. Play's Data safety form already says users can request deletion. | A **deletion request** from the app (E29-S08): the person confirms, the account is signed out and disabled, the firm is told, an Admin completes it with the existing delete. Matter records the firm must keep by law are kept and the privacy policy says so (PR #223). |
| D3 | **Minimum iOS version.** | **Decided 2026-11-10: Capacitor 8's own minimum** (check the generated `ios/App/Podfile` when `cap add ios` runs; expected iOS 15). The Portal's Safari target is the same as the web build's. |
| D4 | **First release scope.** | **Decided 2026-11-10:** same as Android: no push notifications (E29-S12 = E26-S06), iPhone only (no iPad layout work; `preferredContentMode: 'mobile'`). |
| D5 | **Bundle id.** | **Decided 2026-11-10: `com.legalterminus.app`**, the same as Android, if it is free in the Apple portal. If not, `com.legalterminus.ios` — record it here; it cannot change after the first upload. |
| D6 | **Apple sign-in on the website and Android.** Only the iOS app is required to offer it. | **Decided 2026-11-10: on the website, yes** — someone who signed up with Apple on an iPhone (possibly with "Hide my email", so no password and an address they never see) must be able to sign in on legalterminus.com too. **On Android, hidden** for the first release. |
| D7 | **Which environment the apps talk to, and how.** | **Owner, 2026-11-11 and 2026-11-19: ONE app, pointed at QA first, then switched to production; it opens the hosted Portal.** The app (`com.legalterminus.app`, "Legal Terminus", D5) loads `https://legal-terminus-qa.web.app/portal/` or `https://legalterminus.com/portal/` (`server.url`); one build-time switch, `LT_APP_ENV`, picks which, from `MobileApp/environments.json`. No Portal bundle, no bundle guard, no app origin: the page is the site, so CORS is not involved, and `localhost` is removed from every allowlist (API and both buckets). **Reverted 2026-11-19:** the separate QA app `com.legalterminus.app.qa` "Legal Terminus QA" (built 2026-11-11), the bundled Portal (`vite build --mode mobile`, `check-bundle.mjs`), the `capacitor://localhost` / `https://localhost` origins, and the `iOSApp/` + `iOSAppProd/` + iPad work on `feat/ios-android-app-split` — each went against the instruction of one app that is switched. BeatMyEMI's app (`server.url = https://app.beatmyemi.com`) passed App Store review with this design. |

| Story | What | Status |
|---|---|---|
| E29-S01 | Accounts and decisions: Apple Developer org account, App Store Connect access, D1–D5 recorded, GitHub issue numbers | ⏳ Not started (👤) — D7 recorded 2026-11-11 |
| E29-S02 | iOS platform in `MobileApp/`: `cap add ios`, bundle id, signing, `GoogleService-Info.plist` ignored, usage strings, scripts, QA build runs on the simulator | 🔄 Code done (simulator build); signing waits on S01 |
| E29-S03 | ~~The app's origin on the API and the buckets~~ — **superseded by D7 (2026-11-19)**: the app opens the hosted Portal, so it has no origin of its own. Replaced by "no localhost anywhere" in E29-S13 | ✅ Superseded |
| E29-S04 | Sign-in on iOS: native Google (same flow as Android, iOS plugin set-up), email, sign-in link; session survives restart; offline "try again"; refused-account message | 🔄 Project set-up done; needs the plist (S01) and the device checklist |
| E29-S05 | Files on iOS: View and share, uploads from Files / Photos / Camera, exports, image zoom | 🔄 Audit done, no code needed; device checklist open |
| E29-S06 | Shell behaviour: safe areas, keyboard, status bar, overscroll, swipe back, external links in Safari, Razorpay inside WKWebView, icon and splash | 🔄 Code done; device checklist open |
| E29-S07 | Emailed links open the app: `apple-app-site-association`, Associated Domains; QA host only until launch | 🔄 Code done (per-environment host); needs Team ID + fingerprints |
| E29-S08 | Account deletion started in the app (closes Android D2 too) | 🔄 Code + tests done; Playwright spec written, not yet run |
| E29-S09 | `docs/mobile-release.md` + the Android build job in GitHub Actions (the bundle guard is gone with the bundle, D7; the job now checks the synced app opens the production Portal) | 🔄 Switch and job done; secrets and the dry run are the owner's |
| E29-S10 | App Store Connect: listing, privacy labels, age rating, reviewer account, screenshots, review notes; TestFlight on QA values; submission; phased release | ⏳ Not started (👤 for the console) |
| E29-S11 | Sign in with Apple: required by guideline 4.8 because Google is offered; Firebase provider, Apple key, name-on-first-sign-in and "Hide my email" handling; the website offers it too (parity) | 🔄 Code done (web switched off until the provider exists); Apple portal + Firebase are the owner's |
| E29-S12 | Push notifications (= E26-S06, both platforms) | ⏸ Deferred |
| E29-S13 | **One app on the hosted Portal** (D7, 2026-11-19): `server.url`, one id, no bundle, no localhost in any allowlist; Akash's Portal fixes kept; QA-pointed build 8 on TestFlight and Internal testing | 🔄 Code done on `fix/mobile-hosted-portal`; Akash's steps below |

**Order.** S13 first (it changes what every other story runs on). Then S01 → S04 + S11 together, S05, S06 in any order → S07 → S08 → S09 → S10.
S08 and S09 touch Android too and can be done by someone else in parallel from S03 on.

### E29-S13 — One app on the hosted Portal (owner decision 2026-11-19)

**Why.** The owner asked for one app that is pointed at QA first and then switched to production.
What was built instead was a separate QA app (`com.legalterminus.app.qa`), a Portal bundled into the
app (which needed `capacitor://localhost` and `https://localhost` on the API and the buckets, and a
bundle guard), and — on Akash's branch — two app folders (`iOSApp/` QA, `iOSAppProd/` production)
plus an iPad layout (against D4). Uploads in the iPhone app failed (Akash's D-5) because the QA
bucket had no `capacitor://localhost` entry: a symptom of the bundled design, not of the bucket.

**What changed (branch `fix/mobile-hosted-portal`)**
- `MobileApp/capacitor.config.ts`: `server.url` = the environment's Portal, `allowNavigation` = its
  host only, `webDir: 'web'` (just `error.html` and a placeholder `index.html`), `errorPath:
  'error.html'` (no connection; Android WebView < 111). One `appId` / `appName` for both environments.
- `MobileApp/environments.json`: `appId`, `appName`, and per environment only `host` + `portalUrl`.
- `scripts/app-env.mjs`: no Portal values any more; writes `web/app-env.js` for "Try again".
  `scripts/check-bundle.mjs` and its fixtures deleted. Gradle: no `applicationIdSuffix`.
- Portal: `vite build --mode mobile` and `build:mobile` removed (the app opens the normal build);
  `viewport-fit=cover` is set at runtime inside the app only (`initNative`); policy links are plain
  relative links. Kept from Akash's branch: 16px fields on iOS (no focus-zoom), the account
  button's accessible name, Chat Send above the keyboard, the friendly upload error, the phone-width
  Playwright adjustments, `contentInset: 'never'` and `Keyboard.resize: 'native'`.
- **No localhost in any allowlist.** `corsOrigins.js` allows no `localhost` / loopback origin in
  any environment and refuses one in `CORS_ORIGINS`; the `capacitor://` exception is gone; both
  deploy workflows stop setting `CORS_ORIGINS`. Local development calls the API same-origin through
  the Vite `/api` proxy (`VITE_API_BASE_URL` empty). `storage-cors.json` (production bucket) and
  the new `storage-cors.qa.json` (QA bucket) list only the sites' own origins.

**Akash — what to do next, in order**
1. **Stop using `feat/ios-android-app-split` and the "Legal Terminus QA" app.** Do not merge the
   branch; its Portal fixes are already on `main` with this story. Keep your QA reports there for
   reference; the defects they list (D-1 to D-6) are re-checked under the new design in step 5.
2. Pull `main`, then `cd MobileApp && npm ci && npm run sync` (QA is the default). Open the iOS
   project (`npm run open:ios`); Bundle Identifier must read `com.legalterminus.app`, Display Name
   "Legal Terminus". The app must open `https://legal-terminus-qa.web.app/portal/login`.
3. **Port your XCUITests** (`iOSApp/ios/App/AppUITests/LaunchAndSignInUITests.swift`) into
   `MobileApp/ios/App` as a UI-test target, without the iPad window code. They now drive the hosted
   QA Portal; the QA accounts (`qa-*@legalterminus.test`) are unchanged.
4. **Firebase:** the iOS app is `com.legalterminus.app` only. Put its `GoogleService-Info.plist` in
   `~/lt-android-release/keys/qa/` (and `production/`, the same file). `app-env.mjs` refuses a
   plist for any other bundle id, including the old `.qa` one.
5. **Re-run your QA rounds on the simulator and a real iPhone, QA-pointed build:** sign-in for all
   five roles, Google prompt, session after restart, offline start (the app must show
   `error.html`, and "Try again" must reopen the Portal), Chat Send with the keyboard open, form
   fields not zooming, header spacing (no doubled safe area), **upload from Photos and Files — D-5
   must now pass with no bucket change**, View and share a document, the Razorpay checkout and a
   UPI hand-off (they must open outside the app). Record results in this story.
6. **Build 8** (the next number for both platforms): iOS → TestFlight of the app "Legal Terminus"
   (`com.legalterminus.app`) once its App Store Connect record exists (owner checklist 4);
   Android → `npm run sync:android`, `./gradlew bundleRelease`, upload to the **Internal testing**
   track of the existing Play app. Neither is sent for review.
7. **Never publish Android version code 3** (bundled, runs at `https://localhost`, now refused by
   production). When the owner says to switch to production: `LT_APP_ENV=production npm run sync`,
   the next build number, and that build replaces version code 3 in the Play Production release
   and goes to App Store review.
8. Any Portal change you need for the app: make it in the Portal, guarded by
   `Capacitor.isNativePlatform()`; it reaches the QA app when it merges, without a new app build.
   A new **native plugin** needs a new app build, and the Portal must check
   `Capacitor.isPluginAvailable()` before using it.

**Acceptance criteria**
- One app id (`com.legalterminus.app`) and one name everywhere; no `.qa` id in code or config.
- A QA-pointed build opens `https://legal-terminus-qa.web.app/portal/`; a production-pointed build
  opens `https://legalterminus.com/portal/`; the switch is only `LT_APP_ENV`.
- No `localhost`, `127.0.0.1` or `capacitor://` origin is allowed by the QA or production API, or by
  either bucket (checked with preflights), and `corsOrigins.js` cannot be configured to allow one.
- On a real iPhone, a QA-pointed build uploads a document from Photos (D-5 closed).

**Implementation record (2026-11-11, branch `feat/ios-app`, #268 iOS / #267 Android).** Per story:
what was built, what is verified, and what is still open. LT keeps story status here, not in
separate story files. The owner checklist (every Apple / Firebase / Play / GitHub / Cloud step) is
`docs/mobile-release.md` → "Owner checklist".

> **Superseded 2026-11-19 (E29-S13):** the paragraphs below describe the bundled design (a `.qa`
> app, `Portal/.env.mobile.local`, the bundle guard, `capacitor://localhost` on the API). They are
> kept as the record of what was built on 2026-11-11; the current design is E29-S13 and
> `docs/mobile-release.md`.

*The environment switch (D7, all stories).* `MobileApp/environments.json` describes QA and
production (app id suffix, name, host, the Portal values that define the environment, the guard's
patterns, app-link inputs). `LT_APP_ENV` picks one; `MobileApp/scripts/app-env.mjs` runs first in
every `npm run sync:*` and writes `MobileApp/.app-env.json`, `Portal/.env.mobile.local` (outranks
`.env.local` in Vite), `ios/App/Config/Environment.xcconfig`, and copies/validates the
environment's Firebase files. `capacitor.config.ts`, `android/app/build.gradle` (`applicationIdSuffix`,
`app_name`, `linkHost`) and the Xcode project (`Config/Debug|Release.xcconfig` include the
generated file) read it. Gradle refuses a `-PappEnv` that differs from what was synced; Xcode
refuses to build before a sync.
- Risks: the QA Android app is now `com.legalterminus.app.qa`, so QA builds can no longer use the
  production app's Play Internal testing track (builds 1–2 did). A stale Firebase file for the
  other app fails the sync loudly — intended.
- Open: owner registers the `.qa` apps in Firebase/Apple/Play (checklist 3, 4, 8, 9, 12).

*E29-S02 — iOS platform.* `npx cap add ios --packagemanager CocoaPods` (the guide's Podfile path;
Capacitor 8 now defaults to SPM). Committed: `MobileApp/ios/` minus Pods/public/generated config;
`Podfile` with the Google subspec; `Podfile.lock`; `ExportOptions.plist` (`TEAMID` placeholder,
method `app-store-connect`, Xcode's current name for `app-store`); `Config/*.xcconfig`;
`App.entitlements`; `Info.plist` with the three usage strings, `ITSAppUsesNonExemptEncryption = false`,
display name and Google URL scheme from the switch. Deployment target iOS 15.0 (D3, Capacitor 8's
minimum). iPhone only (`TARGETED_DEVICE_FAMILY = 1`, D4). Version 1.0.0 / 1 in `Shared.xcconfig`.
Ignore lines added at the root and the Android `*.jks`/`*.keystore` lines uncommented. Scripts:
`sync:android`, `sync:ios`, `sync` (both), `open:ios`, `run:ios`, `check:bundle`, `test`.
- Verified: `xcodebuild … -sdk iphonesimulator CODE_SIGNING_ALLOWED=NO build` succeeds and the app
  opens on the sign-in page in the simulator (change log entry 2026-11-11); web build unchanged (`viewport-fit` and `data-native` are mobile-only).
- Risks: Firebase stops publishing CocoaPods releases after October 2026 (pod install warns) — a
  move to SPM is a later story. `UIRequiredDeviceCapabilities` keeps the template's `armv7`.
- Open: Team ID in `Shared.xcconfig`/`ExportOptions.plist` (checklist 2); signing on the release Mac.

*E29-S03 — the origin.* `corsOrigins.js` accepts exactly `capacitor://localhost` from
`CORS_ORIGINS` (exported `IOS_APP_ORIGIN`); tests for the near-misses (`:8080`, trailing `/`,
`capacitor://evil`, `ionic://`, `capacitor://localhost.evil.test`, upper case) and for nothing on
the scheme surviving. `deploy-qa.yml` → `CORS_ORIGINS=https://localhost,capacitor://localhost,http://localhost:5173`
(security change: one exact origin, the iOS app's). `storage-cors.json` carries it.
- Not done on purpose: `deploy-production.yml`'s `CORS_ORIGINS` stays `https://localhost` until the
  first production iOS build (owner approval, `docs/mobile-release.md` "Before any production build").
- Open: apply `storage-cors.json` to the QA bucket (checklist 15); the two `curl` checks after the
  QA deploy.

*E29-S04 — Google sign-in on iOS.* No sign-in code: the native branch already covers iOS. Podfile
Google subspec; `CFBundleURLSchemes = $(LT_GOOGLE_REVERSED_CLIENT_ID)`, read by `app-env.mjs` from
the environment's `GoogleService-Info.plist` (which it also checks belongs to this bundle id).
`providers: ['google.com', 'apple.com']`.
- Open: the plists (checklist 8); the device checklist in the story (five roles, restart,
  airplane mode, refused account) on a real iPhone; session-eviction check (task 3).

*E29-S05 — files.* Audit: every `createObjectURL` / `download` / `window.open` site goes through
`openBlobNative` / `shareBlobNative` (documents View and zip, `exportToXlsx` incl. Worksheets and
client exports, Master Sheet and coupon CSVs, comment-image zoom); `WorksheetImage` and
`commentImages` only build `<img>` sources. `EXTENSIONS` covers pdf, jpg, png, zip, csv, docx, xlsx,
xls (+ json, txt). No code change. Found and fixed: Website Prices' "Sold on" links used
`window.location.origin`, which inside either app is `https://localhost` / `capacitor://localhost`;
now `siteOrigin()` (the environment's host).
- Open: the device checklist (Files / Photos / camera / 3 files / oversize / zip / exports / zoom).

*E29-S06 — shell.* `initNative` sets `html[data-native=<platform>]`; iOS status bar `Style.Light`
(dark text). CSS hooks in `index.css`: `.app-topbar`, `.app-sidebar`, `.app-bottombar`, `.app-main`,
`.app-safe-page` pad with `env(safe-area-inset-*)` under `html[data-native]` only; overscroll off.
`viewport-fit=cover` is added by a mobile-build-only Vite plugin, so the website's HTML is
unchanged. Icon (1024×1024, no alpha) and splash generated from `MobileApp/assets/` with
`npx @capacitor/assets generate --ios`. Keyboard plugin `resize: 'body'`. External links: Capacitor iOS already opens any
other host (and `window.open`, `mailto:`, `tel:`, `upi://`) with the system
(`WebViewDelegationHandler`), so no `openExternal()` helper or `@capacitor/browser` was added; no
`allowNavigation` list. Web Inspector stays Capacitor's default (Debug builds only).
- Open: the device checklist (notch/Dynamic Island screens, keyboard on Login/New Matter/Chat,
  rotation, links leave the app, Razorpay card + UPI hand-off — add `LSApplicationQueriesSchemes`
  only if a UPI app does not open);
  `contentInset: 'automatic'` vs the CSS padding must be checked for double insets on a device.

*E29-S07 — Universal Links.* `App.entitlements`: `applinks:$(LT_LINK_HOST)` — the environment's host,
so a QA build never claims `legalterminus.com`. Android's `linkHost` now comes from the same switch
(the `-PlinkHost` property is gone). `MobileApp/scripts/app-links.mjs` writes the AASA and
`assetlinks.json` for one environment's app from `environments.json` → `appLinks`; `deploy-qa.yml`
runs it for the QA site (and `firebase.qa.json` now deploys `.well-known` and serves the AASA as
JSON). It writes nothing while the Team ID and fingerprints are empty. Production is not wired —
launch gate. `accountLinkPath` extracted to `lib/nativeRules.ts` and unit-tested (https only; exact
`/portal/account/action` path).
- Decision (architecture.md): the per-host files come from the repo, not from Firebase, because
  Firebase generates ONE pair per project and serves it on every site — it cannot keep a QA app off
  the live host. Production may still use Firebase's at launch.
- Risks: whether a Hosting file wins over Firebase's generated one is to be confirmed with `curl`
  after the first QA deploy with values. Filling the Team ID in Firebase's iOS app settings would
  publish an AASA on `legalterminus.com` too (checklist 11).
- Open: checklist 2, 16; the TestFlight device test.

*E29-S08 — account deletion.* `POST /api/auth/me/deletion-request` (`verifyToken`,
`requireRole(ACCOUNT_DELETION_ROLES)` = every role but admin, Zod `.strict()` `{ reason? ≤500 }`,
strict `/api/auth` rate limit, generic 500). `services/accountDeletion.service.js`: transaction marks
`deletionRequestedAt`, `deletionReason`, `status: 'deletion_requested'`; Auth user disabled and refresh
tokens revoked; structured log `account_deletion_requested`; one email to the admins ("Open Users");
idempotent. Portal: `/account/delete` (`DeleteAccountPage`, `PageShell`, confirm box, `btn-danger`)
→ sign out → `/login?notice=deletion-requested`; entry in the account menu and on My Profile, hidden
for admin; Users page "Deletion requested" tab (only while someone is waiting) and amber badge;
`auth/user-disabled` → "This account has been disabled. Contact your firm." Unit tests: schema,
role group, service (marking, disable, one email, repeat, failed email). Playwright
`account-deletion.spec.ts` (throwaway client — never the seeded one).
- Deviation: the "audit entry" is the structured log line plus the fields kept on the profile; LT
  has no account-level audit collection (matter events are per matter).
- Risks: an ID token issued before the request stays valid for up to an hour (refresh is revoked;
  the app signs out at once). The existing delete still refuses a client who owns matters (409) —
  the admin must close or handle those first; the store wording says "within 30 days".
- Open: run the Playwright spec (not run here: the shared ports were in use); privacy-policy wording
  for the in-app path (website, PR #223 follow-up).

*E29-S09 — release, guard, Android job.* `docs/mobile-release.md` rewritten around the switch;
`MobileApp/scripts/check-bundle.mjs` (forbidden and required patterns from `environments.json`;
unit-tested against a QA and a production fixture bundle; runs inside every sync). The production
bundle built on this Mac passes; the same bundle checked as QA fails, as it should.
`deploy-production.yml`: inputs `build_android`, `android_format`, `version_name`, `build_number`;
job `build-android` (tag refs only, `production` environment, `contents: write`) — writes the Portal
values from the existing secrets, `LT_APP_ENV=production npm run sync:android`, keystore and
`google-services.json` from secrets, version, gradle, signer check against the variable
`ANDROID_UPLOAD_KEY_SHA1`, artifacts, GitHub Release. The web job is skipped on an Android run.
`build.gradle` reads `key.properties` into `signingConfigs.release` (debug key when absent) and
turns `minifyEnabled` on. `env.sh` became `app-env.mjs` (one script for both platforms).
- Risks: the job has not run (needs the secrets); the first minified release APK must be tried on a
  phone before upload (a local minified build succeeds after `-dontwarn com.facebook.**`).
- Open: checklist 13, 14; link from `docs/delivery.md` (done) and retire `android-release-plan.md`
  (history note added).

*E29-S11 — Sign in with Apple.* `lib/appleSignIn.ts` (native: plugin `signInWithApple` →
`OAuthProvider('apple.com').credential({ idToken, rawNonce })` → web SDK; web: pop-up) and the pure
rules in `lib/nativeRules.ts` (`showAppleSignIn`, `appleSignInMessage`, `appleFullName`).
`LoginPage`: black "Sign in with Apple" button under Google with the hidden-email hint;
`completeProviderSignIn(user, 'apple', name)` sends the first-sign-in name to `/api/auth/register`
(no backend change: `register` already takes any `provider` and `fullName`; a relay address is a
new Client, as decided). Shown always on iOS, never on Android (D6), on the web only with
`VITE_APPLE_SIGN_IN=true` — off until the provider exists, so `main` stays safe to release.
`App.entitlements` has the capability. Unit tests + Playwright `apple-sign-in.spec.ts`.
- Risks: the native name arrives in the plugin result (`user.displayName`), not in the ID token —
  handled; a person who cancels on the first sign-in and retries loses the name (Apple's rule).
- Open: checklist 5, 6, 7; the TestFlight test with a dedicated Apple ID.

### E29-S14 — Main made ready to test; Akash only tests (owner decision 2026-11-21) 🔄 In review

**Why.** On 21 Nov Akash was still on `feat/ios-android-app-split` (three app folders, a separate
`.qa` iPhone app, the Portal bundled into the iPhone apps). The owner: "I can't expect him to do
it properly. We will just ask him to test both the apps", with **BeatMyEMI as the model code**.
So S13's steps 1–4 and 8 (his porting work) are done on `main` instead; he does step 5 (testing),
from `docs/mobile-testing.md`.

**Compared with BeatMyEMI** (`docs/mobile-release.md`, last section): main already matched it on
one app id, one `capacitor.config.ts` with `server.url` = the hosted site for both platforms
(checked by syncing both, QA and production), native Google/Apple sign-in handed to
`signInWithCredential`, ignored Firebase files and base64 secrets, Android by the pipeline into a
Release "X (Build N)", iOS from Xcode, and one version/build number for both. Three gaps, closed
here or found not to be gaps:
- **Build number** — BeatMyEMI's pipeline takes the last Release's "Build N" + 1; LT's had to be
  typed (and version code 3 had been reused once). Now worked out by the job, never below 8, a
  typed one refused unless higher.
- **Team ID** — filled in: `LMD2KSCQZX` (it signed the TestFlight builds of 16–20 Nov).
- **`FirebaseApp.configure()` in `AppDelegate`** (BeatMyEMI) — not needed: the sign-in plugin
  configures Firebase when it loads, and skips it safely when the plist is missing.

**Taken from Akash's branch**
- The iPhone UI tests (`MobileApp/ios/App/AppUITests/`, target `AppUITests`, shared scheme), with
  the D-5 upload test turned from "expected to fail" into "must reach storage", and the test target
  iPhone only (D4).
- The reload after a website deploy (`native.ts` `watchForNewWebsiteVersion`, `nativeRules.ts`
  `entryScriptOf` / `shouldReloadForUpdate`, `updateGuard.ts`, `uploadDocument` held as busy),
  without its bundled-app branches. Unit tests in `Portal/tests/nativeRules.test.ts`.
- His QA reports, in `docs/mobile-qa/` (without the screenshots).

**Not taken:** the three folders, the `.qa` app, the bundled Portal (`build:mobile`, `dist-mobile`,
the mobile Vite mode, a `siteOrigin` that switches), the workflows pointed at `AndroidApp/`, and
iPad.

**Also:** build 8 on both platforms; `environments.json` → `appLinks.appleTeamId`, so the QA site
publishes its `apple-app-site-association` and emailed QA links open the iPhone app.

**Verified:** both apps build from `main` on the Mac (Android `assembleDebug`; iOS simulator build
and `build-for-testing` with the UI-test target); synced for QA and for production, the Android and
iOS configs open the same Portal URL. Portal `npm test` and `npm run build`; MobileApp `npm test`.

**Still the owner's:** the Firebase iOS app `com.legalterminus.app` and its plist (Google sign-in on
iPhone); the App Store Connect record; retiring the `.qa` app; never publishing Android version
code 3.

**Rules that apply to every story**
- Native code stays in `Portal/src/lib/native.ts` (plus the sign-in branch in `googleSignIn.ts`
  and persistence in `firebase.ts`), guarded by `Capacitor.isNativePlatform()`, plugins loaded by
  dynamic `import()`. Platform differences use `Capacitor.getPlatform() === 'ios'`. **The web build
  takes the old path unchanged**, and the full Playwright suite proves it before each merge.
- Anything with a pure branch (which flow, which message, which origin) gets a unit or Playwright
  test. Device behaviour gets a written checklist in the story, run on a real iPhone, with the
  result recorded in the story's status.
- Never commit `GoogleService-Info.plist`, `.p8`, `.p12`, `.mobileprovision`, `*.keystore`,
  `*.jks`, `key.properties`, `ios/App/Pods/`, `xcuserdata/`. E29-S02 adds the ignore lines; the
  Android `*.jks` / `*.keystore` lines are still commented out in `MobileApp/android/.gitignore`
  and get fixed in the same change.
- Production is touched only with the user's explicit "yes" per step (`docs/delivery.md`), and the
  live site shows nothing of the app until launch is approved (2026-11-03 rule).

---

### E29-S01 — Accounts and decisions (👤)

**As** the firm, **I want** the accounts and decisions in place **so that** a developer can start
without waiting on anyone mid-story.

**Tasks**
1. Apple Developer Program, **organisation** enrolment, LEGAL TERMINUS PRIVATE LIMITED. Needs a
   D-U-N-S number (free from Dun & Bradstreet; 1–2 weeks). Record who is Account Holder and who
   has App Store Connect "App Manager" access (the developer needs at least that).
2. In the portal: App ID for the bundle id (D5) with no extra capabilities for now (Associated
   Domains is added in S07; Sign in with Apple only in S11).
3. Firebase: register an **iOS app** on project `legal-terminus-web` with the bundle id. Download
   `GoogleService-Info.plist`; it goes to the developer out of band, never in git.
4. Record D1–D5 in the table above, with the date.
5. Replace `#268` where needed; create one GitHub issue per story if the team wants per-story
   tracking, else all commits reference #268.

**Done when** the table has answers, the developer can sign in to App Store Connect, and the
plist exists.

---

### E29-S02 — The iOS platform in `MobileApp/`

**As** a developer, **I want** `MobileApp/ios/` generated and building on the simulator against
QA **so that** every later story has something to run.

**Context.** `MobileApp/capacitor.config.ts` already carries the app id, `webDir`
`../Portal/dist-mobile`, `minWebViewVersion` (Android only), `FirebaseAuthentication` and
`SplashScreen` plugin settings. `npm run build:mobile` in `Portal/` builds the bundle; `vite
build --mode mobile` also emits the app-only pages (`appOnlyPages()` in `Portal/vite.config.ts`).

**Tasks**
1. `cd MobileApp && npx cap add ios` (Capacitor 8; CocoaPods installed — `brew install cocoapods`).
   Commit the generated `ios/` **except** what the ignore list below excludes.
2. `.gitignore` (repo root, under the existing `MobileApp/` entries):
   `MobileApp/ios/App/Pods/`, `MobileApp/ios/App/build/`, `MobileApp/ios/App/public/`,
   `MobileApp/ios/App/App/capacitor.config.json`, `MobileApp/ios/App/App/config.xml`,
   `MobileApp/ios/**/xcuserdata/`, `MobileApp/ios/**/GoogleService-Info*.plist`, `*.mobileprovision`,
   `*.p8`, `*.jks`, `*.keystore`, `key.properties`, `MobileApp/ios/ExportOptions.plist` is **kept**
   (no secret in it; the team id is not a secret). Uncomment `*.jks` / `*.keystore` in
   `MobileApp/android/.gitignore`. Keep `Podfile.lock` tracked (reproducible pods).
3. `MobileApp/package.json`: add `sync:ios` (`npm run build:web && cap sync ios`), `open:ios`,
   `run:ios`; rename the existing `sync` to `sync:android` and make `sync` run both.
4. `capacitor.config.ts`: add
   ```ts
   ios: { contentInset: 'automatic', preferredContentMode: 'mobile', allowsLinkPreview: false,
          scrollEnabled: true, limitsNavigationsToAppBoundDomains: false },
   ```
   and keep `server.androidScheme`; **do not set `server.iosScheme` to `https`** — WKWebView
   does not allow it; the iOS origin is `capacitor://localhost` (S03). Also set
   `server.errorPath` only for Android — iOS has no "old WebView" case (Safari is the OS's).
5. Xcode (`MobileApp/ios/App/App.xcworkspace`, never the `.xcodeproj`): Team = the firm's team;
   bundle id per D5; Display Name "Legal Terminus"; deployment target per D3; Automatic signing
   for Debug and Release (the Mac that releases signs with the account holder's login — see
   `docs/mobile-release.md`).
6. `Info.plist` usage strings, required or the upload is rejected the moment a file input can
   reach the camera: `NSCameraUsageDescription` ("To photograph a document for your matter"),
   `NSPhotoLibraryUsageDescription` ("To upload a document or image from your photos"),
   `NSPhotoLibraryAddUsageDescription` ("To save a document you download"). Also
   `ITSAppUsesNonExemptEncryption = false` (HTTPS only; saves a question per TestFlight build).
7. Version: `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` in the project are the version
   name and build number; S09 says how they move. Start at `1.0.0` / `1`.
8. Build on the simulator with QA values: `cd Portal && npm run build:mobile` (QA `.env.local`),
   `cd ../MobileApp && npm run sync:ios && npm run run:ios`. Expected right now: the app loads,
   the login page shows, and sign-in **fails with a CORS error** in Safari's Web Inspector
   (Develop → Simulator) until S03 — record that it is the expected failure.

**Acceptance criteria**
- `git status` after a full build shows no untracked file under `MobileApp/ios/` — everything
  generated is ignored or committed on purpose; `git ls-files MobileApp | grep -iE 'plist$|p8|p12|mobileprovision|keystore|jks'` lists only `Info.plist` files.
- `npm run sync:ios` from a clean checkout (`npm ci` in `MobileApp/`) succeeds.
- The web build (`cd Portal && npm run build`) is byte-identical to before this story
  (compare `dist/` hashes) — the iOS platform adds nothing to the website.

**Tests**: the Playwright suite (unchanged); the simulator run above with its expected failure.

---

### E29-S03 — The app's origin on the API and the buckets (security change)

**As** the app, **I want** `capacitor://localhost` accepted by the API and the storage buckets
**so that** every screen loads and uploads work.

**Context.** `backend/src/config/corsOrigins.js` takes deployment-specific origins from
`CORS_ORIGINS` but `isExactOrigin` accepts only `http(s)://…`, so `capacitor://localhost` in the
env is **silently dropped**. The Android origin `https://localhost` is already set in
`.github/workflows/deploy-qa.yml` and `deploy-production.yml` and in `storage-cors.json`.
The architecture note of 2026-10 says `capacitor://localhost` "is no longer allowed" — that was
the unanchored-regex clean-up; this story allows it again *exactly*.

**Tasks**
1. `corsOrigins.js`: let `isExactOrigin` accept the one additional form `capacitor://localhost`
   (no port, no path, nothing else on the `capacitor` scheme). Update the file comment.
2. `backend/src/config/corsOrigins.test.js` (or the existing test file): `capacitor://localhost`
   allowed when listed; `capacitor://localhost:8080`, `capacitor://evil`, `capacitor://localhost/`
   and `ionic://localhost` refused; nothing allowed when `CORS_ORIGINS` is empty.
3. `deploy-qa.yml`: `CORS_ORIGINS=https://localhost,capacitor://localhost,http://localhost:5173`.
   `deploy-production.yml`: `CORS_ORIGINS=https://localhost,capacitor://localhost`. Both PRs need
   the code owner (`.github/` rule) and say **"security change: widens the API origin allowlist by
   one exact origin, the iOS app's"** in the body.
4. `storage-cors.json`: add `capacitor://localhost`. Apply to the QA bucket
   `legal-terminus-web-qa` now (`gcloud storage buckets update gs://legal-terminus-web-qa
   --cors-file=storage-cors.json`); the production bucket only with explicit approval, at release
   (the Android plan step 10 did it by code with the service account — same here).
5. Firebase Auth → Settings → Authorized domains: `localhost` is there by default; nothing to add.

**Acceptance criteria**
- Preflight `OPTIONS https://legal-terminus-qa.web.app/api/auth/me` with
  `Origin: capacitor://localhost` returns `access-control-allow-origin: capacitor://localhost`;
  with `Origin: capacitor://localhost:1` or `capacitor://evil` returns none.
- The QA bucket preflight (`OPTIONS https://storage.googleapis.com/legal-terminus-web-qa/x`,
  method `PUT`) echoes `capacitor://localhost`.
- The simulator build from S02 signs in as a QA admin and lists matters.
- The website's own origin and the Android origin behave exactly as before.

**Tests**: the unit tests in task 2; the two `curl` checks recorded in the PR.

---

### E29-S04 — Sign-in on iOS

**As** any role, **I want** to sign in on the iPhone app and stay signed in **so that** the app is
usable at all.

**Context.** `Portal/src/lib/googleSignIn.ts` already calls the native Google plugin on any
native platform (`signInWithNativeGoogle`, `skipNativeAuth: true`, ID token into the web SDK), so
iOS needs the plugin's iOS set-up, not new sign-in code. `lib/firebase.ts` pins `indexedDBLocalPersistence` under Capacitor; WKWebView supports
IndexedDB, but iOS may evict a site's storage after 7 days of non-use when the app is not opened
(ITP applies to WKWebView content served from a custom scheme in some versions) — test for it.
`useAuth.ts` reads the role after the token; offline shows `RoleUnavailable`. The QA API accepts
only `@legalterminus.test` accounts (`docs/qa-environment.md`), by design.

**Tasks**
1. Native Google on iOS (`@capacitor-firebase/authentication`, iOS section of its README):
   `GoogleService-Info.plist` in the Xcode target (ignored by git); the `REVERSED_CLIENT_ID`
   from that plist as a `CFBundleURLSchemes` entry in `Info.plist` (the Google picker returns
   to the app through it); `Podfile` gets `pod 'CapacitorFirebaseAuthentication/Google'`
   (`npx cap sync ios` writes the base pod; the `/Google` subspec is added by hand — see the
   guide); `FirebaseAuthentication` stays `skipNativeAuth: true`. The Firebase iOS app's OAuth
   client is created by Firebase when the iOS app is registered (E29-S01).
2. Sign in with Apple is E29-S11 and ships in the same build; the Google button on iOS must
   not appear in a TestFlight build that lacks the Apple button (4.8 is checked at review).
3. Session: confirm `indexedDBLocalPersistence` survives force-quit and relaunch, and a reboot.
   If it does not on a real device, switch the native build to the plugin's native persistence
   (`skipNativeAuth: false` + `FirebaseAuthentication.getIdToken()` feeding the web SDK) — that
   is a design change; write it to `architecture.md` before doing it.
4. The emailed **sign-in link** on iOS opens the app only after S07; until then it opens Safari
   and signs the person in on the website — acceptable on QA, say so in the test notes.
5. Refused account (QA guard, production test-account guard): the message from the API shows,
   and the app signs out (E26-S08 logic, already shared).

**Acceptance criteria**
- iOS app on QA: each of Admin / Manager / Team Member / Client / Professional signs in with
  email + password and lands on their home; force-quit → relaunch stays signed in; airplane mode
  at launch shows "We can't load your account / Try again" and recovers when online.
- Google on iOS: the native account sheet opens; cancelling shows the friendly message; a
  `@legalterminus.test` Google account on QA is refused with the server's sentence and signed
  out (the guard, by design); the full sign-in is proven on the production TestFlight build with
  a dedicated test Google account (E29-S10) — a new Google user lands as Client, an email with
  a password account gets the "already has an account" message.
- A refused account shows the server's sentence, not "API error", and the next screen is the
  login page.

**Tests**: existing `google-sign-in.spec.ts`, `offline-role.spec.ts` unchanged and green; device
checklist above, recorded in this story.

---

### E29-S05 — Files on iOS

**As** a client or staff member, **I want** to upload, view, download and export files in the
iPhone app **so that** matters can be worked from the phone.

**Context.** `native.ts` has `openBlobNative` (Filesystem → cache → `@capacitor-community/file-opener`)
and `shareBlobNative` (Share sheet), used by document View, zip, `exportToXlsx`, Master Sheet CSV
and comment-image zoom (`commentImageDom.ts`). On iOS, File Opener uses
`UIDocumentInteractionController` (needs a presenting view controller; the plugin handles it) and
Share uses the system sheet (Save to Files, AirDrop, Mail). Uploads go by signed URL straight to
GCS (the bucket CORS from S03). `<input type="file">` in WKWebView opens the native
Photos / Take Photo / Choose File sheet by itself; `accept="image/*"` gives Photos + Camera,
`accept=".pdf"` gives Files; `capture` forces the camera. `multiple` works on iOS 14+.

**Tasks**
1. Walk every file path with `Capacitor.getPlatform() === 'ios'` in mind; no code change is
   expected in the branches, but check `EXTENSIONS` covers what the share sheet needs to name
   the file (iOS infers the viewer from the extension, not the MIME type).
2. On iOS, a `blob:` download anchor does nothing either, so the same native branches apply —
   confirm every `download` attribute site goes through `openBlobNative`/`shareBlobNative`
   (grep `download=` and `URL.createObjectURL` in `Portal/src`).
3. Image zoom (`commentImageDom.ts`): iOS has no `window.open` for blobs either; confirm the
   native branch.
4. Large uploads: the signed-URL `PUT` from WKWebView with a 25 MB file; background it is not
   (the app must stay in the foreground — write that into the manual's upload page for the app).

**Acceptance criteria** (real iPhone, QA): upload a PDF from Files, a photo from Photos, a new
photo from the camera, and three files at once; the size-limit message appears for an oversized
file; View opens a PDF in the system viewer and an image full screen; zip download offers the
share sheet and Save to Files works; Excel and CSV exports open in Numbers/Excel or save; a
comment image zooms; Worksheets upload and download.

**Tests**: `documents.spec.ts` and `master-sheet.spec.ts` unchanged and green (web path);
device checklist recorded here.

---

### E29-S06 — iOS shell behaviour

**As** a person using the app, **I want** it to feel like an iPhone app, not a web page in a box.

**Tasks**
1. **Safe areas.** `Portal/index.html` viewport gets `viewport-fit=cover`; the app layout's
   top bar and any bottom-fixed bar pad with `env(safe-area-inset-top/bottom)` **only under
   `Capacitor.isNativePlatform()`** — a `data-native` attribute on `<html>` set in `initNative`,
   and CSS `html[data-native] .app-topbar { padding-top: env(safe-area-inset-top) }`. The
   website's CSS is unaffected (no attribute, no padding).
2. **Keyboard.** `@capacitor/keyboard` with `resize: 'body'` (config `plugins.Keyboard`), so a
   focused input near the bottom scrolls into view; check the Chat composer and the login form.
   Inputs must be ≥16px font (they already are; a smaller one makes Safari zoom the page).
3. **Status bar.** `@capacitor/status-bar`: style `Dark` text on the white top bar; set in
   `initNative`.
4. **Overscroll / bounce.** Leave `scrollEnabled: true`; stop the rubber-band at the page top
   with `html[data-native] { overscroll-behavior-y: none }` so pull-to-refresh-looking bounce
   does not happen on fixed-header screens.
5. **Back.** No hardware back on iOS; `allowsBackForwardNavigationGestures` is off in Capacitor
   by default — leave it off (an in-page router with a swipe-back WebView makes double history).
   Every screen already has a Back control (E-26 audit); confirm on the 6 deepest screens.
6. **External links.** Links to other hosts (payment receipts, website pages, `mailto:`, `tel:`)
   must open outside the WebView: Capacitor iOS opens non-app hosts in Safari by default; verify,
   and route any `window.open(url, '_blank')` through `@capacitor/browser` in a `openExternal()`
   helper in `native.ts` (browser path unchanged).
7. **Razorpay "Pay Now" (E-24, `PayNowCard.tsx`, `payNow.ts`).** `checkout.js` renders an iframe
   from `api.razorpay.com`; the iframe loads inside the WebView fine, but UPI "intent" links
   (`upi://`, `phonepe://`, `gpay://`) and bank 3-D Secure redirects must leave the app. Test a
   card (test mode on QA: `payment.gateway = simulated` — so this can only be fully tested on
   production with a real ₹1 payment; plan it with the firm) and a UPI app hand-off. Record
   the result; if UPI intents fail, add `LSApplicationQueriesSchemes` for the UPI apps and let
   Capacitor pass the scheme to the OS.
8. **Icon and splash.** `npx @capacitor/assets generate --ios` from the same
   `MobileApp/assets/` as Android; `SplashScreen` config already holds it until first paint
   (`hideNativeSplash`). iOS needs a 1024×1024 icon with no alpha.
9. **Debug.** `webContentsDebuggingEnabled` true in Debug only (Capacitor default on iOS is
   on for Debug builds; make sure Release is off).

**Acceptance criteria** (real iPhone with a notch/Dynamic Island, QA): no content under the
status bar or home indicator on Login, Home, Matter, Chat, Reports, a full-page form; the
keyboard never covers the focused input on Login, New Matter, Chat; rotation keeps layout;
tapping a `mailto:`/`tel:`/website link leaves the app; Pay Now opens Razorpay and returns
with the result (QA: simulated gateway path shown).

**Tests**: Playwright `offline-role.spec.ts` and layout specs unchanged (web path has no
`data-native`); a Playwright test that `html` has **no** `data-native` on the web build; device
checklist recorded here.

---

### E29-S07 — Emailed links open the app (Universal Links)

**As** a person who receives a sign-in or password link by email, **I want** it to open the app
on my iPhone **so that** I am not signed in on the website instead.

**Context.** Android uses an `https` intent filter on `/portal/account/action` plus
`/.well-known/assetlinks.json` on the host; `appUrlOpen` in `native.ts` routes the path.
On production, `assetlinks.json` is **generated by Firebase Hosting from the Android app's
fingerprints in Firebase project settings** (found 2026-11-03), not from the repo; it is live now
with three keys, one of them a debug key that should be removed in Firebase. iOS needs
`/.well-known/apple-app-site-association` (AASA) — Firebase Hosting generates that one too when
the iOS app in Firebase settings has its **Team ID** and **App Store ID** filled in; otherwise it
must be a file in `Frontend/public/.well-known/` served as `application/json` with no redirect.

**Tasks**
1. Apple portal: enable **Associated Domains** on the App ID; Xcode → Signing & Capabilities →
   Associated Domains: `applinks:legal-terminus-qa.web.app` for the QA build, and
   `applinks:legalterminus.com` for production. Make the host a build setting like Android's
   `linkHost` (an `.xcconfig` per configuration: `LINK_HOST`, used in `App.entitlements` as
   `applinks:$(LINK_HOST)`), so a QA build never claims the production host.
2. AASA content:
   ```json
   { "applinks": { "details": [ { "appIDs": ["TEAMID.com.legalterminus.app"],
       "components": [ { "/": "/portal/account/action*" } ] } ] } }
   ```
   Decide the source: Firebase-generated (fill Team ID in Firebase → Project settings → iOS app)
   or the repo file. **Prefer the same source as `assetlinks.json`** so the two never disagree;
   record the choice in `architecture.md`. On QA, publish it now. **On production, not until
   launch is approved** (the 2026-11-03 rule) — the same gate as Android's file.
3. `native.ts` `openAccountLink` already handles the path; iOS delivers Universal Links through
   `appUrlOpen` too. No change expected; verify the `replace: true` navigation lands on the
   existing action page with the query intact.
4. The reverse path: tapping the link while the app is **not installed** opens Safari — fine.

**Acceptance criteria**: on a real iPhone with the QA build installed from TestFlight (not Xcode
— Universal Links are verified at install from a signed build), a sign-in link in Mail opens the
app and signs in; a password-set link opens the set-password page; `curl -sI
https://legal-terminus-qa.web.app/.well-known/apple-app-site-association` is `200`,
`content-type: application/json`, no redirect; Apple's CDN check
(`https://app-site-association.cdn-apple.com/a/v1/legal-terminus-qa.web.app`) returns it.

**Tests**: unit test for `openAccountLink` path matching (pure); device checklist above.

---

### E29-S08 — Account deletion started in the app (both platforms)

**As** a client, **I want** to ask for my account to be deleted from inside the app **so that**
the app meets App Store 5.1.1(v) and Play's Data safety answer is true.

**Context.** Only an Admin can delete a user today (`DELETE /api/users/:uid`,
`portalUsers.routes.js`, admin only). A client's matters, invoices and uploaded filings are
records the firm must keep (Companies Act, GST) — so a client's deletion is a **request** the firm
completes, not an instant purge, and the privacy policy (PR #223) says what is kept and why.
Both stores accept a request-based flow when it starts in the app and is completed in a stated
time.

**Design** (write to `architecture.md`, "Account deletion")
- `POST /api/auth/me/deletion-request` — `verifyToken`, any workspace role **except** `admin`
  (an admin deletes themselves through Users like anyone else — a lone admin must not lock the
  firm out). Body: Zod `{ reason?: string(≤500) }` `.strict()`. Effect: `users/{uid}.deletionRequestedAt`
  + `deletionReason`; Firebase Auth user **disabled** (they cannot sign in again); email to the
  firm's admin address (existing `emailService`, template "Account deletion requested"); an
  audit `events` entry. Response 202 `{ message }`. Idempotent.
- `DELETE /api/auth/me/deletion-request` is **not** offered: once asked, the admin decides.
- Users list (`UsersPage`): a `badge-warning` "Deletion requested" on the row and a filter; the
  existing delete action completes it (removes Auth user + profile; matters stay with the
  client's name as the record — today's behaviour). Nothing else changes in the delete path.
- Portal: Profile / Account menu → "Delete my account" → a full-page confirm (mobile pattern,
  `PageShell`): what happens, what is kept, 30-day expectation → button → signed out → login
  page shows "Your deletion request was received." Shown to **every** role except admin, on web
  and app alike (the rule applies to the account, not the platform).
- Website privacy policy: the PR #223 wording, plus the in-app path.

**Acceptance criteria**
- A client taps Delete my account → confirms → is signed out and cannot sign in ("This account
  has been disabled" message is friendly, not a Firebase code); the admin gets the email within a
  minute; the Users page shows the badge; the admin's delete removes the account; the matter
  still lists with the client's name.
- An admin does not see the entry; `POST` as admin returns 403.
- Second `POST` returns 202 without a second email.

**Tests**: Playwright `account-deletion.spec.ts` — client requests (mocked email, QA
`EMAIL_DISABLED`), badge appears for admin, admin completes; RBAC: admin 403. Backend unit test
for the schema and the role guard. Manual update: `docs-site`/manual page for the account menu
and the Users page (LT keeps its docs in `docs/`; say where in the story's completion note).

---

### E29-S09 — How the apps are built and released (`docs/mobile-release.md`, Android job, build guard)

**As** whoever cuts a release, **I want** one written procedure and one pipeline job **so that**
a build is reproducible and never carries QA values.

**The strategy** (adopted from BeatMyEMI; its `deploy.yml` Android job is the template):

| | Android | iOS |
|---|---|---|
| Built by | **GitHub Actions**, job `build-android` in `deploy-production.yml`, run **by hand** (`workflow_dispatch`) from a `v*-lt.*` tag, inside the `production` environment (the reviewer approval applies) | **Xcode on the Mac**, from the same tag checked out clean |
| Values | Production `.env` written by the job from secrets (never `.env.local`) | Production `.env` written by `MobileApp/scripts/env.sh production` from a file outside the repo |
| Signing | Upload keystore from secrets `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`; `GOOGLE_SERVICES_JSON_B64` | Xcode automatic signing with the team's distribution certificate; `GoogleService-Info.plist` from outside the repo; `MobileApp/ios/ExportOptions.plist` (method `app-store`) committed |
| Version | Inputs `version_name` and `build_number`; the job writes them into `build.gradle` | The same two numbers, set in Xcode (or `agvtool`) before Archive |
| Output | Signed `.aab` + `.apk` + `mapping.txt` as workflow artifacts (7 days) and attached to a **GitHub Release `vX.Y.Z (Build N)`** on the tag | Archive → Distribute → App Store Connect → TestFlight; the `.ipa` is also exported to `~/lt-android-release/out/` and attached to the same GitHub Release by hand |
| Store | `.aab` uploaded to Play **by hand** (Internal testing → Production, staged rollout 10% → 100%; managed publishing stays on) | TestFlight internal group → App Store review → phased release |
| Guard | `MobileApp/scripts/check-bundle.mjs` runs after `build:mobile`: a `production` build fails if the bundle contains `qa-data`, `legal-terminus-qa`, `localhost:5001`, `.test` or `EMAIL_DISABLED`; a `qa` build fails if it contains `legalterminus.com/api` | The same script, run by `sync:ios` |
| Numbers | **One `version_name` and one `build_number` for both platforms per release.** `build_number` = last GitHub Release's build + 1, never reused, never lower; QA builds count too (the Play and TestFlight counters are per app, not per track) | |
| Secrets | GitHub Secrets as base64 (`base64 -i file | pbcopy`); the originals in two places off the repo (`~/lt-android-release/keys/` + the firm's password manager) | The `.p12` export of the distribution certificate and the App Store Connect API key `.p8` in the same two places |

**Tasks**
1. `docs/mobile-release.md` exists (written 2026-11-10 with this epic). Keep it true as the
   job lands: fill in the dry-run result, link it from `docs/delivery.md` and `README.md`, and
   retire `docs/android-release-plan.md` into a "history" note at its top.
2. `deploy-production.yml`: add `build_android` (boolean), `android_format`
   (`aab`/`apk`/`both`), `version_name`, `build_number` inputs and the `build-android` job
   (Java 21, Android SDK, `npm ci` in `Portal/` and `MobileApp/`, write `Portal/.env` from
   secrets, `npm run build:mobile`, `check-bundle.mjs production`, restore keystore and
   `google-services.json`, `cap sync android`, `gradle bundleRelease assembleRelease`,
   `apksigner verify --print-certs`, upload artifacts, `softprops/action-gh-release` on the tag).
   `needs: build-and-deploy` is **not** required — the app does not need a web deploy, but the
   job runs only on a tag ref, same as the environment rule.
3. The guard script and the `env.sh` helper (reads `~/lt-android-release/env/<env>.env`, writes
   `Portal/.env.mobile`; `build:mobile` uses `--mode mobile` which loads `.env.mobile` — check
   Vite's mode-file precedence: `.env.mobile.local` > `.env.mobile` > `.env.local` > `.env`;
   **`.env.local` is still loaded**, so the guard is what catches a leak).
4. New GitHub Secrets per `SETUP.md`'s procedure; document in `SETUP.md`.
5. One dry run: build vc4 from the current tag on the pipeline, compare its signer and contents
   with vc3 (`apksigner`, `unzip -l`), and record in the doc.

**Acceptance criteria**: a release-tag run of `build-android` produces a signed `.aab` whose
signer SHA-1 is the upload key's, contains no QA value, and is attached to the GitHub Release
with the build number in its name; a run from `main` is refused by the environment rule;
`check-bundle.mjs production` fails on a bundle built from this machine's `.env.local`.

**Tests**: the guard script has a unit test with two fixture bundles; the workflow change needs
the code owner's review (`.github/`).

---

### E29-S10 — App Store Connect, TestFlight, review, release (👤 for the console)

**Tasks**
1. App Store Connect → New app: name "Legal Terminus", bundle id (D5), SKU `legalterminus-ios`,
   primary language English (India available). Category Business.
2. **App Privacy** (nutrition labels): mirror `docs/play-store-listing.md`'s Data safety answers —
   contact info, identifiers, user content (documents, messages), financial info (payment status
   and amounts), government IDs; all "linked to you", none used for tracking; no third-party
   advertising. Privacy policy URL: `https://legalterminus.com/privacy-policy` (must already say
   how to delete — PR #223 merged and released first).
3. **Age rating** questionnaire (none of the content categories → 4+). **App Review
   Information**: the reviewer account from the Android plan step 17
   (`play.reviewer@legalterminus.com`, production, role Client) — rename the file to
   `STORE_REVIEWER.txt` since both stores use it; notes: "Sign in with the email and password
   provided. Documents and matters are the firm's client work; the account has one sample
   matter." Add a sample matter to it so the reviewer sees something (Admin creates it on
   production — explicit approval).
4. **Review notes for guideline 4.2** (minimum functionality): state the native parts — file
   handling through the system viewer and share sheet, Universal Links, native session, in-app
   deletion; and that the app is the client's only way to upload to their matter from a phone
   camera.
5. Screenshots: 6.7" (iPhone 15 Pro Max) and 6.5" (iPhone 11 Pro Max / Xs Max), from the
   simulator with **QA data only** — the same five screens as Play. No iPad screenshots (D4).
6. TestFlight: a QA-values build (`1.0.0`, build N) to an internal group (the firm's testers),
   with the checklist from S04–S07 run on at least one real iPhone. Then the production-values
   build (build N+1) to the same group — this is the first real Google and Apple sign-in
   against production (QA refuses real accounts); use dedicated test Google and Apple accounts,
   never a real client.
7. Submit for review with **phased release** on. Managed-release equivalent: "Manually release
   this version" so an approval does not publish by itself.
8. After approval: publish the production AASA (S07 gate), release, watch crashes in Xcode
   Organizer and App Store Connect for a week.

**Acceptance criteria**: the app is live on the App Store in India; a Client installs it, signs
in, opens a matter and downloads a document (the issue's done-when).

---

### E29-S11 — Sign in with Apple (ships with S04)

**As** a person on an iPhone, **I want** to sign in with my Apple ID **so that** the app can
offer Google sign-in at all (guideline 4.8) — and the firm wants the account to be the same one
it registered me under.

**Context.** Firebase provider `apple.com`. In the app, `@capacitor-firebase/authentication`
`signInWithApple({ scopes: ['email', 'name'], skipNativeAuth: true })` returns `idToken` and
`rawNonce`; `new OAuthProvider('apple.com').credential({ idToken, rawNonce })` into
`signInWithCredential` — the same pattern as Google, so one Firebase session (BeatMyEMI's
`auth-service.ts` is the worked example). On the website, `signInWithPopup` / redirect with the
same provider (parity rule: the website offers what the app offers). The Apple portal needs:
Sign in with Apple on the App ID (Xcode capability too), a **Services ID** for the web with
the Firebase OAuth redirect URL as a return URL, and a **Sign in with Apple key** (`.p8`)
registered in Firebase → Authentication → Apple. The QA guard applies as for Google.

**Two product problems and their answers**
1. Apple sends the person's **name only on the first sign-in**. Capture it from the credential
   (`additionalUserInfo.profile.name` / `result.user.displayName`) and send it with
   `/api/auth/register` on that first call, or the account is nameless forever. The Users page
   must tolerate an empty name until the admin edits it.
2. **"Hide my email"** gives `xxxx@privaterelay.appleid.com`. `upsertUser` matches
   admin-created users by email, so a client the firm registered under their real address would
   get a second, empty Client account. Decision: the login page says, above the Apple button,
   "Use the email your firm has for you — a hidden email creates a new account"; and the backend
   treats a `privaterelay.appleid.com` address exactly like any other new sign-up (a Client
   with no matters) — the admin links it by editing the real client's additional emails, the
   existing path. No special-casing in code beyond the hint.

**Tasks**: provider in Firebase; portal + Xcode capability; Services ID + key; `appleSignIn.ts`
(web + native branches, same shape as `googleSignIn.ts`, `appleSignInMessage` for the error
codes); the button on `LoginPage` (web and app) with Apple's required styling (black button,
"Sign in with Apple", the Apple logo asset); `providers: ['google.com', 'apple.com']` in
`capacitor.config.ts`; `register` accepts `provider: 'apple'` and a first-sign-in `fullName`;
the hint text. Code in `docs/ios-app-implementation-guide.md`.

**Acceptance criteria**: on the production TestFlight build, a dedicated test Apple ID signs
in and lands as Client with its name; cancelling shows the friendly message; the website's Apple
button works in Safari and Chrome; a `@legalterminus.test` account is refused on QA with the
sentence; on Android the Apple button is hidden (D6), and a unit test covers the
platform check.

**Tests**: Playwright `apple-sign-in.spec.ts` on the web build (mocked credential and mocked
403, like `google-sign-in.spec.ts`); unit tests for `appleSignInMessage`; device checklist.

### E29-S12 — Push notifications (deferred, = E26-S06)

APNs key (`.p8`) uploaded to Firebase Cloud Messaging; `@capacitor/push-notifications`; the
token in `users/{uid}.fcmToken` per `architecture.md`'s notification design; backend sends via
the Admin SDK on the same events as the in-app notifications. Both platforms in one story.

---

## APPENDIX A — Infrastructure & Build System (Updated 2026-06-01)

### NPM Run Commands Standardization

**Motivation**: Standardize build and run commands across all services (backend, Portal, Frontend) to simplify developer workflow and CI/CD pipelines.

**Implementation**:
- Created root `package.json` with unified commands
- Updated `backend/package.json`, `Portal/package.json`, `Frontend/package.json` with service-specific scripts

**Commands Available**:

| Command | Service(s) | Port(s) | Working Directory |
|---------|-----------|--------|-------------------|
| `npm run build:all` | All | — | Root |
| `npm run dev:all` | All (parallel) | 5001, 5173, 5174 | Root |
| `npm run start:backend` | Backend only | 5001 | Root (cd backend) |
| `npm run dev:backend` | Backend only | 5001 | Root (cd backend) |
| `npm run dev:portal` | Portal only | 5173 | Root (cd Portal) |
| `npm run build:portal` | Portal only | — | Root (cd Portal) |
| `npm run dev:frontend` | Frontend only | 5174 | Root (cd Frontend) |
| `npm run build:frontend` | Frontend only | — | Root (cd Frontend) |

**Usage**:
```bash
# Start all services in parallel
npm run dev:all

# Start individual services
npm run start:backend
npm run dev:portal
npm run dev:frontend

# Build all
npm run build:all
```

**Backend Ports**: 5001 (HTTP, Node.js/Express)  
**Portal Ports**: 5173 (Vite dev server)  
**Frontend Ports**: 5174 (Vite dev server)

---

### Copilot Instructions Update (2026-06-01)

**File**: `.github/copilot-instructions.md`

**Changes**:
1. **Added "DO NOT auto-test" rule**:
   - ⚠️ "DO NOT automatically run Playwright tests or open browsers unless explicitly asked by user"
   - Only test when user explicitly requests: "test in playwright" or "verify in browser"
   - Default behavior: Code changes only, no automatic testing

2. **Added BUILD & RUN COMMANDS table**:
   - Comprehensive reference for all services and their ports
   - Emphasized: "ALWAYS use these commands instead of manual invocations"
   - Lists backend on 5001, Portal on 5173, Frontend on 5174
   - Combined commands for running all services in parallel

3. **Updated methodology**:
   - Build commands now reference npm run scripts (not raw vite/node commands)
   - Copilot instructed to default to documentation-first approach
   - Clear enforcement: "Always use npm run commands defined in package.json"

**Effect**: Copilot will no longer:
- Auto-test with Playwright unless explicitly requested
- Run bare `npm run dev` or `vite` commands without referencing the standardized npm scripts
- Bypass the centralized build/run command table

**Benefit**: Ensures consistent developer experience and CI/CD compatibility across the team.

---

## Sprint Plan — Phase 1 (4 × 2-week Sprints)

### Sprint 1 — Foundation (weeks 1–2)

**Goal**: The portal boots, users can log in, and the app shell + role routing work. Developers can reach any screen.

| Story | Title | Priority | Complexity |
|---|---|---|---|
| E01-S01 | Portal Project Scaffold | P1 | M |
| E01-S02 | Firebase Auth Integration & Auth Store | P1 | M |
| E01-S03 | Role-Based Routing & Protected Routes | P1 | M |
| E01-S04 | App Shell, Sidebar & Layout | P1 | M |
| E09-S01 | Create & Edit Team Members | P2 | M |
| E09-S02 | Create & Edit Clients | P1 | M |
| E09-S03 | Role Management & Custom Claims | P2 | S |
| E09-S05 | Multi-Email Login Resolution | P1 | M |

**Sprint goal checkpoints**: By end of Sprint 1, an admin can log in, see the dashboard, create a team member, create a client, and log in as that client to see an empty task list.

---

### Sprint 2 — Core Workflow Engine + Task Creation (weeks 3–4)

**Goal**: The Company Incorporation workflow machine is live; tasks can be created and transition through steps; the team member queue works.

| Story | Title | Priority | Complexity |
|---|---|---|---|
| E02-S01 | XState Machine — Company Incorporation | P1 | XL |
| E02-S02 | Backend Transition Endpoint | P1 | L |
| E02-S03 | Task Creation Endpoint (Config Layer Merge) | P1 | L |
| E02-S04 | Conditional Branching & Resubmission Loop | P2 | M |
| E03-S01 | Team Member Step Queue | P1 | M |
| E03-S02 | Step Execution (Complete, Query, Reassign) | P1 | L |
| E03-S03 | Admin/Manager Task Creation UI | P1 | M |
| E03-S04 | Task Approval Workflow | P1 | M |
| E10-S01 | Workflow Settings Screen | P1 | M |
| E10-S02 | Config Sync Warning | P1 | S |

**Sprint goal checkpoints**: By end of Sprint 2, an admin can create a Company Incorporation task for a client, the team member queue shows the task, and a team member can mark step 3 (work assignment) complete — causing step 4 to become active.

---

### Sprint 3 — Client View + Document Cycle + Payments (weeks 5–6)

**Goal**: Clients can track their tasks end-to-end; documents can be uploaded, reviewed, and approved; payments are recorded and gates enforced.

| Story | Title | Priority | Complexity |
|---|---|---|---|
| E04-S01 | Client Task List | P1 | M |
| E04-S02 | Task Detail — Steps Tab | P1 | M |
| E04-S03 | Task Detail — Documents Tab | P1 | M |
| E04-S04 | Task Detail — Payments Tab | P1 | M |
| E05-S01 | Document Upload (Signed URL Flow) | P2 | L |
| E05-S02 | Document Review (Approve/Reject) | P2 | M |
| E05-S03 | Document Re-upload After Rejection | P2 | S |
| E06-S01 | Record Payment Form | P2 | M |
| E06-S02 | Payment Gate Enforcement & Admin Override | P2 | M |
| E06-S03 | Payment History View | P2 | S |
| E07-S01 | In-App Notification System | P2 | M |
| E07-S02 | Email Automation (Transactional) | P2 | L |

**Sprint goal checkpoints**: By end of Sprint 3, a client can log in, view their task at step 9 ("Send name draft to client"), upload a document, see it rejected with a remark, re-upload, see it approved, and see their payment history including a blinking gate on step 28.

---

### Sprint 4 — Reports + Notifications Polish + Config + QA (weeks 7–8)

**Goal**: Admin has full reporting visibility; all Phase 1 P3 stories are implemented; regression testing and production hardening.

| Story | Title | Priority | Complexity |
|---|---|---|---|
| E08-S01 | Report Shell + All Tasks, Completed, Pending | P2 | L |
| E03-S05 | Urgent Task Flagging | P3 | S |
| E08-S05 | Master Sheet & CSV Export | P2 | M |
| Phase 1 E2E regression | All P1 user flows tested end-to-end | — | — |
| Performance hardening | Task list < 2s; step transitions < 1s; Firestore indexes | — | M |
| Security audit | OWASP Top 10 check; signed URL TTL; Firestore rules review | — | M |
| Deployment | Firebase Hosting target `portal`; Cloud Run deploy; env config | — | M |

**Sprint goal checkpoints**: By end of Sprint 4, the full Company Incorporation workflow can be run end-to-end in staging; admin can view all-tasks and master-sheet reports; the portal is deployed to `portal.legalterminus.com`.

---

## Tech Debt & Hardening Backlog (Deferred — address after feature implementation)

These are non-feature engineering tasks captured during development. **Scheduled to be worked AFTER core feature implementation is complete** (per direction 2026-06-13).

### TD-01 — Firestore Indexing & Query Performance Optimization [Deferred]

**Priority**: P2 | **Complexity**: M | **Raised**: 2026-06-13

**Rationale**: The backend logs Firestore index warnings during development (composite-index-required / missing-index notices on report and list queries). Several report and list endpoints currently fetch whole collections and filter/sort in memory (e.g. `getContactLeadsReport` reads all `contactLeads` + all `users`; `listUsers` reads `users` and sorts in memory). This is acceptable at current data volume but will not scale.

**Acceptance Criteria**:
- Audit all Firestore queries across `backend/src/controllers/*` for: (a) missing composite indexes (capture the exact warnings), (b) full-collection reads that should be server-side filtered, (c) N+1 patterns.
- Add all required composite indexes to `firestore.indexes.json` (align with `architecture.md` §5.2 Indexing Strategy table); deploy via `firebase deploy --only firestore:indexes`.
  - **Known needed index (2026-06-13):** `users` collection `role ASC, createdAt DESC` — the role-filtered Users list currently sorts in memory specifically to avoid this missing composite index (it 500'd with `FAILED_PRECONDITION`). Once the index exists, move `listUsers` role-filter ordering back to Firestore.
- Replace in-memory filter/sort with indexed Firestore queries where data volume warrants it.
- For enrichment joins (leads↔users), evaluate denormalisation or a cached lookup vs. full-collection scan.
- Document final index set and any deliberate in-memory-by-design choices in `architecture.md` §5.2.
- No Firestore index warnings in backend logs for normal portal usage.

**Files likely touched**:
- `firestore.indexes.json`
- `backend/src/controllers/reports.controller.js`, `leads.controller.js`, `portalUsers.controller.js`
- `architecture.md` §5.2

---

### TD-02 — Backend Authorization Audit (all routes) [Deferred]

**Priority**: P1 (security) | **Complexity**: M | **Raised**: 2026-06-13

**Rationale**: During the user-API consolidation we found `/api/clients` and `/api/team-members` had **no auth middleware at all** (anyone could create/delete users). They're now fixed/removed, but the discovery means other route files may have the same gap. Every route that reads or mutates portal data must enforce `verifyToken` + an appropriate `requireRole`.

**Acceptance Criteria**:
- Audit every router in `backend/src/routes/*` — confirm each portal-data route has `verifyToken` and a correct `requireRole` per BMAD role matrix (architecture §3.x tables).
- Verify no authorization check anywhere reads role from request body/query/headers (must use `req.user.role` from the verified token only). (Confirmed clean for user routes 2026-06-13; extend to tasks/payments/notifications/workflows/contact.)
- Confirm public endpoints (e.g. `POST /api/contact` from the marketing site, `GET /api/auth/firebase-config`) are intentionally public and documented as such.
- Document the per-route auth matrix in `architecture.md`.

---

### TD-03 — Role Escalation Guard Tests [Deferred]

**Priority**: P2 (security) | **Complexity**: S | **Raised**: 2026-06-13

**Rationale**: The privilege-escalation guards (`canAssignRole` / `assignableRolesFor` in `backend/src/config/roles.js` and `Portal/src/lib/roles.ts`) prevent a manager from minting an admin/manager account. These are security-critical and currently have no automated coverage (no test framework is set up in the backend).

**Acceptance Criteria**:
- Establish a backend test setup (built-in `node:test`, or vitest/supertest — decide during the broader test-infra task).
- Unit-test `canAssignRole`/`assignableRolesFor`: manager → cannot assign admin/manager, can assign team_member/client; admin → any role.
- API-level: `POST /api/portal/users {role:'admin'}` as manager → 403; `PATCH /api/portal/users/:uid {role:'admin'}` as manager → 403; role field silently dropped for non-privileged edits.

---

### TD-04 — CORS Allowed-Origins Hardening [Critical]

**Priority**: P0 (security) | **Complexity**: S | **Raised**: 2026-06-13

**Rationale**: The CORS `allowedOrigins` list in `backend/src/server.js` uses unanchored / overly-broad regular expressions, so origins outside our control are accepted:
- `/legalterminus\.com$/` matches attacker-controlled domains like `https://evil-legalterminus.com` and `https://notlegalterminus.com` (no `.`/start-of-host boundary before `legalterminus`).
- `/\.firebaseapp\.com$/` and `/\.web\.app$/` match **any** project on those shared Firebase/Google hosting domains, not just ours.

Combined with `credentials: true`, a malicious origin that matches these patterns can make authenticated cross-origin requests with the user's credentials. This is a genuine cross-origin attack surface and should be treated as critical.

**Acceptance Criteria**:
- Anchor the primary domain to a host boundary, e.g. `/(^|\.)legalterminus\.com$/`, so only `legalterminus.com` and its subdomains match.
- Replace the broad `.firebaseapp.com` / `.web.app` patterns with our exact project hostnames (e.g. `https://<project-id>.web.app`, `https://<project-id>.firebaseapp.com`).
- Keep `localhost` / Capacitor origins only for non-production environments; gate them behind `NODE_ENV !== 'production'`.
- Add a regression note/test asserting `evil-legalterminus.com` and an unrelated `*.web.app` are rejected.

---

### TD-05 — Server-Side Price Catalog & Payment Amount Validation [Critical]

**Priority**: P0 (security/financial) | **Complexity**: L | **Raised**: 2026-06-13

**Rationale**: `POST /api/payment/initiate` trusts the client-supplied `amount` and signs it straight into the PayU request hash, so a user can pay an arbitrary amount (e.g. ₹1) for any plan. The proper fix is a server-authoritative price catalog: the backend looks up the price for `(source, planName)` and ignores the client `amount`.

This was **partially mitigated** on 2026-06-13 (auth + userId binding — see below), which closes pay-as-another-user and entitlement spoofing, but **NOT** amount tampering. Amount tampering remains open until this catalog exists.

**Blocker discovered**: prices are currently defined inline across ~71 frontend plan components, keyed by a `source` prop. Auditing them surfaced data-integrity problems that must be resolved before a catalog can be trusted:
- **Duplicate `source` keys with conflicting prices** — the same `source` maps to different plan sets/prices in two components, e.g. `trademark-application` (`TmarkPlans`: 1499/3499/7999 vs `TMApplicaPlanandPricing`: **1**/7499/24499), `professional-tax`, `dissolve-llp`, `trademark-renewal`, `trademark-hearing`, `trademark-opposition`, `proprietorship-to-opc`.
- **Suspicious values** — `TMApplicaPlanandPricing` has a plan priced at `₹1` (likely a test value left in prod).
- **`source` defined in a parent (breadcrumb) component, prices in a sibling** for: `proprietorship-to-company`, `director-partner`, `gst-returns`, `pf-registration`, `society-registration`, `trust-registration`.

**Acceptance Criteria**:
- Reconcile duplicate `source` keys to a single canonical plan set + price each (product decision required).
- Model the catalog in Firestore (extend `serviceCategories`, or a new `plans` collection) keyed by `source` → `{ planName → { price, label } }`.
- `/initiate` looks up price server-side by `(source, planName)`; reject if not found; ignore client `amount`.
- On the PayU callback, cross-check the verified `amount`/`productinfo` against the looked-up plan before granting entitlement.
- Migrate frontend plan components to read prices from the catalog API (price field only — no other content changes) so displayed and validated prices cannot diverge.

**Done so far (2026-06-13, partial)**:
- `/api/payment/initiate` now requires `verifyToken`; `userId` is derived from `req.user.uid`, not the request body.
- The PayU callback (`/redirect`) credits the hash-protected `udf1` (userId), `udf2` (planName) and `amount` from the verified PayU body rather than the unsigned query string.
- Frontend `ProCheckoutModal` sends the Firebase ID token and no longer sends `userId`.

---

### TD-06 — Sensitive PII Encryption / Masking (Aadhaar, PAN, GST) [Critical]

**Priority**: P0 (privacy/compliance) | **Complexity**: L | **Raised**: 2026-06-13

**Rationale**: User documents store `aadhaarNumber`, `panNumber`, and `gstNumber` as plaintext in the `users` Firestore collection (`portalUsers.controller.js`). Aadhaar in particular is sensitive personal data under India's DPDP Act; storing it unencrypted, queryable, and readable by every admin/manager is a compliance liability and would fail a privacy review.

**Acceptance Criteria**:
- Confirm each field is actually required; drop any that aren't (data minimization).
- Encrypt sensitive identifiers at rest with a KMS-managed key (Google Cloud KMS), or tokenize them; never store raw Aadhaar in a queryable field.
- Mask on read by default (e.g. `XXXX-XXXX-1234`); expose the full value only to a narrowly-scoped role and log every access (audit trail).
- Ensure the values are never written to logs (the structured logger already redacts common secret keys — extend the redact list to these fields).
- Document the data-handling policy in `architecture.md`.

---

### TD-07 — User-Delete Related-Data Cascade [Deferred]

**Priority**: P2 | **Complexity**: M | **Raised**: 2026-06-13

**Rationale**: Deleting a user (`DELETE /api/portal/users/:uid`) currently cleans up the user doc, the `users/{uid}/payments` subcollection, and the Auth account, and **blocks** the delete (`409`) if the user still has tasks (`clientUid` or `assignedTo`). The block is the safe interim choice, but it means an admin cannot remove a user with any task history without manual reassignment/closure, and other references aren't considered. A fuller policy is needed.

**Acceptance Criteria**:
- Decide and document the policy per reference type: tasks (block vs. reassign vs. soft-delete), task subcollections (steps/documents/payments), notifications, and any audit trail.
- Consider **soft-delete** (status = `deleted`/`deactivated`) instead of hard delete, so history is preserved and reports don't show ghosts — likely the better default for a compliance-sensitive app.
- If hard delete is kept, implement a transactional cascade (or a background cleanup job) so a partial failure can't orphan related data.
- Leads enrichment (`registeredUid`) re-derives at read time, so it needs no cleanup — confirm this stays true.
- Add tests for: delete blocked by tasks (409), payments subcollection removed, Auth-missing tolerated.

**Files likely touched**:
- `backend/src/controllers/portalUsers.controller.js` (`removeUser`), `backend/src/services/userService.js` (`deleteUser`)

---

### TD-08 — `steps` Collection-Group Index for Team-Member Routing [Deferred]

**Priority**: P2 | **Complexity**: S | **Raised**: 2026-06-14

**Rationale**: Team-member work routing (`listTasks`, `listMySteps`) resolves "matters where a step is assigned to me" via `db.collectionGroup('steps').where('assignedTo','==',uid)` (in `taskIdsWithStepAssignedTo`). This needs a **collection-group** index on `steps.assignedTo`, added to `firestore.indexes.json` (2026-06-14) but **not yet deployed**. Until deployed, the helper **degrades gracefully** (try/catch → logs a warning, returns empty), so team members still see matters assigned to them at the task level, but **step-only delegations won't surface**. Step-level assignment to a member whose matter isn't task-assigned silently won't route until the index is live.

**Acceptance Criteria**:
- Deploy the `steps` collection-group index (`assignedTo ASC, __name__ ASC`) via `npm run db:deploy-indexes` (needs Firebase CLI auth — user-run or CI token).
- Verify a team member with only a *step* (not matter) assigned to them sees that matter in both `/tasks` and `/my-tasks`.
- Confirm no `FAILED_PRECONDITION` warnings from `taskIdsWithStepAssignedTo` in backend logs.

**Files**: `firestore.indexes.json` (index added), `backend/src/controllers/tasks.controller.js` (`taskIdsWithStepAssignedTo`).

---

### TD-09 — Team-Member Task List: In-Memory Merge & Missing Pagination [Deferred]

**Priority**: P3 | **Complexity**: M | **Raised**: 2026-06-14

**Rationale**: A team member's visible set is `matters task-assigned to them ∪ matters where a step is assigned to them`. Firestore can't OR a task-doc field with a subcollection field in one query, so `listTasks`/`listMySteps` **fetch both sources, merge, filter and sort in memory** for `role === 'team_member'`. Consequences: (a) the team-member `/tasks` response returns **all** their matters in one page with `nextCursor: null` — cursor pagination doesn't apply to that branch; (b) per-matter active-step reads in `listMySteps` are an N-read fan-out. Acceptable at firm scale; won't scale to thousands of matters.

**Acceptance Criteria**:
- Decide a scalable model: e.g. **denormalise** a per-matter `assigneeUids` array (task owner + any step assignees) so a single `array-contains` query serves the whole team-member view with native pagination; OR a maintained `myWork/{uid}` index doc updated on assignment.
- Restore cursor pagination for the team-member list once the query is single-source.
- Bound or batch the active-step fan-out in `listMySteps`.

**Files**: `backend/src/controllers/tasks.controller.js` (`listTasks`, `listMySteps`, assignment writes in `patchTask`/`patchStep`).

---

## Phase 2 Stories (Out of Sprint 1–4 Scope)

The following stories are tagged `[Phase 2]` and are scoped for the next planning cycle after the web app is stable:

| Story | Title | Epic |
|---|---|---|
| E04-S06 | Client Approval/Correction Flow | E-04 |
| E05-S04 | Document Expiry & Auto-Deletion | E-05 |
| E06-S04 | Payment Reminder Automation | E-06 |
| E07-S03 | Email Delivery Failure Alerts | E-07 |
| E07-S04 | Email Template Management | E-07 |
| E07-S05 | Admin Broadcast Notifications | E-07 |
| E08-S02 | Workload, Delay & Escalation Reports | E-08 |
| E08-S03 | Payment Collection Report | E-08 |
| E08-S04 | Service, Client, Login Mapping & Storage Reports | E-08 |
| E08-S05 | Master Sheet & CSV Export | E-08 |
| E09-S04 | Bulk Step Reassignment | E-09 |
| Capacitor wrapper | Phase 2 mobile packaging | — |
| Trademark workflow | XState config for Trademark Registration | — |
| GST workflow | XState config for GST Registration | — |
| UDYAM workflow | XState config for UDYAM Registration | — |

---

## APPENDIX B — Change Log: GitHub-issue fixes (2026-06-27)

### Hosting and image retention (2026-10-31)
- Firebase Hosting now keeps the last 5 versions per site, and Artifact Registry keeps
  the last 5 builds per image and deletes anything else older than 15 days. Both are
  console settings, recorded in `docs/delivery.md`.
- QA backend images moved from `backend` to `backend-qa`, so QA builds no longer use up
  production's places in the count.

### Editable email templates + per-matter org (2026-07-17, #104 #107 #108 #109)
- **New admin Settings section.** Added a `Settings` sidebar entry (admin-only) →
  **Email Templates** page (`Portal/src/pages/settings/EmailTemplatesPage.tsx`).
  Backed by a new `settings/emailTemplates` Firestore doc +
  `GET/PUT /api/settings/email-templates` (admin). A
  `emailTemplates.service.js` holds built-in DEFAULTS + a `renderTemplate(key,vars)`
  helper doing `{{placeholder}}` substitution; overrides merge over defaults, so
  emails always have copy even before anyone edits. `sendTemplatedEmail()` added to
  the email service (renders via the branded template, threads matter emails).
- **#104 (revised) — Per-matter organisation.** The org used in email subjects now
  comes from the MATTER, not the client profile (a client can have several orgs).
  Added a **required Organisation field to Create Matter** (prefilled from the
  client's profile, editable), stored as `task.organisation`, and used by the
  notification email subject (falls back to client profile for pre-existing
  matters). `taskCreateSchema` accepts `organisation`.
- **#107 — Welcome email.** A new CLIENT user triggers a one-time `client_welcome`
  templated email (fire-and-forget in `userService.upsertUser`).
- **#108 — Matter-created email.** Creating a matter sends the client a
  `matter_created` templated email (subject carries org | service | #id).
- **#109 — Internal templates.** The `approval_needed` ("Matter awaiting your
  approval") and `step_assigned` ("New step assigned to you") internal
  notifications now render from the editable templates too, editable in the same
  Settings page.
- e2e: `email-templates.spec.ts` (matter stores org; template store admin-only +
  round-trips + reset; Settings page loads for admin, blocked for client).

### Step config + client-facing emails (2026-07-12, #103–#106)
- **#103 — Separate Internal / Client step names.** New `step.clientTitle` on the
  definition. The client sees `clientTitle` (falling back to the internal `title`)
  everywhere — matter step list, hero, diagram — via the definition + task
  projections (`projectDefinitionForClient`, `projectTaskForClient`), and it's
  stamped onto the task step at creation. Editor gains a "Client step name" field
  under the (now explicitly labelled "Internal") step name. The existing
  Internal/Client status+notes block is KEPT (least-destructive, per decision).
- **#104 — Email subject names the organisation.** `matterSubject` now includes the
  client's `organisation` when known:
  `[Legal Terminus] ABC Technologies Pvt. Ltd. | Company Incorporation (#9Dr8eq)`.
  Resolved from the matter's client user in the email dispatch path. Gmail
  threading is unaffected — it keys on the stable `References` header (`#98`), not
  the subject, so a changing org string doesn't split the thread.
- **#105 — Read-only info box for client approvals.** On a client-approval step, a
  boxed "Shared by our team" note renders above Approve / Request Changes, showing
  the LATEST internal-team comment targeting that step (per-matter, dynamic) with
  author + relative time. Sourced from the matter's activity feed (staff comments
  reach the client via the client-safe event projection). Hidden until the team
  leaves something.
- **#106 — Editable client email per step.** New `step.clientPromptTitle` /
  `clientPromptMessage`. When a client-owned step becomes the client's turn,
  `transitionTask` uses these as the notification/email title+body instead of the
  generic auto-generated text; blank falls back to the old copy. Editor exposes
  the two fields on client steps only.
- e2e: `step-config.spec.ts` (client sees clientTitle; approval info box shows the
  team's latest comment), `admin-approval.spec.ts` unaffected.

## APPENDIX B — Change Log: GitHub-issue fixes (2026-06-27)

Code changes shipped today in response to GitHub issues. These refine/extend the
epics above; the workflow-shape changes are data edits to
`shared/workflows/companyIncorporation.definition.js` (re-seeded; now **40 steps**),
not new engine code.

### iOS app and the Android app brought in line — #268, #267 (2026-11-11) 🔄 On branch `feat/ios-app`, not merged

E-29's code side, built in one branch: the iOS platform (S02), the app origin on the API (S03),
Google + Apple sign-in set-up (S04, S11), the files audit (S05), the shell (S06), per-environment
emailed links (S07), account deletion (S08), the guard and the Android job (S09). The owner's
instruction of 2026-11-11 — **both apps on QA first, one build-time switch** — is decision D7:
`LT_APP_ENV` / `MobileApp/environments.json`; a QA build is "Legal Terminus QA",
`com.legalterminus.app.qa`. Per-story detail, risks and open items: E-29 → "Implementation
record". Owner steps: `docs/mobile-release.md` → "Owner checklist".

Verified on the developer Mac (Xcode 26.1.1, Node 26, JDK 21), 2026-11-11:
- backend `npm test`: 460 + new tests pass (CORS near-misses, deletion schema / roles / service);
- Portal `npm run build` passes, the web `index.html` has no `viewport-fit`; Portal `npm test`
  (new, plain Node) passes; `MobileApp` `npm test` (switch, guard fixtures, app-link files) passes;
- `npm run sync:ios` (QA) → clean QA bundle → `xcodebuild -sdk iphonesimulator
  CODE_SIGNING_ALLOWED=NO` **BUILD SUCCEEDED**; the app is `com.legalterminus.app.qa`,
  "Legal Terminus QA", 1.0.0 (1);
- a production bundle built here passes `check-bundle production` and fails `check-bundle qa`;
- Android (QA switch): `./gradlew assembleDebug` and the minified `assembleRelease` (debug key, no
  `key.properties` here) both build; the APK is `com.legalterminus.app.qa`, label "Legal Terminus
  QA", App Link host `legal-terminus-qa.web.app`, `mapping.txt` produced. R8 first failed on the
  sign-in plugin's unused Facebook handler — fixed with `-dontwarn com.facebook.**`. Gradle refuses
  `-PappEnv=production` on a QA-synced bundle, as designed. The synced assets pass `check-bundle qa`;
- iOS simulator (iPhone 17 Pro, iOS 26.1): the QA build installs as "Legal Terminus QA" with the LT
  icon, shows the LT splash, then the Portal's sign-in page with Google and **Sign in with Apple**,
  laid out clear of the Dynamic Island. Signing in was not attempted: QA's API does not allow
  `capacitor://localhost` until this branch is merged and deployed (E29-S03's expected failure);
- Not run: Playwright (the shared ports 5001/5173 belonged to another session's run), any device
  test, the pipeline job.

### Node.js 26 everywhere and the critical/high npm findings — #218 (2026-10-30) ✅ Released in v1.6.0-lt.9

`npm audit` on 30 Oct reported 2 critical and 28 high findings across the four
packages, and local development ran a different Node.js from production.

**`npm audit` before → after** (critical / high / moderate / low):

| Area | Before | After |
|---|---|---|
| Repo root (dev tooling) | 1 / 0 / 0 / 0 (stale local lockfile) | 0 / 0 / 0 / 0 |
| `backend` | 0 / 7 / 11 / 1 | 0 / 0 / 8 / 0 |
| `Portal` | 0 / 7 / 0 / 0 | 0 / 0 / 0 / 0 |
| `Frontend` (website) | 1 / 14 / 3 / 1 | 0 / 0 / 0 / 0 |

**Versions changed**

- **Node.js** — `node:26-alpine` digest in `Dockerfile` and `Portal.Dockerfile`:
  26.11.1 (`sha256:143494b1…`) → **26.13.0** (`sha256:c6ad9e9c…`). New `.nvmrc`
  (`26`) at the root; `"engines": { "node": ">=26" }` in all four `package.json`
  (warning only — `engine-strict` is not set). CI already used `node-version: '26'`.
- **backend** — `nodemailer` 9.1.1 → **10.3.1** (major; only breaking change is
  Node ≥ 20); `sharp` 0.34.5 → **0.35.5** (major; libvips 1.3.4); `xlsx` npm 0.18.5
  → **SheetJS CDN 0.20.3**; `npm audit fix`: `multer` 2.4.0 → 2.5.0, `zod` 4.6.5 →
  4.6.7, `body-parser` → 2.4.0, `node-forge` → 1.4.2.
- **Portal** — `xlsx` npm 0.18.5 → **SheetJS CDN 0.20.3**; `firebase` stays 12.19.0
  (already the latest 12.x) with an override `@grpc/grpc-js` 1.9.16 → **1.14.7**;
  `npm audit fix`: `re2js` → 2.9.1, `zod` → 4.6.7.
- **Frontend** — `firebase` 12.14.0 → **12.19.0** (+ the same grpc-js override);
  `npm audit fix` within existing ranges: `vite` 7.3.5 → 7.3.7, `react-router-dom`
  7.12.0 → 7.18.5, `websocket-driver` (critical), `brace-expansion`, `browserslist`,
  `js-yaml`, `nanoid`, `postcss`, `source-map-js`, `zod`. No major upgrade needed.
- **Root** — override `shell-quote` ^1.12.0 (the root lockfile is gitignored, so a
  fresh install was already clean; the override fixes existing checkouts).

**Decisions**

- npm's suggested fix for the firebase/grpc finding (`firebase@9.14.0`) is a
  downgrade and was **not** applied. `@firebase/firestore` pins
  `@grpc/grpc-js ~1.9.0` even in firebase 13.1.0, so the fix is an npm `overrides`
  entry in Portal and Frontend. grpc-js is used only by Firestore's Node entry —
  the browser bundles contain none of it.
- SheetJS is no longer published to npm; the dependency is the CDN tarball URL, so
  the import name `xlsx` is unchanged. Upgrades are manual (see architecture.md).

**Verified:** backend `npm test` 319/319 after every step; nodemailer stream-transport
smoke test (cc, replyTo, references/inReplyTo, messageId); sharp before/after smoke
test with identical output (logo re-encode and blog upload paths); xlsx 0.18.5 vs
0.20.3 side-by-side read/write; the Firestore Node entry opening a gRPC stream on
grpc-js 1.14.7; Portal `tsc -b`, `eslint src` (0 errors), `vite build`; website
`vite build` with and without `VITE_THEME_C=true`.

**Remaining / open**

- **backend: 8 moderate** — `uuid` < 11.1.1 inside `firebase-admin` 12 (via
  `@google-cloud/firestore`, `@google-cloud/storage`, `google-gax`, `gaxios`,
  `teeny-request`, `retry-request`). Fix is `firebase-admin` 14 (a major), out of
  scope for this critical/high pass. Not reachable: the bug needs a caller-supplied
  buffer to uuid v3/v5/v6; these libraries only call v4.
- The full Playwright suite on the new image, and a QA deploy, are still to run.
- The Docker images were not built locally (no Docker daemon); CI builds them.

### Client Database as its own screen — #205 (2026-10-29) ✅ Built (branch `feat/205-client-database`)

The firm rejected the first delivery (`d87ae2b2`, the contact record on the Clients
page) on 6 Oct: the Client Database is a **separate screen**, the client form stays
exactly as it is, and editing happens only in the database. Supersedes the
"Reports → Client Database links to `/clients`" part of the earlier #205 entry; the
client-form fields and the Clients page download from `d87ae2b2` are untouched.

- **Reports → Client Database** opens `/reports/client-database` (admin, manager).
  Nine fields: Client Name, Contact Person Name, Contact Person Designation, Contact
  Number, Alternative Number, Email ID, Alternative Email, Business Address, Client
  Since. **Client Name** is the primary filter — picking a client shows that client's
  record as a labelled card; with none picked, every client is listed (searchable by
  name, organisation, phone or email; 50 per page). A card per client on phones, a
  grid row on wide screens. **Download Excel** saves the nine columns.
- **Edit in place.** Edit turns the row (or the card) into a form on the same
  screen; Save updates the one record. Designation is the fixed list Owner /
  Director / Accountant / Manager.
- **Its own values.** Saved in `clientDatabase/{clientUid}` (with `updatedAt`,
  `updatedBy`), never on the `users` doc, so the database cannot change a client's
  profile or login email. Each field shows the saved value when there is one, else
  the profile's: organisation (else business name, else the person) → Client Name;
  Full Name → Contact Person; `contactDesignation`, `phone`, `altPhone`, primary
  `email`; the other `emailIds` → Alternative Email; address + state → Business
  Address; `createdAt` (India date) → Client Since. A saved empty field stays empty.
- **Who has a row:** every primary, active client — an additional login (#166,
  `primaryClientUid`) and a deactivated client do not. Deleting a client deletes
  its record.
- **API:** `GET /api/client-database` (`search`, `limit` ≤100, `cursor`),
  `GET /api/client-database/names`, `GET` / `PUT /api/client-database/:clientUid`
  (Zod `.strict()`); all `verifyToken` + `requireRole('admin','manager')`.
- **Tests:** unit `clientDatabase.test.js` (11); e2e `Portal/e2e/client-database.spec.ts`
  (7). The old #205/#206 spec moved to `client-group-fees.spec.ts`, its Reports-link
  test now checks the Clients page download directly.

### Images in step comments and the Discussion — #122 follow-up (2026-10-29) ✅ Released in v1.6.0-lt.9

The firm reopened #122: screenshots must go into the step comment box and the
Discussion, by paste or by an "Upload image" button. Inline base64 was rejected in
July (1 MB Firestore document limit, oversized emails, no auth on a plain `<img>`),
so an image is **uploaded to the matter and referenced**, never embedded.

- **Upload** — `POST /api/tasks/:taskId/comment-images` (multipart field `image`;
  JPEG/PNG/WebP, 5 MB; the real type is read from the bytes). Staff on any matter, a
  client on a matter they can see; a professional is view-only. Bytes at
  `tasks/{taskId}/comment-images/{imageId}.{ext}`, record at
  `tasks/{taskId}/commentImages/{imageId}` (`clientVisible: false`).
- **Reference** — the comment carries `<img data-lt-image="{id}" alt>` and nothing
  else; the sanitiser removes any `<img>` with a `src` or a malformed id. On save,
  references to another matter's images (or, for a client author, to images they
  cannot see) are dropped; a comment, note or message shared with the client marks
  its images `clientVisible`.
- **View** — `GET /api/tasks/:taskId/comment-images/:imageId` streams the bytes
  (`private, no-store`). A client sees their own uploads and shared images; any
  other image is a 404. `RichText` fetches each with the session token and shows an
  object URL; click opens it full size; failure shows "Image unavailable".
- **Editor** — paste a screenshot, drop a file, or "Upload image" (toolbar). Copying
  cells from Excel/Word still pastes the table (the clipboard's picture of the
  selection is ignored when real HTML text is present). Up to 20 images per comment;
  images are not words.
- **Emails and notifications** show `[image]`, never the image or a link.
- **Tests:** `backend/src/__tests__/commentImages.test.js` (sanitiser, id binding,
  access rules); `Portal/e2e/comment-images.spec.ts` (8).
- **Deleting a matter** removes its image records and bytes with everything else.
- **Not done:** an image uploaded into a comment that is then abandoned stays in
  the bucket (readable by staff and its uploader only); no thumbnails or resizing;
  images are not part of the Documents tab or its approval cycle.

### Employee Performance report — #216 (2026-10-29) ✅ Built (branch `feat/216-performance-report`)

The #84 Team Performance table (assigned / completed / pending / delayed per
person, from matter-level fields, reading every user and every matter) is replaced
by one **Employee Performance** page at the same route, `/reports/team-performance`
(admin, manager). Pick a team member or *All team*, and a period: today, this week,
this month or custom dates. Seven views, each computed on the server from the
step records and the matter activity log:

1. **Work summary** — assigned, completed, pending (in progress + not started),
   started and completed in the period, carried forward.
2. **Time on tasks** — elapsed time from a task starting to its completion, per
   task, with average and total. **Not working hours**: the portal has no time
   tracking (no start/stop, no work sessions), and the page says so. Recorded
   working hours need a time-tracking feature; none was built.
3. **Completion & pending** — assigned, completed, in progress, not started,
   overdue, awaiting approval, completion %.
4. **Activity & work history** — per task: assigned (latest reassignment, else when
   the matter opened), started, completed, last comment; then the activity log
   (completions, corrections, approvals, comments), newest first, paginated.
5. **Deadlines & delay** — completed on time / late, overdue now, average delay
   (late tasks only). There is no "reason for delay" field; the comment recorded
   when a late task was completed is shown, labelled as that.
6. **Productivity trend** — completions and on-time % per day / week / month, and
   this period against the equal period before it.
7. **Quality & approval** — first-time right (no correction, change request,
   rejection or reopening ever recorded on the task), returned for corrections
   (with counts), and work waiting on an admin or client approval.

The whole-team view adds an overview table (assigned, completed, in progress,
overdue, on-time %, average delay, returned, first-time right) to spot uneven
workload, exportable to Excel; a person's view exports their task list.

- **Data access:** collection-group queries on `steps` by assignee and
  `completedAt` / `status`, and on `events` by `byUid` / `at`; seven new indexes in
  `firestore.indexes.json` (five composite, three field overrides — deploy them
  before using the report). Details in architecture.md, *Employee Performance report*.
- **Files:** `backend/src/services/teamPerformance.service.js` (pure),
  `backend/src/controllers/teamPerformance.controller.js`,
  `backend/src/schemas/report.schema.js`, `Portal/src/pages/reports/TeamPerformanceReport.tsx`,
  `Portal/src/lib/performancePeriod.ts`.
- **Tests:** `backend/src/__tests__/teamPerformance.test.js` (32);
  `Portal/e2e/employee-performance.spec.ts` (a throwaway person and workflow, known
  numbers, role access); `reports-84.spec.ts` updated for the new shape.
- **Not built / limits:** working hours and work sessions (needs time tracking); a
  delay-reason field; figures follow a task's CURRENT assignee, so a task reassigned
  away leaves the previous person's figures; elapsed time after a correction is the
  last round only; in the whole-team view "not started" is per person only.

### Trademark Reports on a shared worksheet engine — #210 (2026-10-29) ✅ Released in v1.6.0-lt.9

On branch `feat/210-217-worksheets`, not yet on `main`. Story E18-S08.

- **One engine for #210 and #217.** A *book* holds records and the catalogue of
  their fields; a *sheet* is one view of a book (which fields, in which order,
  under which heading); a *module* is the page with the dropdown. The five
  trademark reports share ONE book, so a trademark is one record (`worksheetRecords`,
  membership in `sheets[]`), as the firm chose on 29 Oct. Definitions are data
  (`backend/src/config/worksheetDefinitions.js`); the rules are pure and unit-tested
  (`services/worksheetEngine.service.js`, `__tests__/worksheetEngine.test.js`, 29 tests).
- **Columns removed at the firm's request:** Register TM — COLUMN 1, COLUMN 2, %;
  TM Assignment — COLUMN 1, COLUMN 2, NETSTAT SEI and the empty last column.
- **Mapped as one field (our reading of the issue, to confirm with the firm):**
  "Date of Filing / … TM / … TMA"; "Date of User Affidavit / Date of User";
  "Application Filed By / Applicant" (Opposition Raised); "Opposition No. / Num /
  Number"; "Before Opposition / Before Opposition Hearing"; "Examination Report /
  Repo"; "Opposition Hearing / … Yes/No". **Kept separate**: Rule 45/46/47
  *submitted* vs *received* (they mean opposite things in Raised and Received);
  "CS Received On" vs "Notice of CS Issued by the".
- **Renewal milestones** are calculated from *Date of Last Renewal / First
  Application* when it is filled, otherwise from *Registration Date* (9y, 9y6m,
  10y, 10y6m, 11y; a 29 Feb base falls on 28 Feb). Open question for the firm: the
  issue's wording "registration date or the latest renewal date, as applicable" —
  in Indian practice the term runs from the application date, which is what the
  "/ FIRST APPLICATION" column holds; confirm this order.
- "Date of User Affidavit" is text, not a date (it is often "Proposed to be used").
- **Access:** admin, manager, team member view and edit; only admin changes
  columns or deletes a record (route guards, not UI only). No per-person grant as
  in Marketing Reports — the firm asked for all three roles, and the grant table
  defaults to *no access*, which would have hidden it from team members.
- **Upload is parsed in the browser** and sent in batches of 200 rows: the server
  never parses an Excel file (the `xlsx` 0.18.5 parser has open advisories), and
  every batch stays under the API's 1 MB body limit. Up to 5,000 rows per file.
- **Not done / deferred:** the firm's real Excel files have not arrived — header
  aliases are built from the issue text and will need a pass when they do; logos
  pasted inside Excel cells are not imported; the grid loads a sheet up to 5,000
  records (in pages of 500) and filters/sorts in the browser — beyond that a
  server-side search is needed.
- **Indexes:** `worksheetRecords (sheets CONTAINS, createdAt)`,
  `worksheetRecords (book, recordKey)`, `tasks (serviceKey, createdAt desc)` — deploy
  with the release. No Firestore rule: the collections are backend-only and fall
  under the deny-all catch-all.
- **Tests:** unit as above; `Portal/e2e/trademark-reports.spec.ts` (8, not yet run).

### Company Worksheets with KYC reminders — #217 (2026-10-29) ✅ Released in v1.6.0-lt.9

Same branch; story E18-S09. Thirteen sheets on the #210 engine, each its own book.

- **Columns are PROPOSALS** — the firm gave none. Every sheet has Client, a
  company/entity name, its registration number, the relevant dates, Status (a choice
  list), a Matter link and Remarks. Per sheet:
  - *Incorporation* — Entity Type, Name Approved On, Date of Filing (SPICe+/FiLLiP),
    SRN, Date of Incorporation, CIN/LLPIN, PAN, TAN, Directors/Partners, Authorised
    and Paid-up Capital, Registered Office. Key: CIN.
  - *Auditor Master* — CIN, Auditor Name, FRN, Membership No., Auditor Email/Mobile,
    Date of Appointment, Appointed At, Term From/To (FY), ADT-1 Filed On, ADT-1 SRN. Key: CIN.
  - *KYC* — Director Name, DIN, Financial Year, KYC Form, Date of Filing, SRN,
    **Next KYC Due (filing + 3 years, calculated)**, Mobile, Email. Key: DIN + FY.
  - *Annual Filing* — CIN, Entity Type, FY, AGM Date, AOC-4/Form 8 and MGT-7/Form 11
    filed-on dates and SRNs, ADT-1 and DPT-3 filed on, Additional Fees. Key: CIN + FY.
  - *ROC Register* — CIN, Form, Purpose/Event, Event Date, Due Date, Date of Filing,
    SRN, Govt. Fees, Additional Fees. Key: SRN.
  - *Strike Off* — CIN, Form (STK-2 / LLP Form 24), Reason, Board/Special Resolution
    dates, Date of Filing, SRN, Public Notice Date, Struck Off On. Key: CIN.
  - *Auditor Registration (ADT-3)* — CIN, Auditor, FRN, Date of Resignation, Reason,
    **ADT-3 Due By (resignation + 30 days, calculated)**, ADT-3 Filed On, SRN, New
    Auditor, ADT-1 Filed On. Key: SRN.
  - *Startup Odisha* — CIN/LLPIN, Registration No., Application/Recognition dates,
    Valid Till, Sector, Incentives. Key: Registration No.
  - *Startup India* — CIN/LLPIN, Date of Incorporation, DPIIT No., Application and
    Recognition dates, **Recognition Valid Till (incorporation + 10 years)**, 80-IAC
    exemption. Key: DPIIT No.
  - *GST* — Legal/Trade Name, GSTIN, PAN, State, Registration Type, ARN,
    Application/Registration dates, Return Filing frequency, Cancellation Date,
    Mobile, Email. Key: GSTIN. (No portal passwords — deliberately.)
  - *Udyam* — Udyam No., PAN, Type of Organisation, Category, Major Activity,
    Commencement/Registration/Last Updated dates, Mobile, Email. Key: Udyam No.
  - *Professional Tax* — PAN, State, PTRC No., PTEC No., Registration Date, Return
    Frequency, Last Return Filed, Next Due Date, Enrolment Paid Till. Key: PTRC No.
  - *FSSAI* — FBO, Licence Type, Licence No., Kind of Business, Premises, Application/
    Issue dates, Valid Till, **Renewal Due By (valid till − 30 days)**, Annual Return
    (D-1) Filed On. Key: Licence No.
- **Linked services** (matter picker), from the seeded catalogue: Incorporation →
  incorporation, private-limited, public-limited-company, opc-registration,
  section8-company, llp-registration; Auditor Master and ADT-3 → add-director,
  director-partner (there is no "Director Appointment / Resignation" service key in
  the seed — confirm the live key); Strike Off → dissolve-*, windup-plc; GST →
  gst-registration, gst-returns; Udyam → udyam-registration; Professional Tax →
  professional-tax; FSSAI → food-license-fssai. KYC, Annual Filing, ROC Register and
  the two Startup sheets have none yet. An admin changes them under Edit columns.
- **KYC reminders** run like the recurring-matter sweep (#167): due-on-read, own
  lock (`system/worksheetReminderSweep`), at most every 6 hours, plus
  `POST /api/worksheets/reminders/run` for an admin. Each record stores its
  calculated due date (`reminderDue`, re-derived on every write) so the sweep reads
  only records due within 30 days or ≤ 30 days overdue; `remindersSent` makes each
  milestone fire once. A missed milestone is not sent late — only the current one.
  A newer filing for the same DIN silences the older row. Notifications go to every
  admin and manager (in-app + the usual email mirror).
- **Access, nav:** `/worksheets`, sidebar entry + dashboard tile for admin, manager,
  team member; also a tile on the Reports hub.
- **Tests:** unit (in the 29 above); `Portal/e2e/worksheets.spec.ts` (9, not yet run).

### Website Theme C, round 3 — the firm's review of 13 Oct and answers of 22 Oct (#209) (2026-10-29) ✅ Released in v1.6.0-lt.9

Part of E-25. Everything is behind `VITE_THEME_C` (QA only) except the footer typo.
With the switch off, Home and Private Limited render as before (text and screenshots
compared at 1280 and Pixel 7; the live build contains none of the new code).

- **Site-wide:** Roboto for headings and body (the firm's choice), display weight 500.
  Section headlines centred, with the label above and the short description under
  them; from 768px up a headline that would wrap is set smaller (to 22px at least)
  so it stays on one line — on phones they wrap, never overflow. Every left-aligned
  paragraph of two lines or more is justified; centred text is untouched. Header menu
  centred in the bar. Files: `theme/typography.css`, `theme/typography.js`.
- **Footer typo, live too:** "Registration Srvices" → "Registration Services" (the firm
  confirmed, 22 Oct). This changes the live site at the next release.
- **Common bottom block:** Testimonials → Our Clients → footer is one band, the same on
  Home and every service page. Service pages now show Home's five testimonials
  (auto-rotating) instead of the 15-review Google slider. Seven pages that drew their
  own testimonials and logos above the global ones (Add/Remove Director, Change
  Company Name, LLP office address, LLP objects, Wind-up PLC, Company→Company and
  LLP→LLP name change) skip theirs under Theme C — on the live site they show both,
  as before. `theme/bottom.css`, `LazyServiceFooterSections.jsx`.
- **Home:** order is … Why We Stand Out → Contact Us → Blog → Testimonials → Our
  Clients → footer. Hero headline exactly two lines (ink / green) at one fitted size,
  picture larger. "Latest News & Articles From Legal Terminus" on one line (the forced
  break is dropped under Theme C). Who We Are: the five steps as a numbered path with
  gradient discs, a connecting line, an icon per step and a hover. Our Working
  Process: the firm's four steps, word for word.
- **Testimonials rotate under "reduce motion" too.** Windows sets that preference when
  animation effects are off; the rotation used to stop entirely, which is probably
  why the firm saw no sliding.
- **Private Limited:** hero text justified; plan name, cut price, price and fees line
  centred (prices still from the catalogue: ₹5,999 / ₹8,999 / ₹13,999 / ₹24,999);
  Government Costs heading centred; Terms & Conditions heading and items centred (the
  one centred body text on the site); Types, Benefits, Steps, Documents headlines and
  sub-text centred. FAQ unchanged (the firm will send new content).
- **Interpretations:** the hero headlines stay left-aligned in their split layout (the
  firm asked for the PL hero text justified, and the Home hero is text beside a
  picture); "sub content" of Types is its headline only — the section has no
  description; About, Contact, Blog and policy pages keep their own bottoms (the block
  is for "service pages … including Home").
- **Tests:** `Frontend/tests/e2e/all-routes.spec.js` 83/83 with the switch on and
  75/75 off (incl. no sideways scroll at 390px).

### Steps deleted from a service, and "Request changes" to the same step — #215, #214 (2026-10-16) ✅ Completed

On `main` (QA). Built here and in Ambyflow (Story 42.15) together; both faults were
found on this repo's production data.

- **#215 — two steps after the final step on a completed matter.** All six Company
  Incorporation matters carry step records 49 (*Documents received from Client*) and
  50 (*Incorporation Documents Shared to client*); the service, now v383, no longer has
  them. A matter records its workflow version but **runs on the current workflow**
  (old versions are not stored). The matters reached the new final step and completed;
  the two records, never reached and invisible to the skip sweep (which works in the
  current workflow's order), stayed *Pending*. Now a record that is not in the service
  and was never started is hidden by `getTask` and deleted on the matter's next move
  (`refreshCompletedStepCount(taskRef, serviceSteps)`), so counts follow too. Records
  with history stay. **No production data was changed by hand**: completed matters are
  corrected on read, running ones on their next step.
- **#214 — "Event 'CLIENT_REJECT' is not valid in step 49".** Trademark Application
  step 49 sends *Request changes* back to itself (`CLIENT_REJECT → 49`). The transition
  handler refused any event that left the matter on the same step. It now allows one
  the step declares (`isDeclaredStay`); the comment is kept on the step and the event
  in the activity, for the client and for an admin/manager on their behalf. An
  undeclared event is still refused.
- **Tests:** `removedStepsAndStays.test.js`; `Portal/e2e/removed-steps.spec.ts` (5).
- **Not changed:** removing the step a matter is ON still leaves it there; a request
  for changes does not reset the step's due date.

### Website payments — feedback from the firm's test (#212) (2026-10-13) ✅ Released in v1.6.0-lt.8

On `main` (QA) only. Part of E-24; nothing here is in production.

- **Crossed-out prices the portal did not have.** Reported on the Private Limited
  page: the website showed a crossed-out price while Website Prices showed "None",
  and showed TWO once the firm entered one. Five live cards (`PvtltdPlanandPricing`,
  `PRFlandpricing`, `CIOplans`, `CIRplans`, `WindupPLCPP` — 16 plans) had the figure
  typed into the page's markup. The catalogue generator reads `oldPrice` from
  `DEFAULT_PLANS` only, so it never saw them; and the 2026-10-10 fix added the
  portal's `<CutPrice>` beside the typed one. Now: the figure is in `DEFAULT_PLANS`
  (so the fallback and the prerendered page are unchanged and `catalog.json` carries
  it), and the card draws `<CutPrice className=…>` only. **A cut price is never
  written into a card.**
- **The stored prices were filled once.** The seed never overwrites what the firm
  owns, so the 16 figures would have stayed "None" in the portal and vanished from
  the website. `mergeSeed` makes one exception, once per product, for the five
  products in `CUT_PRICES_FROM_PAGES`: a still-empty cut price takes the page's
  figure, and the stored product is marked `cutPricesFromPage` so a figure the firm
  later clears stays cleared. Run on `qa-data` 2026-10-13 (5 updated; the ₹8,999
  the firm had entered for Elemental was kept). **`npm run db:seed:pricing` must be
  run on the live database when E-24 is released**, or those five pages lose their
  crossed-out prices.
- **Tests:** `pricing.service.test.js` — "#212: cut prices that were typed into a
  page are filled once, and never again".
- **GST is added at payment (the firm: "website prices are exclusive of GST").**
  18% on the plan's price, to the paisa; the checkout and the result page show
  price, GST and total, and Website Orders shows the same three. The order's
  `amount` is the total charged. **Assumed, to confirm with the firm:** GST applies
  to the WHOLE plan price. Some cards say "Including gov fee"; if part of a price
  is a government fee that should not carry GST, the catalogue needs a taxable
  amount per plan, which it does not have. **Not built:** a GST invoice (the firm:
  Razorpay receipts are enough for now) and a place to change the rate.
- **Approval before a matter opens (the firm: "at least one approval from a team
  member before the matter gets created").** A paid order for a service with a
  workflow shows "Waiting for approval" under Website Orders; **Approve and open
  matter** opens it and records who approved and when. Admins, managers and team
  members can approve — so team members now see Website Orders (they did not).
  Admins and managers are notified when an order is waiting. Team members cannot
  retry a matter or check a payment with the gateway. There is no "reject": a
  payment that should not become work is refunded from the Razorpay dashboard,
  after which the order can no longer be approved.
- **Orders already paid on QA** before this change keep the matter they opened.
- **Tests:** `orders.spec.ts` rewritten for both (GST on the order and the matter;
  waiting, approving, approving twice and at once, refunded and review orders, who
  may approve; the screen as admin, team member and client); `orders.test.js`,
  `pricing.service.test.js`.
- **Still with the firm:** the product-to-service links, and the prices themselves.

### Website enquiries go to their own inbox — #20 (2026-10-13) ✅ Released in v1.6.0-lt.8

The firm added `CONTACT_LEADS_EMAIL` in the Cloud Run console and it "kept getting
removed". The production deploy passes `--set-env-vars`, which REPLACES the
service's whole environment, so every deploy removed it (today's hotfix deploy
included) and enquiries fell back to the sending address, `operations@`.
`deploy-production.yml` now sets it — `noreply@legalterminus.com`, the firm's
choice, overridable by a repository variable of the same name. **A setting the
backend needs must be in the deploy command; one added in the console lasts until
the next deploy.** No code change; takes effect at the next production backend
deploy. Enquiries were never lost: each is stored and was emailed to the fallback.

### Hotfix — Google sign-in on phones (#213), one email per event (#207) (2026-10-13) ✅ Completed

**In production.** Deployed from the branch `hotfix/213-207-sign-in-and-duplicate-emails`
(cut from `v1.6.0-lt.7`) by a manual "Deploy to Production" run, backend and Portal
only — `main` was 23 commits ahead of production and could not ship. The same #213
change is on `main`; #207 was already there (`6f7be021`).

- **#213 — "Sign-in cancelled" on a phone.** The login page signed in with Google
  by POP-UP only. In the in-app browser a link opens in from WhatsApp or Gmail a
  pop-up cannot hand its result back; Firebase reports `auth/popup-closed-by-user`
  and the page said the user had cancelled. Now (`Portal/src/lib/googleSignIn.ts`):
  phones sign in by redirect; desktops keep the pop-up and fall back to a redirect
  when it is blocked; an embedded webview, where Google refuses to sign in at all,
  is told to open the page in Chrome or Safari. Messages say what happened and the
  Firebase code is logged to the console.
- **The auth domain is the Portal's own host.** A redirect only comes back signed in
  when the handler (`/__/auth/handler`) is on the same site as the page. Both deploy
  workflows read one repository secret that held the `firebaseapp.com` domain; the
  Portal build now gets `legalterminus.com` (production) and
  `legal-terminus-qa.web.app` (QA), written in the workflow — the value is public.
  **A new host needs:** its `/__/auth/handler` URL as a redirect URI on the Google
  OAuth web client, and the host under Firebase → Authentication → Authorised domains.
  Where the auth domain is another site (local development) sign-in stays on the pop-up.
- **#207** — see the 2026-10-08 entry below; this hotfix carried those two
  `email: false` changes, the `[email] sent` log line and the tripwire test to
  production. The claim that EVERY email arrives twice is still unexplained for the
  other email types; the new log line (one per email, with `via` and `messageId`)
  is what will show whether the backend sends twice.
- **Tests:** `Portal/e2e/google-sign-in.spec.ts` (new) — the route chosen per device
  and auth domain, the messages, the in-app-browser hint, and the return from Google
  with no result. The Google round trip itself cannot be automated (Google refuses
  automated sign-ins) and is checked on a real phone.
- **The website, same day (on `main` / QA only — NOT in production).** Its Login and
  Signup pages and the Buy Now popup signed in the same pop-up-only way. They now
  share `Frontend/src/utils/googleSignIn.js`, the same rules as the Portal's helper
  (two apps, no shared package: change one, change the other). The return from
  Google is finished at start-up (`main.jsx`), not in a page, because the Buy Now
  popup can be open on any page; after a redirect the customer comes back signed in
  with the popup closed, and Buy Now then goes straight to checkout. Both workflows
  build the website with its own host as the auth domain. The Login page no longer
  shows raw Firebase codes or the developer note about authorised domains.
  Tests: `Frontend/tests/e2e/google-sign-in.spec.js` (needs the site on port 5174).
  The website reaches production with the next release that carries the website.
- **Ledger:** no release tag was cut for this deploy. Production is `v1.6.0-lt.7`
  plus this one commit until the next tag.

### Dependency and pipeline updates (2026-10-08) ✅ Completed

The same set tested and merged in Ambyflow that day (its Dependabot PRs), applied
here by hand because this repo has separate lockfiles per app and no Dependabot.
On `main`, so on QA; not in production until the next release tag.

- **backend and Portal: every dependency to its latest minor/patch** — 15 packages
  in `backend`, 36 in `Portal` (React 19.3, React Query 5.104, TipTap 3.31,
  Vite 8.3, Playwright 1.64, firebase 12.19, axios 1.20, sanitize-html 2.18 …).
- **Two majors that passed:** `dotenv` 17 → 18 (both apps) and `@types/node`
  24 → 26 (Portal, types only).
- **GitHub Actions bumped and pinned to commit SHAs:** `actions/checkout` v7.0.1,
  `docker/setup-buildx-action` v4.4.1, `docker/build-push-action` v5 → v7.4.0,
  `google-github-actions/auth` v3.0.0, `google-github-actions/setup-gcloud`
  v3.0.1, `actions/setup-node` v4.4.0. A tag such as `@v4` can be moved by
  whoever controls the action; a SHA cannot.
- **Not taken that day:** Tailwind 4 (a migration — it fails the build as a
  drop-in) and Node 26 as the runtime — both done on 2026-10-10, next entry — and the majors of
  `firebase-admin` 14, `nodemailer` 10, `firebase` 13, `typescript` 7 and
  `@tanstack/react-table` 9. `Frontend/` was not touched.
- Lockfiles were regenerated in a clean directory with no `node_modules`, so they
  keep every platform's native packages (npm on macOS otherwise records only its
  own, and `npm ci` then fails on Linux — it did in Ambyflow's first deploy).
- Production `npm audit` after: backend 0 critical / 5 high (was 1 / 19),
  Portal 0 / 5.

### The Users page froze if you typed before it loaded (2026-10-11) ✅ Completed

Found by chasing a test that needed its retry. It was a product bug, and anyone could
hit it: open Users, start typing in the search box before the list appears, and the
browser tab stops responding for good — no error, no recovery but closing it.

- **Cause.** The page gave the table `users = []` as the "not loaded yet" value. That
  is a brand-new array on every render. The table reads a new array as "the data
  changed" and re-renders, which makes another new array. Idle, nothing starts the
  loop. One state change during loading — a keystroke in the search box — does, and
  the loop then never yields, so the response that would end it is never processed.
- **Fix.** One shared empty array (`NO_USERS`) as the fallback. The shared report grid
  (`DataGrid`) now swaps every empty list for a single shared array as well, so no
  caller can put it in that state.
- **Why it hid.** It needs typing inside a window of a few hundred milliseconds, so a
  person rarely hits it and a test hits it about one run in four. `reassign.spec.ts`
  carried `retries: 1` with a comment blaming "an occasional slow Firebase
  round-trip". The retry is removed.
- **Pinned** by a test in `users.spec.ts` that holds the users response back, types,
  and checks the page still answers. Without the fix it freezes every time.
- Measured before the fix: 6 of 20 runs froze. After: 0 of 20.
- **Not in the manual** — nothing to learn; the page simply no longer freezes.
- Verified: `npm run build` clean; lint clean; full Playwright suite in two shards —
  481 passed, none failed, none retried, 4 skipped.
- The freeze and its cure were measured. The loop mechanism described under *Cause* is
  inferred from them and from the table library's documented behaviour, not observed
  in a profiler.

### Portal lint: 28 errors to none (2026-10-10) ✅ Completed

`npm run lint` in `Portal/` reported 28 errors, and no workflow runs it, so a new one
would have gone unnoticed among them. It now passes with no errors (two warnings remain — the table and virtual-list libraries opt
out of the React compiler, which is theirs to fix). No screen was redesigned; three
behaviours improved as a side effect and are listed first.

- **Forms no longer paint empty and then fill in.** Profile, Email templates,
  Reporting access, the marketing day form and a matter's comment box each copied
  server data into form state from an effect — one render late. They now take it
  while rendering, so the first paint is the right one.
- **A broken account link says so at once.** The sign-in / reset link page decided
  what to show in an effect, so an incomplete link flashed "Checking your link…"
  first. The first state is now worked out from the link itself; only the network
  calls remain in the effect.
- **@mention suggestions appear when the colleague list arrives**, with nothing
  re-checking. The editor records the "@query" being typed whether or not there is
  anyone to suggest yet; the list is derived from both.
- **Create Matter's organisation is derived, not copied.** It follows the chosen
  client until someone types in the box. Same behaviour, one copy of the value.
- The rich text editor's key handler read live values through refs written during
  render; they are now written after each render commits.
- Pure helpers moved out of component files (`automationRows.ts`,
  `deadlinesThisMonth.ts`, `stepOptionLabel` into `stepEditorVocab.ts`), so editing a
  component hot-reloads it instead of reloading the page.
- "Days overdue" on the recurring banner reads the clock once when the banner mounts
  rather than on every render.
- **Not user-visible** beyond the three points above — no manual change.
- Verified: `npm run build` clean; full Playwright suite in two shards — 480 passed,
  none failed, 3 skipped. `reassign.spec.ts` passed on its built-in retry.
- **Open at the time, since fixed (see the entry above):** that retry. On its first attempt the test's
  `fill()` on the Users search box sometimes never returns (180s timeout). Repeating
  the spec 8 times on the commit *before* the Tailwind upgrade hung 3 times; on `main`
  without these lint changes, 1 in 4. Visiting the page and typing a moment later never
  hung in 24 tries, so it looks like the test acting while the page is still settling,
  but that is not proven. The spec's own `retries: 1` has been hiding it.

### Portal on Tailwind CSS 4, runtime on Node 26 (2026-10-10) ✅ Completed

The two upgrades held back on 2026-10-08. Library work only: **the Portal is meant to
look exactly as it did**, and that was measured, not assumed. `Frontend/` was not
touched. On `main`, so on QA; not in production until the next release tag.

- **Tailwind CSS 3.4 → 4.3 (Portal).** `tailwind.config.js` is gone; the theme now
  lives in `Portal/src/index.css` under `@theme`, PostCSS uses `@tailwindcss/postcss`,
  and `autoprefixer` is removed (v4 does it). The official upgrade tool renamed the
  utilities whose meaning moved (`shadow-sm` → `shadow-xs`, `shadow` → `shadow-sm`,
  `rounded` → `rounded-sm`, `outline-none` → `outline-hidden`, `!x` → `x!`) across 31
  files; component classes (`.btn-*`, `.card`, `.badge-*`, `.input-field` …) became
  `@utility` blocks.
- **Every v4 default that would have changed a pixel is pinned back to v3**, each with
  a comment saying what it does and what breaks without it — see `architecture.md`,
  "Portal styling: Tailwind CSS 4 with v3 defaults pinned". In short: the colour
  palette (`Portal/src/tailwind3-palette.css`), text line heights, border and ring
  defaults, button cursor, placeholder colour, the wider base reset on form controls,
  date inputs, the file button and table cells, and `space-x/y`.
- **One class was dead in v3 and is live in v4:** `w-4.5 h-4.5` on four icons. v3 had
  no such size, so the icons rendered at their own 24px; v4 would have shrunk them to
  18px. They now say `w-6 h-6`, which is what users have always seen.
- **How "no visible change" was checked.** (1) 66 full-page screenshots — every
  admin screen, the matter tabs, the client, team and manager views, and seven mobile
  screens — taken on Tailwind 3 and compared on Tailwind 4 at zero pixel tolerance:
  64 identical, and the other two differ only in a live "5m ago" label. (2) Every one of the
  818 classes in the built stylesheet, and every unstyled HTML element, rendered under
  both stylesheets in a browser and compared property by property: no difference that
  is not a proven-equivalent notation (`transform` → `translate`, `rgba()` →
  `color-mix`, `9999px` → `infinity`).
- **Node 22 → 26** in `Dockerfile`, `Portal.Dockerfile` (image pinned by digest) and
  both deploy workflows. Backend unit tests, the Portal build and the Playwright suite
  were all run on Node 26.
- `Portal.Dockerfile` no longer copies `tailwind.config.js` — the build would have
  failed on the missing file.
- `Portal/package-lock.json` regenerated in a clean directory and proven with
  `npm ci --os=linux --cpu=x64 --libc=musl`, so Tailwind 4's native packages for the
  Alpine build image are locked.
- **Not user-visible** — no manual or UI copy change.
- **Still not taken:** the Portal's 28 pre-existing ESLint errors (fixed the same day —
  see the entry above), and the majors of
  `firebase-admin`, `nodemailer`, `firebase`, `typescript` and `@tanstack/react-table`.

### A created matter opens — #211 (2026-10-10) ✅ Completed

Ported from Ambyflow (lokesh-infynia/cometflow#18, commit `1844143`), where it was
found during a demo rehearsal. The same behaviour was here.

- **#211 — Create Matter opens the matter it created.** The dialog closed on success
  and left the user on the Matters list, or on the client's page, to find the new row.
  `CreateMatterModal` now navigates to `/tasks/{id}` using the id the create endpoint
  already returns. It is a history push, so Back (#208) returns to the page the dialog
  was opened from. A refused create keeps the dialog open as before.
- **Not ported from the same Ambyflow commit:** the "matter is in another workspace"
  screen and the demo-seed membership fix. Both are multi-tenancy machinery, which
  never syncs (`docs/releases/SYNC.md`).
- **Tests:** `Portal/e2e/matters.spec.ts` — the modal test asserts the matter opens;
  "#211: a matter created from a client page opens, and Back returns to that client".
- **Ledger:** on `main` (QA) only. The `SYNC.md` row is added when a release tag
  carries it to production.

### Production feedback — #194 (reopened), #207, #208 (2026-10-08) ✅ Completed

Built in Ambyflow first (Story 42.13) and ported here by content. On `main`, so
on QA; not in production until the next release tag.

- **#194 (reopened) — 1,000 words are saved as 1,000 words.** The word limit was
  right, but each write path also cut the sanitised HTML to a character cap sized
  for a few paragraphs. Reproduced with the real server code on 1,000 ordinary
  words (~9,700 characters): a note to the client was refused by its schema
  (8,000) as "Validation failed"; a Discussion message was cut to 4,000
  characters, keeping 405 words; a step comment to 8,000, keeping 818. "The full
  content is not visible" was that cut, not a display fault. The first fix's
  tests used two-character "words" and never reached a cap. Now
  `prepareRichText` (`richText.service.js`) is the one gate: 1,000 words, then
  60,000 characters of sanitised markup as a guard, stored whole or refused —
  never truncated. `RichText` folds anything taller than 240px behind **Read
  more**, and the editor says how many words to remove after an over-long paste.
  Tests: `richTextWordLimit.test.js` (realistic words on purpose), four tests
  added to `comment-editor.spec.ts`.
- **#207 — one email per event (partly explained).** `createNotification` mirrors
  to email unless told otherwise. Two handlers sent a templated email AND created
  a notification without `email: false`: the client reminder (second copy with
  the identical subject) and a client-visible Discussion message. Both fixed;
  `singleEmailPerEvent.test.js` is the tripwire. Every email handed to the mail
  server is now logged once as `[email] sent` (matter, path, recipient count,
  message id; no addresses or subject). **Not explained:** the firm reported all
  emails doubling. Production records for 3–7 October show one request and one
  notification per event for step and internal emails. An example was requested
  on the issue; the new log line will settle any send after this ships.
- **#208 — Back returns to where the matter was opened from.** The matter page's
  Back button was `navigate('/tasks')`. Now `useGoBack` goes to the previous
  in-app page, falling back to the matters list on a cold load. Report filters
  moved from component state to the URL (`useUrlFilters`, written with
  `replace`), so they are still applied on return and a filtered report can be
  bookmarked: All matters, Completed, Pending, Master sheet, SLA, Client / group
  work and fee. Test: `report-back-navigation.spec.ts`.

### Security — test credentials and the QA / production boundary (2026-10-04) ✅ Completed

- **Test passwords were in the repository, on accounts with live roles.**
  `seed-e2e.js` committed the passwords of five `e2e-*@legalterminus.test` accounts
  and seeded them into the live project; `e2e-admin` was a working live admin. The
  accounts are retired (sign-in disabled, passwords replaced, sessions revoked, live
  records deactivated — `scripts/retire-legacy-test-accounts.js`). Test accounts are
  now `qa-*`, with generated passwords kept in the uncommitted `Portal/e2e/.env.e2e`.
- **The tests ran against live data.** `npm run dev:e2e` now selects the `qa-data`
  database and the QA bucket; `seed-e2e.js` refuses to run without a database id.
- **A QA admin account was an admin to the live database.** Sign-in accounts are
  shared and `firestore.rules` trusted the role claim. `isSignedIn()` now refuses
  `.test` accounts on every database except `qa-data`, where it admits only them;
  the API does the same (`config/testEnvironment.js`). Rules deployed to the live
  database 2026-10-04 and probed: QA admin refused, a real account allowed. The API
  half ships with the next release.

### Production feedback — #200, #203, #205, #206 (2026-09-26 → 2026-10-03) ✅ Completed

Each built in Ambyflow first and ported here by content (`docs/releases/SYNC.md`,
tags `v1.3.0-lt.1` and `v1.4.0-lt.1`). Entries for #203, #205, #206 and the
first #200 fix were written retroactively on 2026-10-03: those ports shipped
without this log being updated.

- **#203 — Account links land in the portal; passwordless sign-in.** The request
  was an admin-set default password; declined (staff would know it). The real
  problem was the invite: a raw `firebaseapp.com` action link with the API key in
  it, landing on an unbranded "Reset your password" page. Now every emailed link
  is `<site>/portal/account/action` (`accountLinks.service.js`), the setup email
  says who created the account and why, the sign-in page offers **Email me a
  sign-in link**, Forgot password goes through the backend, and admins/managers
  can **Send sign-in link** from the client page. Public endpoints
  `POST /api/public/account/{password-reset,sign-in-link}` answer a uniform 202.
  e2e: `account-links.spec.ts`. (`7da26901`)
- **#200 (follow-up 1) — The @ list shows the whole team.** It was cut to six
  matches with no scroll. Now uncapped and scrollable; seeded test accounts
  (`e2e: true`) are left out except in a test run. e2e: `discussion.spec.ts`.
  (`1740a515`)
- **#200 (follow-up 2) — A client's message reaches the working team (firm chose
  "option A").** It used to notify the matter owner only — nobody when the matter
  had no owner. Now: the owner plus every assignee of the CURRENT step; the
  admins if that is nobody or nobody still active. One notification and one email
  each, from the new internal template `matter_message_team`
  (`discussionRecipients.service.js`). A staff message shared with the client
  still notifies the client only. e2e: `discussion.spec.ts`; unit:
  `discussionRecipients.test.js`.
- **#205 — The client contact record.** Asked for as a "Client Database Report";
  built on the Clients page, which already is the master record. New fields
  `altPhone` and `contactDesignation` (Owner / Director / Accountant / Manager),
  a Professional picker and group suggestions on the client form, a contact card
  on the client page, Contact and Group columns plus **Download Excel** on the
  roster, and **Reports → Client Database** linking to `/clients`. One contact
  person per client (confirmed by the firm). e2e: `client-database.spec.ts`.
  (`d87ae2b2`)
- **#206 — Client / Group Work & Fee report, admin only.**
  `GET /api/reports/client-group-fees` and `/reports/client-group-fees`: works,
  fee charged, fee received and balance by group / client / service for one
  financial year. A matter counts in the April–March year (India time) it was
  created in; its group is its client's current group. e2e:
  `client-database.spec.ts`; unit: `clientGroupFees.test.js`. (`d87ae2b2`)
- **#197 (test only) — `reporting-module.spec.ts` discovers the live sheet's
  visible columns.** The firm hid GST/FSSAI on DM Cost on 2026-09-28; the tests
  named those columns and failed although the product was right. (`94797f66`)

### Client-view clarity, workflow-machine & email batch (2026-07-11 — #92–#102, #20)

**Workflow machine / notifications (backend)**
- **#94 — Payment-gate first step auto-advances on creation.** `createTask` never
  ran the compiled XState machine — it hard-wrote `definition.initialStep`, so a
  matter created part- or fully-paid was stranded on the step-1 payment gate
  ("Waiting for payment to be recorded") instead of passing it. Fix: instantiate
  the machine with the initial `paymentStatus` in context and take the SETTLED
  `currentStepNumber` (the gate's `always` transition fires on `actor.start()`);
  steps the gate auto-passed are marked `completed`. Root cause behind #92/#93's
  confusing client screen. e2e: `step-execution.spec.ts` (#94).
- **#100 — Client "Action needed" alerts orphaned on multi-step advances.**
  Notifications were keyed to the ARRIVAL step but resolved by the single DEPARTED
  step, so a gate auto-pass / branch skip / jump left the skipped step's alert
  unread forever. Fix: `resolveNotificationsForTask` gains a `stepNumberLte` range
  match; on any forward move `transitionTask` clears every vacated step (`≤ newStep-1`),
  and backward REWORK clears the stale departed-step alert.
- **#99 — Client confirmation when a client-pending step completes.** Closes the
  "Action needed → done" loop: when a step that was client-owned completes (client
  acted, or staff overrode on their behalf), the client gets an "Action received"
  notification + email. Uses `createNotification` directly so it isn't suppressed
  when the client is the actor. Gated on `deriveOwnerType(departedStep) === 'client'`.

**Email (backend)**
- **#97 — Brand re-skin.** `renderEmail` rebuilt table-based/inline-styled with the
  portal's tokens (brand-600 CTA, ink/hairline/surface greys) + a Legal Terminus
  wordmark header; email-safe (no external CSS/fonts), pre-wrap body.
- **#98 — Matter-threaded emails.** Stable per-matter subject
  `[Legal Terminus] <Service> (#<shortId>)` + a stable `References`/`In-Reply-To`
  header (`<matter-{taskId}@legalterminus>`) so Gmail groups a matter's emails.
  `createNotification` now resolves the task's `serviceName` for the subject.
- **#20 — Contact-form email.** Now that the Gmail transport works, `createContactLead`
  emails the team (`CONTACT_LEADS_EMAIL` → `GMAIL_USER`) on every submission,
  `replyTo` set to the enquirer. Fire-and-forget; all ~60 forms covered via the one
  controller. (Storage was already implemented under #30.)

**Client-view / steps-list clarity (frontend — `TaskDetailPage.tsx`)**
- **#92 — "Waiting on you"** for the client (was third-person "Waiting on client");
  staff unchanged. Audience-aware chip via `role.isClient`.
- **#93 — Payment-gate client copy** replaced the dead-end "Waiting for payment to
  be recorded" with reassuring "…nothing is needed from you on this step." (staff
  unchanged; recording stays staff-only).
- **#95 — Read-only client checklist**: a staff-owned step's checklist renders as a
  plain bulleted status list for the client (no interactive checkboxes it isn't
  theirs to tick).
- **#96 — Collapse completed steps** behind a "Show completed (N)" toggle (default
  hidden), mirroring the Activity "Show previous steps" UX; ascending order kept.
- **#101 — Owner colour-coding**: a solid owner-coloured left edge on **every** step
  row + the current-step hero card, plus matching pending-bar dots.
  **Revised (feedback):** the first pass used team=brand-500 / client=blue-500 which
  were near-identical blues (indistinguishable) and were `opacity-50`-muted on past
  rows (so pending rows showed no edge). Now three **clearly distinct** hues —
  **team=slate-400, client=amber-500, govt=violet-500** — applied as a solid
  `border-l-4` (border-colour, not opacity) so the edge is visible on white pending
  rows too, consistent across rows / hero / pending-bar legend. `title` label for
  a11y (not colour-alone).
- **#102 — Collapsed Stages rail → self-sufficient timeline**: when the rail is
  collapsed the steps pane shows EVERY stage grouped with subheaders + a compact
  "Jump to stage…" dropdown, instead of being stranded on one stage.
- **Client-view wording — "Client" → "You" (feedback, extends #92)**: from the
  client's own POV, third-person "Client" reads wrong. The pending-bar breakdown
  ("… · 2 Client · …") now shows **"2 You"** for a client, and the step-row owner
  tooltip reads "You step" — consistent with #92's "Waiting on you". Staff views
  keep "Client".
- **My Orders removed from the sidebar (feedback)** for all roles. The `/orders`
  route stays reachable by URL (no 404) but is no longer a nav item.
- **#101 edge render fix (feedback):** the owner left-edges weren't showing on the
  step rows — a bare `border-l-4` with no border-style renders nothing (this project
  has no border-style base). Added `border-solid` to the row + hero edge classes.
- **Notification cleanup — no background job (feedback):** notifications were never
  deleted (resolve only marked `read`), and the list returned ALL history unbounded.
  Two event-driven cleanups, no cron: (A) `resolveNotificationsForTask` now **deletes**
  the stale step-alerts it resolves on a matter advance (they'd already served their
  purpose), instead of marking them read; (B) `listNotifications` fires a
  fire-and-forget prune AFTER responding that **deletes the user's READ notifications
  older than 7 days** — cleanup happens exactly when the user opens the bell, driven
  by their own activity. Completion/approval notifications (their own entries, not
  resolved here) are unaffected.
- e2e: `matter-layout.spec.ts` (#73 current+previous, #96 collapse), `client-hero.spec.ts`
  (#92/#93 + Client→You), plus existing specs updated for the #94 gate auto-pass.

### #122 — Rich text in comments & discussion messages (2026-07-18)
- **Phase 1 delivered: formatting + tables.** Step comments and discussion messages
  now accept **bold / italic / strike, bullet + numbered lists, headings, links and
  TABLES**, so content pasted from Word, Excel, email or a website keeps its
  structure instead of collapsing to plain text. Editor: **TipTap**
  (`RichTextEditor`), with a compact toolbar and an Insert-table control.
- **Security — sanitised on the SERVER, on WRITE** (`richText.service.js`, using
  `sanitize-html`). The editor is a convenience, NOT a control: a client could POST
  to the API directly, so the browser is never trusted. A strict allow-list keeps
  formatting/lists/tables/links and strips `<script>`, `<style>`, `<iframe>`, ALL
  event handlers (`on*`) and inline styles; `href` is limited to http/https/mailto
  (so `javascript:`/`data:` URLs die) and surviving links get
  `target=_blank rel="noopener noreferrer"`. Sanitising on write means every render
  site is safe without having to remember to sanitise in each one. Content that is
  empty once stripped (e.g. a lone `<script>`) is rejected as an empty message.
- **Plain-text projection** (`richTextToPlain`) is used for email bodies and
  notification previews, where HTML would be noise or unsafe to inject.
- **Backward compatible:** every pre-#122 comment is plain text, so `RichText` only
  treats a value as markup when it actually looks like markup — legacy comments
  still render as text with line breaks preserved (a literal "<b>" stays literal).
- **Interaction fixed (#115 ↔ #105):** #115 made staff comments internal by default,
  which silently emptied #105's client info box. Resolved on the server: a comment
  is client-visible by default when the transition **lands on a client-owned step** —
  that comment IS the hand-off the client must read before approving. Staff can
  still force it internal by sending `commentClientVisible: false`, and comments on
  internal steps remain private. Caught by the regression run, not by inspection.
- **NOT in this phase: pasted images.** That needs upload + storage (inlining base64
  blobs into comments would bloat documents and bypass the document cycle) and is
  flagged as a follow-up.
- e2e: `rich-text.spec.ts` (5) — formatting/tables round-trip, **script tags and
  event handlers stripped server-side**, a script-only message rejected, step
  comments sanitised too, and the composer exposes formatting controls. 10/10;
  step-config + discussion re-run green (19/19).

---

### #111 — Manual reminder emails from a workflow step (2026-07-18)
- Staff can chase a client from the step itself: a **Send reminder** control in the
  step's right-hand actions (staff only — a client can't nudge themselves;
  `requireRole('admin','manager','team_member')` on the endpoint).
- **"Multiple reminder option"** read as *escalating tone*, not just repeats: three
  editable templates — **gentle → follow-up → urgent** — offered in a picker. A
  reminder may ALSO be sent repeatedly; the control shows how many have gone and
  when the last one was, so chasing is visible rather than guessed at.
- Copy is never hardcoded: all three live in the **editable template store**
  (Settings → Email Templates) with the placeholders the issue asked for —
  `{{clientName}} {{organisation}} {{serviceName}} {{matterId}} {{currentStep}}`.
  `{{currentStep}}` resolves to the **client-facing** step name (#103), since the
  email goes to the client.
- Each send writes a `REMINDER_SENT` audit event (who, when, which template) and
  raises the client's in-app alert as well as the email. A **60s cooldown** (429
  `REMINDER_COOLDOWN`) stops a double-click spamming the client, and terminal
  matters (completed/cancelled/rejected/archived) are refused (409).
- e2e: `reminders.spec.ts` (5) — send + history + repeatability, unknown template
  rejected (400), **a client is refused (403)**, the three templates are present and
  advertise the required placeholders, and the control shows for staff but not the
  client. 10/10 including setup; email-templates + discussion specs re-run green.

---

### #156 — create a workflow for any service, self-service (2026-08-09)
- **Problem.** A service with no workflow was a DEAD END: `ServiceDetailPage`
  gated its action button on `definitionId`, so the one page dedicated to that
  service offered no way to give it a workflow. The only route was the catalog's
  "New workflow" button, which didn't say it attaches to a service — so it read
  as orphaned (hence the issue's second question).
- **The backend already supported all of this.** `POST /api/workflow-definitions`
  exists and the editor already forces a service choice before saving; the gap
  was purely ENTRY POINTS.
- Three affordances added, all admin-only:
  - service detail header — **Create workflow** when none exists, **Edit
    workflow** when one does;
  - the "No workflow configured yet" empty state gets an inline create button,
    i.e. the action appears exactly where the gap is noticed;
  - an unconfigured tile's footer link goes straight to the editor instead of the
    read-only detail page.
- **Editor bug found while wiring this.** Create-mode pre-fill read only
  `?service=`, never the route's `:serviceKey`, so arriving from a service page
  via `?new=1` left the required picker EMPTY — the admin had to re-pick the
  service they had just clicked from. Now falls back to the route param.
- **The "New workflow" button is kept, not removed.** It is not unattached: the
  editor requires a service before save ("A new workflow must be tied to a
  service"). It simply never said so. Relabelled **"New workflow for a service"**
  with a tooltip; the per-tile action is the shorter path when the service is
  already known.
- **Scope note.** This covers *existing* services that lack a workflow. Creating
  a BRAND-NEW service is still not possible through the UI — `/api/service-config`
  exposes only GET and PATCH, no POST, so new services are seeded by script. Out
  of scope for this issue; worth its own ticket.
- e2e: `workflow-editor.spec.ts` +5 — an unconfigured service offers Create and
  not Edit, Create lands in the editor with that service pre-selected, a
  configured service still shows Edit only, the catalog button names its purpose
  and reaches the service picker, and non-admins get no create affordance.

---

### E2E suite repair — 8 long-standing failures, all test defects (2026-08-09)
- Established a **baseline** by running the full suite at the pre-work commit
  (`4a7c1773`): **17 failed / 201 passed**, versus 9 / 248 on the branch. That
  comparison is what separated "mine" from "pre-existing" — and it caught one
  real regression of mine (#111) that per-issue spec runs had missed.
- **No product code was changed.** All eight were tests that had drifted behind
  deliberate product changes, or that leaked shared state:
  - `discussion` — asserted the client-facing sender mask was "Our team";
    `edca73b8` deliberately changed it to the company name.
  - `interactions` ×2 — `#122` made the step comment box a TipTap
    **contenteditable**; Playwright's `fill()` on one **hangs forever**, which is
    why both burned the full 120s with no assertion error. Now uses
    `getByRole('textbox')` + `pressSequentially`, matching `rich-text.spec.ts`.
    One also demanded a "Show previous steps" control the page no longer needs.
  - `journey` / `notifications` — `#113` (`7cf42103`) made uploads **drafts**;
    neither test pressed **Submit**, and it is Submit (not upload) that moves a
    doc to `pending_review` and notifies the reviewer.
  - `part-payment-reminder` — asserted over the client's ENTIRE notification
    feed, so it read the reminder the preceding test deliberately fires. Now
    scoped by `taskId` (and `getNotifications` exposes it).
  - `step-settings #80` — restored the **shared live workflow definition** inside
    `try` rather than `finally`, so a mid-test failure left client-visibility off
    for the rest of the run. **This is what made failures migrate between runs.**
    Restore moved to `finally` and switched to the API (a UI restore cost ~20s and
    pushed the test over its budget). It also read the step title from the STAFF
    settings row while asserting on the CLIENT's view — `#103` substitutes
    `clientTitle` there, so the two differ.
- Fixing #80's ordering exposed two more latent defects it had been masking:
  `#66` and the first test never expanded the collapsible Step Settings section
  (they relied on whatever localStorage held, #68), and `openStepSettings()`
  returned before the 43-step list had mounted, so callers counted 0 rows.
- Result: `step-settings` 13/13 in 56s (was timing out); the other six specs green.

---

### #148 — payment history (multiple payment records per matter) (2026-08-09)
- **Ask.** Clients pay in instalments, so a matter needs a LEDGER — every payment
  recorded separately with its date, amount, mode and the balance remaining after
  it — instead of one overwritten "latest payment" figure.
- **Storage: `tasks/{taskId}/payments` subcollection**, one doc per payment,
  mirroring the existing `steps` subcollection. Chosen over an array field on the
  task because two people recording instalments concurrently would clobber each
  other in an array; separate docs cannot.
- The task doc keeps `amountPaid` / `amountDue` / `paymentStatus` as **rollups**
  recomputed from the ledger on every add, edit and delete, so the summary card,
  the matter list, the reports and the payment gate all keep working unchanged.
- **Two writers had to be reconciled.** The pre-existing `PATCH /payment` editor
  (#78) sets `amountPaid` directly. Once a ledger exists that would silently
  desync the two, so it now refuses a conflicting `amountPaid` with
  `PAYMENT_LEDGER_AUTHORITATIVE` (400) while still allowing edits to total cost,
  mode and description. Without this the two numbers drift with no error.
- **Unpriced matters.** With `totalCost` 0 (no fee agreed), `amountDue` is also 0,
  so the naive derivation would call any payment "fully_paid" and open a payment
  gate on a matter nobody has priced. Both derivation sites treat money received
  against a zero cost as `part_paid`, and the overpayment guard is skipped.
- **Access.** Admin and Manager may view, add, edit and delete. A **Team member is
  refused every payment endpoint (403) and never sees the Payments tab at all** —
  the tab is removed from the list, not merely disabled. `firestore.rules` gains a
  matching `tasks/{taskId}/payments` block: read for admin/manager only, writes
  denied (the backend Admin SDK bypasses rules).
- Wires up `Portal/src/api/payments.ts`, which was previously a dead module
  pointing at routes that did not exist.
- Pre-existing matters need no backfill: they simply start with an empty ledger,
  and their existing `amountPaid` stands until the first payment is recorded.
- **Delete cascade.** Firestore does not cascade, and `deleteTask` sweeps
  subcollections from an EXPLICIT list — so a new subcollection is orphaned
  unless it is added there. `payments` was added, with a test that deletes a
  matter holding a payment and asserts the ledger goes with it.
- e2e: new `payment-history.spec.ts` (10) — instalments accumulate with correct
  running balances, settling the balance flips to `fully_paid`, correcting and
  deleting a payment re-rolls the totals, overpayment is refused, the ledger
  guard blocks a behind-the-back `amountPaid`, manager can record, **team is 403
  on all four endpoints**, client is 403, admin sees the history table, and a
  team member has no Payments tab.

---

### #149 — multiple email addresses per matter (To + CC) (2026-08-09)
- **Ask.** A matter should carry several email addresses; the primary stays the
  To recipient and the rest are CC'd on every automated email.
- **There was no CC support anywhere** — both `sendNotificationEmail` and
  `sendTemplatedEmail` took a single `to`. Both now accept `cc`, normalised by a
  shared `normaliseCc()` that trims, lowercases, de-duplicates and **drops any
  address equal to the To**, so nobody is ever both To and CC.
- Stored as `ccEmails` on the MATTER (not the client profile) — the same client
  can want different recipients on different matters. Settable at creation and
  patchable at any time; `[]` clears, an absent key leaves it untouched.
- **CC applies only to the client's own copy.** In the central notification
  dispatch and in matter messages, the CC list is attached only when the
  recipient is the matter's client — staff notifications are internal and must
  not be broadcast to the client's extra addresses. This was the one place the
  feature could have leaked internal mail.
- Covers all four automated senders: notifications (the central mirror for every
  in-app notification), reminders, the matter-created confirmation, and matter
  messages. Account-level mail (welcome, password reset) is deliberately
  untouched — it has no matter context.
- Shared `Portal/src/lib/ccEmails.ts` parses/validates/formats the comma-separated
  form so Create Matter and the matter screen can't drift.
- **Not exposed to the client.** `ccEmails` is staff configuration — who gets
  copied on this matter's mail — so it is stripped in `projectTaskForClient`
  alongside the other internal fields, with a test asserting the address never
  appears anywhere in the client's payload.
- e2e: new `matter-emails.spec.ts` (8) — set at creation, added/edited/removed
  later, duplicates and the client's own address stripped, an invalid address
  refused with no partial write, a client refused (403), the create form offers
  the field, staff can edit from the matter screen, and clients get no editor.

---

### #151 — Professional field in the Role & Access section (2026-08-08)
- **Ask.** A "Professional" selector directly below the Role & Access cards on the
  user form, saved with the profile and editable later.
- **A dropdown of staff, not free text.** The value is a real person, so it stores
  `professionalUid` (the stable reference) plus `professionalTitle` (a snapshot of
  the display name, so lists and exports need no join) — the same shape #85 uses
  for a matter's handling professional.
- **Naming matters here.** The client record already has `professionalName`, which
  #150 relabelled to **"Reference"** — a different concept entirely. The new field
  is deliberately NOT called `professionalName`; the snapshot is
  `professionalTitle` so the two can never be confused or overwritten.
- Backend validates before any write: the UID must exist and must not be a client
  (`resolveProfessional`). Client errors are tagged with a status so they surface
  as 400s rather than a masked 500. `''` clears the field; an absent key leaves it
  untouched — so an unrelated PATCH can't wipe it.
- On CREATE the empty value is omitted rather than written as explicit nulls, so
  new users aren't littered with empty fields.
- Shown on the user detail drawer for both clients and staff.
- e2e: `users.spec.ts` +3 — the dropdown renders below the Role & Access heading
  (asserted by bounding box, since placement IS the ask) and excludes clients; a
  chosen professional round-trips into storage with its snapshot name; the field
  is editable later and can be cleared; assigning a client is rejected (400).
  **23 passed** (with #152/#153).

---

### #152 / #153 — organisation name in reports, and editable at any time (2026-08-08)
- **#152 — the column.** A client can hold matters for several organisations, so
  the Client column alone doesn't identify a row. Added **Organisation** next to
  Client in all five named reports.
  - All Matters / Completed / Pending share `reportColumns.tsx`, and their
    endpoints already return whole task docs — so one shared column definition
    covered three reports with no backend change. Sorting and column filtering
    come free from the accessor; global search was extended to match on it.
  - Master Sheet and SLA build their own row shapes server-side, so those needed
    `organisation` added to the row builders, the TS row types, the column defs,
    the search predicates, and the Master Sheet's XLSX + CSV exports.
- **#153 — editable at any time.** `taskUpdateSchema` didn't accept `organisation`
  at all, so it was write-once at creation. Now accepted on PATCH and handled in
  `patchTask`, **deliberately not gated on `task.status`** — a typo found after a
  matter closes is exactly the case the issue describes. It is a display label:
  no step, payment, document or activity state reads it.
- The matter screen gets an inline Organisation input in the header controls
  (Enter/blur commits, Escape reverts), gated on `canAssign` (admin/manager) —
  not on status, so a completed matter is still correctable. Clients see the
  organisation but get no editor; the backend refuses their PATCH with a 403.
- e2e: new `organisation.spec.ts` (8) — editable while active and after
  completion, with the rename asserted NOT to disturb status, step cursor or
  payment state; clearable; client PATCH is 403; the field reaches all-tasks,
  pending, completed, master-sheet (JSON **and** CSV, with Organisation asserted
  to sit immediately after Client) and SLA rows; staff see the editor and clients
  don't. **23 passed** (with #151).

---

### #155 — service catalog tiles show whether a workflow is configured (2026-08-08)
- **Problem.** Every tile on /services looked identical whether or not a workflow
  definition claimed its service key. A service with no definition cannot start a
  matter, but you only discovered that by opening the detail page one tile at a
  time — on a catalog of dozens, that's unusable.
- **Fix (Portal only, no backend change).** `GET /api/workflow-definitions`
  already returns `serviceKeys` and `stepCount` per definition, so ONE existing
  query answers the question for the whole grid. `ServicesPage` builds a
  `serviceKey → {name, stepCount}` map (first match wins, matching the resolution
  rule `ServiceDetailPage` already uses) and each card renders either a green
  **"Workflow set"** badge (tooltip: definition name + step count) or an amber
  **"No workflow"** badge.
- The card's footer link now reads **"View workflow · N steps"** when configured
  and **"Set up workflow"** when not, instead of promising a diagram that isn't
  there.
- **Filter chips** — All / Workflow set / No workflow, each with a live count —
  let an admin jump straight to the unconfigured backlog. Counts partition the
  catalog, so `configured + unconfigured === all` is an invariant worth asserting.
- The empty state now distinguishes "no search matches" from "every service has a
  workflow" and "no service has one yet".
- e2e: `service-catalog.spec.ts` +2 — the badge appears for a service that really
  does resolve a definition (cross-checked against the detail page NOT showing
  "No workflow configured yet"), and the chips partition the catalog with each
  filter excluding the opposite badge. **10 passed.**

---

### #144 — the final internal-only step is now shown, and must be completed (2026-08-08)
- **Root cause (not what the report assumed).** This was NOT a `clientVisible`
  bug. `type: 'final'` was doing DOUBLE DUTY and every code path filtered on it:
  1. a SYNTHETIC end marker (stepNumber 9999, titled "Completed"/"Done") appended
     by `convertMachineToDefinition` — nobody performs it; and
  2. an AUTHORED last step that is REAL internal work ("Final Incorporation
     Master Sheet update", internal-only).
  `steps.filter((s) => s.type !== 'final')` dropped BOTH, so kind (2) was never
  materialised, never displayed **to anyone** (staff included — not a client-only
  symptom), and the matter auto-completed one step early because the compiler
  turned it into a terminal XState state.
- Confirmed against live data: **all three production workflows** were affected —
  incorporation (44), GST (44), udyam (48). Not incorporation-only, as reported.
- **Fix.** `isSyntheticFinalStep` / `materialisableSteps` / `isTerminalStep` in
  `shared/workflows/definitionSchema.js` separate the two meanings. The compiler
  now parks on an authored final awaiting `COMPLETE_STEP` (only the synthetic
  marker compiles to a bare terminal state), the transition handler closes that
  step explicitly on completion (XState fires no `setStep`, so `newStep ===
  currentStepNumber` and the normal "step we left" branch never runs — it would
  have sat `active` forever), and all 12 `type !== 'final'` filters across
  `tasks.controller.js` + `workflowDefinitions.controller.js` now use the helper
  so the step is also configurable (assignee / ETA / visibility).
- **Second-order bug caught while fixing.** The #139 client fallback would have
  re-activated the last VISIBLE step while the matter sat on the internal final
  one — showing the client "In Progress" forever, i.e. the #141 symptom through a
  new door. Guarded with `moreVisibleAhead`: when nothing client-visible remains
  ahead, the client's timeline simply ends.
- The Portal and `e2e/api.ts#advanceUntil` both mirror the compiler's synthesised
  `COMPLETE_STEP` edge — an authored final has NO stored transitions, so without
  that the step rendered with no action button and the walker stalled on it.
- **Existing matters deliberately NOT migrated.** `backend/scripts/backfill-final-step-instances.js`
  is provided (dry-run verified) but was NOT run. Nothing depends on it: an active
  matter self-heals when the flow reaches its final step (the transition writes
  with `{ merge: true }`); only the denormalised `totalSteps` and the pre-arrival
  listing stay stale. Matters already closed by the old behaviour keep their
  history as-is. The fix is forward-looking — every NEW matter materialises it.
- e2e: `flow-order.spec.ts` — its fixture already ends in an authored final
  (`Omega`, `clientVisible:false`). Updated #55 (staff now see `6. Omega`) and
  split #141 into: the approval PARKS on the internal step (matter still active),
  staff see it and can complete it (that completes the matter), and the client
  never sees it nor a stuck "In Progress" — mid-flight and after. **16/16 green.**
  Two failures elsewhere in `step-settings.spec.ts`/`journey.spec.ts` were
  verified PRE-EXISTING on clean `main` (stash + re-run), unrelated to this change.

---

### #150 — client "Professional" field relabelled "Reference" (2026-08-08)
- Add/Edit Client → Business Details: the **Professional** label becomes
  **Reference** (placeholder "Who referred this client"); the read-only user
  detail drawer matches. **Group / Parent Company is unchanged.**
- The stored field stays `professionalName` — a label-only change. Renaming the
  key would need a data migration and would break the Professional / Group
  Mapping report, for no user-visible gain.
- NOT related to the matter-level Professional (#85) or the staff Professional
  (#151) — three different concepts that happen to share a word.
- e2e: `users.spec.ts` — the client form shows "Reference", no longer shows
  "Professional", and still has Group / Parent Company. 11/11 green.

---

### #145 / #146 / #147 — Create Matter payment fields (2026-08-08)
- **#145** (mode of payment as a dropdown): the Create Matter form's free-text
  "Mode of Payment" input is now a `<select>`. The option list moved out of
  `TaskDetailPage` into **`Portal/src/lib/paymentModes.ts`** (`PAYMENT_MODES`), so
  the Create Matter form and the Payments tab editor render the SAME list and
  cannot drift — that shared list was the point of the issue ("similar to the
  Payment Mode dropdown in Workflow > Payment"). Free text is still accepted by
  the API; the Payments tab keeps its `Other` fallback so a legacy/out-of-list
  value is never silently dropped.
- **#146** (placeholder): `e.g. ABC Technologies Pvt. Ltd.` →
  `e.g. ABC Technologies Private Limited`.
- **#147** (payment description): new optional `paymentDescription` (≤1000 chars)
  on the matter — a multi-line note for payments split across modes ("Received
  ₹1,000 via UPI and ₹500 in Cash"). Captured in Create Matter, shown in the
  Payments tab read view, and editable there. Added to BOTH `taskCreateSchema`
  and `taskPaymentUpdateSchema` (`.strict()` — an unlisted field 400s). The
  update path PRESERVES it unless explicitly provided, so an unrelated amount
  edit doesn't wipe the note; passing `''` clears it.
- e2e: `matter-payments-docs.spec.ts` extended — #147 (saved at creation,
  editable, preserved across an unrelated edit, clearable) and #145 (a dropdown
  mode persists). 10/10 green.

---

### #143 / #73 / #125 / #130 (2026-08-03)
- **#143** (resubmission resets earlier steps): NOT reproducible on the current
  build — verified against the live definition (CLIENT_REJECT 9 → 6 leaves 4, 5,
  45, 46, 47 `completed`; the timeline renders 1–6 Done, 7 In progress). It was a
  symptom of the #140 numeric-direction bug, fixed after the report was filed.
  A genuine sibling of the same family WAS found and fixed in `reopenStep`: the
  "reset everything after the target" sweep used `stepNumber > target`, which also
  reset steps that precede the target in AUTHORED order but carry higher numbers
  (45/46/47 sit between 5 and 6). Now measured in authored order.
- **#73** (Activity previous-step): the panel's `orderedDefNums` sorted numerically,
  so "immediately previous" resolved to the wrong step once the workflow was
  rearranged — which is what the stakeholder saw as the feature regressing. Now
  uses the definition's authored array order, restoring current + previous.
- **#125** (wording): the document badge now reads "Re-submission Required" instead
  of "Rejected" — it states what's needed rather than sounding like a dead end.
- **#130** (workflow templates per service): the create flow already supports
  binding a new workflow to any free service; the practical blocker was authoring
  40+ steps from a blank canvas. Added **"Start from an existing workflow"** to
  create mode — copies a proven workflow's stages/steps into the new draft (fetching
  the full source definition, since the list endpoint returns summaries) while the
  name and service binding stay the new workflow's own. The 4 requested services
  (Trademark, GST, FSSAI, Udyam) are all present and unbound, so the team can now
  create each by copying incorporation and editing.

### #141 — completed matter no longer shows the last step "In Progress" (2026-07-30)
- Regression from the #139 fallback: it rewrote the client's current step to the
  last visible one and presented it as ACTIVE without checking the matter's status.
  With a hidden final step, a COMPLETED matter showed its last visible step as
  In Progress forever. The fallback now runs only on non-terminal matters
  (completed / cancelled / archived / rejected keep every step's real state).
- e2e: client approves onto a hidden final step → matter completes; the client's
  task has no active steps, no fallback flag, and the UI shows "service is
  complete" with zero "In progress" badges.

### #142 — previous step's comment carried forward as the current step's info card (2026-07-30)
- Generalises the #105 info box: the top of the CURRENT step now shows the latest
  comment that ARRIVED with the hand-off (the previous step's completing comment,
  or a posted step note) — for BOTH roles, on any step type. Labels: client
  "Shared by our team", staff "From the previous step".
- Visibility is enforced by the events feed itself: internal-only comments surface
  for staff alone (the client's feed masks them); a client's comment reaches the
  internal team on the next step but is not echoed back to its author.
- The separate #105 "Note to client" composer UI was removed per the ticket (the
  backend STEP_NOTE endpoint remains; existing notes still surface in the card,
  since a note targets its own step).
- e2e: staff hero shows "From the previous step" with the hand-off comment; the
  internal-only comment never appears on the client screen; #105's posted-note
  path still green.

### #139 (clarified) — client keeps seeing the LAST visible step while on a hidden one (2026-07-30)
- Stakeholder clarification after the first fix: rather than a generic "our team is
  working" card, the client should CONTINUE SEEING the last "Show to Client" step
  (in authored order) as the current, in-progress step until the flow reaches the
  next visible one.
- Server: `projectTaskForClient` rewrites the client's `currentStepNumber` to the
  nearest previous visible step (authored order), flags `currentStepFallback: true`,
  and presents that step's status as `active`. The hidden step itself still never
  reaches the client (definition + steps stripped, fail closed).
- Frontend: on `currentStepFallback` the hero renders that step normally but with
  NO action buttons — a calm "no action is needed from you right now" note (a
  completed client-approval step must not offer Approve again). The earlier generic
  card remains only for the edge where no previous visible step exists.
- e2e: parked on the hidden step, the client's task shows currentStepNumber = the
  last visible step + fallback flag + active status; UI shows that step with the
  calm note and zero trace of the hidden title.

### #138 + #139 + #140 — comment attribution, hidden-step leak, and the last numeric-order bugs (2026-07-30)
- **#138**: the step row attributed a comment to BOTH its fromStep and toStep, so a
  completing comment echoed on the next in-progress step. A comment now belongs
  only to the step it was made ON (fromStep); STEP_NOTEs (from==to) still attach to
  their own step; the hero info box keeps its arriving-note logic (#105).
- **#139**: `projectDefinitionForClient` stripped internal FIELDS but kept
  clientVisible:false STEPS — so the client's current-step panel rendered a hidden
  step whenever the matter sat on one. Hidden steps are now dropped from the
  client's definition entirely (fail closed). Frontend: when the client's current
  step is hidden, the header says "In progress · N steps" (never the raw number)
  and a calm "Our team is working on your service" card replaces the hero.
- **#140**: the remaining numeric-order assumptions in `transitionTask` (after
  #117/#55): `isBackward` compared identity numbers, so an authored-forward but
  numerically-backward move (e.g. …39 → 4) was misread as REWORK and reset the
  completed step to `pending` — exactly "completed step stays Pending". Direction
  is now measured in authored order, as are: the stale-notification clearing (new
  `stepNumberIn` option — exact vacated-step set instead of a numeric ≤ range) and
  `projectMatterDueAt` (remaining-ETA walk in authored order).
- e2e (`flow-order.spec.ts`, serial lifecycle on the out-of-order def, now with a
  clientVisible:false step): every departed step completes across numerically-
  backward forward moves; the client never sees the hidden step (def, task, UI);
  the completing comment renders only on its own row; plus the existing #117/#55/
  #105 assertions. 29-test regression sweep green.

### #117 + #55 — Flow follows the AUTHORED order, not numeric stepNumbers (2026-07-29)
- ROOT CAUSE (shared): steps inserted later in the Workflow Editor keep high
  identity numbers, so the flow legitimately jumps e.g. 3 → 37 while steps 4–36 are
  still AHEAD. Two things assumed numeric order == flow order:
  1) `transitionTask`'s forward-jump sweep marked everything NUMERICALLY between as
     bypassed — auto-completing the "Full Payment Received" gate (#117: "after step
     3 it closes itself") and mass-skipping upcoming steps (also the #135 noise).
     The sweep now measures "between" in the definition's AUTHORED order; a gate
     completes only when the flow actually passes through it.
  2) The matter timeline sorted by stepNumber (#55: "Checklist send to client is
     4th in the flow but shows as 37"). The timeline (order, display numbers,
     fallback statuses, progress header) now follows authored position.
- #117 part-payment blinking: the alert now starts only once the step carrying
  REMIND_PART_PAYMENT is COMPLETED (stakeholder: after "Name Approval Received"),
  and a new Workflow-Editor checkbox ("Chase part payment after this step") lets
  the team place that flag themselves (the live def is UI-managed; effects had no
  UI). Full/No-Payment matters never blink (only `part_paid` does — unchanged).
- e2e (`flow-order.spec.ts`): an authored-out-of-order throwaway def proves the
  gate stays pending across the jump, completes when reached, and the timeline
  renders authored order 1..N. Editor toggle round-trip in workflow-editor.spec.ts.

### #105 — "Note to client" on client-approval steps (Option A, approved) (2026-07-29)
- A comment could only ride along with a step ACTION, so a client-approval step the
  matter LANDS on had an empty info box (nothing ever arrived with it). Staff can
  now post/update a client-visible note onto the step WITHOUT advancing it:
  `POST /tasks/:id/steps/:n/note` (staff-only, sanitised rich text) records a
  comment-only STEP_NOTE event (whitelisted for clients, masked as "Our team") and
  pings the client with an in-app notification.
- The hero shows a "Note to client" composer for staff on client-approval steps;
  the read-only info box now renders for BOTH roles (staff see exactly what the
  client sees, labelled "Visible to the client").
- e2e: note posts without advancing; the client's feed carries it masked; the
  client UI shows the info box; a client is refused (403).

### #137 — Step comments no longer display twice (2026-07-29)
- The completing transition stores its comment BOTH as the event comment and as
  `step.remark`, so the expanded step row rendered the same text twice (remark box
  + "Latest comment"). The remark box is removed — the Latest comment section is
  the single render site (per the ticket).
- Privacy hardening found during the fix: `remark` was NOT stripped from the
  client's task payload, so an INTERNAL-ONLY comment (#115 fail-closed event
  masking) still leaked to the client via `task.steps[].remark`. `remark` is now in
  CLIENT_STEP_HIDDEN — a client only ever sees comments through the filtered event
  feed.
- e2e: richtext-render.spec.ts now asserts the comment text appears exactly ONCE
  in the expanded row.

### #133 — Website: one "Book Free Consultation" CTA replaces per-card Buy Now (2026-07-29)
- Payment is paused this phase, so every service page's pricing cards drop their
  per-card "Buy Now" (which opened the checkout/payment modal) in favour of ONE
  centred "📅 Book Free Consultation" button below the plans (per the design).
- Clicking it opens the EXISTING ConsultationForm in a new thin popup wrapper
  (`ConsultationModal` — portal to <body>, overlay, ✕/Escape/backdrop close). The
  form itself is untouched; it posts the page's `source` so every lead records
  which page it came from (requirement 5).
- **Strictly additive across 82 pricing components** (verified: 0 deleted lines):
  Buy Now buttons are HIDDEN via `{false && (…)}` — the CheckoutModal wiring is kept
  intact for when payment is re-enabled (stakeholder decision). Each file reuses its
  existing CheckoutModal `source` string on the ConsultationModal.
- Popup rendered via React portal because the pricing sections animate with CSS
  transforms (a transformed ancestor breaks position:fixed — the popup slid under
  the navbar); z-index 100000 clears the navbar's 9999.
- Verification: hosted-vs-local rendered-text diff across all 84 routes — 81
  identical bar the intended Buy Now→CTA diff; 3 flagged were carousel timing +
  pre-existing repo-vs-deployed drift (team's pdf-tools/itr commits), unrelated.
  Visual + click-through checks on sample pages; submit verified against the API.

### #133 follow-up — pricing-card badge whitespace fix (2026-07-29)
- Stakeholder-reported (pre-existing on production): on cards with a "MOST POPULAR"/
  "FULL-SERVICE" badge, the card's `justify-content: space-between` distributed the
  leftover height BETWEEN the badge (a direct flex child) and the plan name — a big
  blank gap on e.g. /private-limited-company-registration-in-india.
- Fix: `flex-start` + footer `margin-top: auto` (footer still pins to the bottom).
  Applied IDENTICALLY to all 7 CSS files that redefine the colliding global
  `.plan-card` (bundle order decides the winner, so all copies must agree), plus the
  `prf-*` and `s8-*` card families found by an automated badge-gap scan.
- Scan: measured badge→name pixel gap on every route; before: 3 routes flagged
  (pvt-ltd, /partnership 79px, /section-8 208px); after: 0 of 84 routes.

### #111 (regression) — Reminder tone options were clipped by the hero card (2026-07-28)
- The "Send reminder" dropdown (gentle / follow-up / urgent) rendered `absolute`
  INSIDE the hero panel, which is `overflow-hidden` (for its rounded edge/tint). The
  menu was clipped by the card's bottom edge, so the tone options never appeared.
- Fix: render the menu FIXED-positioned, anchored to the button via
  getBoundingClientRect, so it escapes the clip. Closes on scroll/resize/outside
  click. (`SendReminderButton.tsx`.)
- e2e: the existing #111 picker test now also asserts an option's bounding box sits
  fully within the viewport — a clipped menu fails this guard.

### #115 / #117 — investigated, could NOT reproduce (2026-07-28)
- **#115** ("Visible to client" checkbox not working): two live round-trips proved it
  works — staff tick → complete → the client's event feed shows the shared comment;
  the server stores `commentClientVisible: true` and the client filter surfaces it.
  No code change; asked the user for an exact repro (browser/step/role).
- **#117** ("Full Payment Received" auto-completes at creation): does NOT reproduce on
  the LIVE definition. Across fully_paid / part_paid / no_payment, a new matter lands
  on step 1 and the step-29 "Full Payment Received" gate stays `pending` (0 completed
  steps). The live def's initialStep is a non-gate client step, so the creation
  machine never cascades to the later full-payment gate. Likely already resolved by
  the definition restructure (the source def still has an early step-1 gate that
  would cascade — another DB-vs-source divergence). Asked the user to confirm.

### #134 — Checklist editor in the Workflow Editor (team removes items via UI) (2026-07-28)
- KEY FINDING: the live incorporation workflow is a UI-edited Firestore definition
  (43 steps, different titles) that DIVERGES from the repo source
  (`companyIncorporation.definition.js`, 44 steps). The definition is served from
  Firestore, so editing the source file does NOT change running matters. My initial
  source-only edit was therefore ineffective and was reverted.
- The step carrying the #134 checklist is the LIVE step 4 "Awaiting Proposed Company
  Name & Business Objects" — but the Workflow Editor had no UI to edit
  `checklistItems`, so the team couldn't remove them.
- Fix (stakeholder-chosen, self-service): added a per-step **Checklist editor** to
  the Workflow Editor's step card (next to Descriptions) — add / edit / remove items;
  an empty list drops the field so no checklist renders. The save path already stores
  the whole definition, so items persist and removal sticks. The team now removes the
  four items themselves via Edit workflow → the step → Checklist → remove → Save &
  publish. Issue kept OPEN pending the team doing that on QA/prod.
- e2e (`workflow-editor.spec.ts`): the editor exposes the Checklist section + Add
  item; checklist add and remove both persist through save.

### #135 — Hide SKIPPED steps from the client step timeline (2026-07-28)
- A step the workflow branched past showed on the client screen as "Skipped" — noise
  to them. The client now sees only completed, current and pending steps; staff still
  see skipped steps (they need the full trail). Filtered at the source
  (`role.isClient` → drop `skipped`), so display numbering and stage counts renumber
  cleanly around the removed rows.

### #136 — Document Upload Guidelines (Incorporation) in the Documents tab (2026-07-28)
- Added a collapsible "Document Upload Guidelines (Incorporation)" panel at the top
  of the Documents tab, shown to BOTH the internal team and the client, so the right
  documents are uploaded and rejections drop. Four stakeholder-specified points
  (clarity, self-attestation, utility-bill age, rental-agreement execution/notary/
  registration). Incorporation-only (`workflowType === 'company-incorporation'`);
  other workflows render nothing.

### #132 (reopened) — Step detail shows only the LATEST comment (2026-07-28)
- The expanded step view listed ALL comments, which was cluttered. It now shows only
  the latest comment per step (both screens), with a "+N earlier comments in Activity
  history" pointer. The full trail moved to Activity.
- Per the same comment, the CLIENT now has an Activity history too — but their events
  are already server-filtered to the client-safe feed (client-visible comments only,
  staff masked as "Our team"), so it shows exactly the "Visible to client" history
  without leaking internal notes. This intentionally revisits the earlier #42
  "no client Activity" decision for this need.

### #132 — Render rich-text step remarks/comments (no raw HTML tags) (2026-07-28)
- A completed step's remark/comments are stored as sanitised rich-text HTML (#122),
  but the EXPANDED step row printed them as plain text — so "<p>Received</p>" showed
  its raw tags while plain-text comments looked fine (inconsistent, unprofessional).
- Fix: the expanded row now renders `step.remark` and each comment through the
  existing `RichText` component (server-sanitised HTML → formatted; legacy plain text
  still rendered as-is). The activity thread already used `RichText`; this closes the
  one remaining raw-render site.
- e2e (`richtext-render.spec.ts`): complete a step with remark `<p>Received</p>`,
  expand it, assert it reads "Received" and the row contains no literal `<p>`.

### #112 (follow-up) — Clients can submit their OWN uploaded documents (2026-07-28)
- #112's earlier fix hid ALL drafts from clients, which also hid a client's OWN
  upload — so a client upload was stuck as a draft only staff could submit. Now
  `listDocuments` hides only drafts the client didn't upload; a client sees (and can
  Submit) their own drafts. The submit endpoint already permitted a client to submit
  their own drafts, so no other change was needed. On submit the reviewer is notified
  and the doc becomes visible to the internal team.

### #125 (follow-up) — Per-document client-visibility toggle for the internal team (2026-07-28)
- The team can now control which documents the client sees. New `clientVisible` field
  + `PATCH /documents/:docId/visibility` (staff-only) + a "Share / Make internal"
  toggle and "Shared with client / Internal only" badge on each DocumentCard.
- **Default by uploader (stakeholder rule):** a STAFF upload is INTERNAL-ONLY by
  default (a working document) and appears to the client only after staff shares it;
  a CLIENT upload is client-visible (they see and submit their own). Legacy docs with
  no field fall back to this same by-uploader default.
- Client list rule: a client sees a doc if it's their own upload (any status) OR it's
  submitted AND `clientVisible`. A client can never toggle visibility (403).
- e2e (`doc-visibility.spec.ts`): client submits own upload; staff upload hidden
  until shared then hidden again; client toggle → 403.

### #120 + #55 — Single continuous step timeline; steps numbered 1..N (2026-07-22)
- **#120** (single continuous timeline) and **#55** (step serial numbers appear out
  of order) turned out to be the SAME problem. The matter step list was scoped per
  STAGE, so within one stage it showed the steps' global positions — e.g. Onboarding
  displayed `1, 2, 3, 37, 38, 39`, which reads as broken numbering (#55). #120 asked
  for one sequential timeline with no stage-wise grouping.
- **Fix:** the step list is now ONE continuous vertical timeline of every step in
  order, regardless of the Stages rail state — no per-stage slicing. Numbers are the
  1-based display position across the whole (gap-free) list, so a single view reads
  `1, 2, 3, 4, 5, 6 …` with no jumps. A connecting progress line runs behind the row
  icons: solid green through completed steps, brand ring on the current step, dotted
  grey ahead (matches the #120 design mockup).
- **Stages rail KEPT** (stakeholder decision) purely as context + jump-nav: it still
  shows per-stage "x/y done", and "Jump to stage…" now scrolls the timeline to that
  stage's first step instead of filtering the list. Phase data is untouched, so the
  SLA report and workflow editor are unaffected.
- **Second bug found from a screenshot:** a matter whose step machine never
  materialised (#94 creation-skips-machine) arrived with an EMPTY `steps` array but a
  valid `currentStepNumber` → the UI showed "CURRENT STEP · 0", every stage "0/0
  done", and "All steps here are completed". Fixed by falling back to the workflow
  DEFINITION when `steps` is empty: render all defined steps with status derived from
  the matter's position (before current = completed, at = active, after = pending).
  This also repairs the "Step 0 of N" header.
- e2e (`matter-layout.spec.ts`): the timeline renders a contiguous `1..N` (asserts no
  `3→37` gap); the current-step header shows a real 1-based position, never "· 0".
- **Follow-up (stakeholder feedback):** the green connecting LINE read as unclear, so
  it was removed. Instead the status NODE is now a prominent 24px circle — filled
  green with a bold white tick (completed), brand ring + filled dot (current), muted
  ring/slash (skipped), hollow ring (pending) — matching the mockup's emphasis. Each
  row also carries a small uppercase STAGE tag (e.g. "NAME RESERVATION") above the
  title so it's clear which stage a step belongs to in the flat timeline.
- **Follow-up 2 (stakeholder feedback):** completed steps now default to SHOWN. With
  them hidden a mid-flow matter's timeline started at "37. Checklist Sent to Client",
  which read as broken — the continuous 1..N and its green ticks are the point.
  "Hide completed" still collapses them on demand.

---

### #131 — Document version history: keep versions visible until matter completes (2026-07-22)
- Chosen **Option 2**: during a matter, EVERY document version — approved,
  re-submitted, rejected, pending — stays visible in the main list (in chronological
  order), so the team can compare and track progression. `confirmUpload` no longer
  archives the prior version on re-upload (the #112 supersede-on-reupload step is
  removed).
- Superseded versions collapse into **Version History only when the MATTER
  COMPLETES** (stakeholder's chosen trigger). `finalizeMatterDocuments(taskId)` runs
  from `transitionTask` on the completing move (best-effort, never blocks the
  transition): grouped by scope = (stepNumber, docType), it keeps the **latest
  approved** version in the main list and archives the rest; a scope with no
  approved version keeps its most recent doc (an unreviewed doc isn't hidden at
  completion).
- **Bug caught in verification:** the "latest" comparison used
  `new Date(firestoreTimestamp)`, which yields `NaN` → unstable sort → the WRONG
  version kept. Fixed `ms()` to normalise via `toISO` (Timestamp/Date/ISO). Found by
  a direct unit check, not inspection.
- Frontend: the main list now sorts chronologically (oldest→newest) so a document's
  progression reads top-to-bottom; existing status badges + uploader labels (#125)
  distinguish versions. Version History still holds only truly-archived (post-
  completion) versions.
- e2e: `doc-versions.spec.ts` (API-level) — an approved version and a newer version
  both stay active (neither archived) during the matter; the completion archive is
  covered by a direct `finalizeMatterDocuments` unit verification.

---

### Batch D — documents, discussion & reopen-step (2026-07-22)
Follow-ups raised after the earlier batches went to QA. Each shipped as its own commit.
- **#112 (reopened) — draft docs hidden from the client.** Internal drafts were
  visible to the client before submission. `listDocuments` now excludes `draft` /
  `awaiting_upload` from the client response; a doc appears to the client only once
  submitted for review. (`0cd2e25d`)
- **#128 — no delete icon on a client's SUBMITTED document.** The delete icon now
  shows only when a delete is actually allowed (admin any; others only their OWN
  still-draft doc), mirroring the backend rule so the UI never offers a refused
  action. Submitted = view/download only for the client. (`c8fd78ad`)
- **#125 — label documents by uploader.** Each doc carries a badge — "Legal
  Terminus" (internal) or "Client" — captured at upload (`uploaderRole`). Chosen
  over fully separate sections per the stakeholder's note. (`edd8a0ce`)
- **#126 — multi-file upload.** The picker accepts multiple files; each is validated
  and uploaded individually (a bad file is skipped, not blocking the rest) and lands
  as its own draft. (`cba7a8d9`)
- **#127 — bulk download as a zip.** Per-doc checkbox + Select all + "Download
  selected (N)"; files are fetched through the authed backend (no signed URLs) and
  zipped client-side with JSZip (duplicate names de-duped). (`5c74844e`)
- **#129 — no approval email; email only on re-submit.** Approving a document is
  now IN-APP ONLY; email is reserved for a rejection, reframed as "Re-submit
  required". Added an optional `email` flag to `createNotification` (default true,
  all existing callers unchanged). (`b36a63c6`)
- **#123 (follow-up) — client sees "Legal Terminus" as the sender**, not the generic
  "Our team", in the Discussion thread and the message email. (`edca73b8`)
- **#116 — reopen a completed step (admin-only rewind).** Per the stakeholder's
  choice (Option A + admin approval): reopening moves the workflow BACK to that
  step; later done steps revert to pending; a completed matter reactivates; ETA
  re-projects; `STEP_REOPENED` is audited. `POST /:taskId/steps/:n/reopen` refuses
  non-admins (403), current/future/non-completed steps (409) and terminal matters.
  UI: an admin-only "Reopen step" action on a completed row behind a confirm dialog.
  (`e692a405`)
- e2e: `documents.spec.ts` (already covers #112/#113), `reopen-step.spec.ts` (4).
  Note: reopen targets are read from the matter's real completed steps because
  stored step numbers are intentionally gappy (payment gates auto-pass steps).

---

### Batch C — matter discussion thread & comment privacy (2026-07-18)
- **#123 — Per-matter DISCUSSION THREAD (client ⇄ internal team).** Scoped down from
  the original "chatbot in the bottom corner" after a sizing analysis (posted on the
  ticket: a realtime chat is ~3–4.5 weeks because the portal has **no** realtime
  layer and deliberately routes all data through the authed backend). Stakeholder
  chose the **client-visible discussion thread** option. Delivered as a new
  **Discussion tab** beside Steps/Documents/Payments: one thread per matter stored at
  `tasks/{id}/messages` (deliberately NOT reusing `events`, which is an append-only
  audit trail with different retention/permissions). `GET/POST /api/tasks/:id/messages`.
  **Polling at 10s** — the app's existing live-data pattern, so no Firestore
  security-rules layer and the browser still never talks to Firestore directly.
  New messages raise an in-app notification **and** an email via the editable
  template store (`matter_message`, #107-#109).
- **#115 — Internal comments are private by default (fail closed).** Every staff
  comment used to reach the client's completed history. Both the discussion thread
  and **step comments** now carry a per-message **"Visible to client"** toggle,
  defaulting to **OFF**; the client feed only shows a staff note when it was
  explicitly shared (`commentClientVisible === true`). Per stakeholder decision this
  **fails closed for existing comments**: historic notes have no flag, so they are
  now hidden — a privacy fix must not keep leaking old internal notes. The event
  itself still shows (the client sees the step progressed), just without the note.
  A client's own comments/messages remain visible to them, and staff authors are
  masked to "Our team" in the client view (consistent with E12-S02).
- e2e: `discussion.spec.ts` (4) — an internal message is hidden from the client while
  a shared one is visible, staff authors are masked, a client can post and staff see
  it, cross-matter reads are refused, and the Discussion tab posts from the UI. 9/9
  including setup.
- Known pre-existing (NOT from this batch, verified by stashing the changes and
  re-running): two `interactions.spec.ts` cases fail because `advanceUntil` can't
  traverse a client-turn step to reach a staff Complete-Step turn.

---

### Batch B — document lifecycle & payment-alert timing (2026-07-18)
- **#113 — Draft → Submit document workflow + delete.** An upload used to become
  reviewable immediately, so a mistaken file was instantly in the reviewer's queue.
  New lifecycle: `awaiting_upload` → **`draft`** → `pending_review` → `approved`|`rejected`.
  Uploads land as **drafts** (the uploader can View, replace or **Delete** them);
  one **Submit** flips every draft to `pending_review` and notifies the reviewer
  **once for the batch** (previously one ping per file). New endpoints:
  `POST /:taskId/documents/submit` and `DELETE /:taskId/documents/:docId`
  (admin may delete any; the uploader may delete their own while still a draft),
  with a confirm dialog and a `DOCUMENT_DELETED` activity event. The literal
  `/submit` route is registered BEFORE `/:docId` so it can't be captured as an id.
- **#112 — Unreviewed documents are never auto-archived.** Uploading previously
  archived *every* prior active doc in scope, so a client uploading three files left
  only the last one reviewable — earlier ones were buried before anyone looked. The
  supersede sweep now only archives documents that were **already reviewed**
  (`approved`/`rejected`). Unreviewed docs coexist in Pending Review and are
  approved/rejected individually; `archived` now strictly means "superseded after
  review", never "buried before review".
- **#124 — Part-payment alert starts at a configured step.** The blinking alert
  appeared from step 1 for any `part_paid` matter, cluttering the whole workflow.
  It now starts only once the matter reaches the step configured to chase the
  balance — reusing the **same `REMIND_PART_PAYMENT` step effect that drives the
  reminder email (#76)**, so one setting controls both. Workflows with no such step
  keep the previous always-on behaviour, and the alert stops by itself once the
  balance clears (status is no longer `part_paid`).
- e2e: `documents.spec.ts` — the full cycle re-expressed for draft→submit, plus
  **#112** (two submitted docs BOTH stay pending, neither archived) and **#113**
  (a draft is deletable before submission). 11/11.

---

### Batch A — matter clarity & payment integrity (2026-07-18)
- **#117 — "Full payment" must actually be full (High).** Creating/editing a matter
  with `paymentStatus = fully_paid` while `amountReceived < totalCost` saved a wrong
  payment record (the due amount computed correctly, but the status lied). Now
  rejected at **three** layers: `taskCreateSchema` (Zod refine), the `updatePayment`
  controller (400 `PAYMENT_BALANCE_DUE` — the merged totals aren't visible to the
  schema there), and an inline guard in Create Matter so it fails before submit.
  All three use the issue's exact wording.
- **#118 — Organisation in the matter header.** A client can hold matters for several
  organisations, so the client name alone was ambiguous. The header subtitle now
  reads `Client · Organisation · Step N of M · status` (clients see
  `Organisation · progress`). Uses the per-matter `organisation` from #104, and
  degrades gracefully on older matters that predate the field.
- **#119 + #120 — Stages panel default + continuous timeline (one change).** The
  collapsed-rail "every step in one list, grouped by stage, with a Jump-to-stage
  picker" view already existed (built for #102). #119 asked for the rail to start
  collapsed and #120 asked to stop forcing stage-by-stage browsing — so the rail now
  **defaults to collapsed**, which lands users directly on the continuous timeline.
  Per stakeholder direction this is a **user choice, not a removal**: expanding the
  rail restores per-stage focus, and the toggle is relabelled to say so
  ("All steps" ⇄ "By stage") instead of merely hiding a panel. `useRail` gained a
  `defaultCollapsed` option; a user's own preference is still persisted and wins.
- **#121 — Client-facing step message no longer hardcoded.** The hero panel always
  printed "Our team is working on this step.". When an admin has configured a
  client description for the step (Workflow Settings → Client note / description)
  that text — already rendered above the actions — now **replaces** the generic
  line rather than duplicating it; with nothing configured the generic copy remains.
- e2e: `batch-a.spec.ts` — fully_paid rejected on create AND edit while a balance is
  due (and accepted at the full amount), the organisation shows in the header, and
  the stages rail defaults to the all-steps timeline with a reversible view toggle.

---

### Workflow / matter-lifecycle
- **#51 — Remove Work Assigning step + payment-at-creation.** "Work Assigning"
  step removed (matter starts at step 4). Create Matter modal captures **payment
  status** (No / Part / Full); Part/Full capture Total Cost, Amount Received, Mode,
  Amount Due → mirrored to the matter's payment fields. **No Payment → admin
  approval box** (creation deferred until admin approves). (E-11, E-06.)
- **#47 — Admin approval not required.** Removed the manager-created approval gate
  (old E03-S04 rule). Paid matters go live immediately; the **only** remaining
  approval trigger is No-Payment (#51). (E-03.)
- **#54 — Part-payment is an alert, not a step.** "Part Payment Due" step removed;
  a blinking part-paid banner shows to client + team with the "pay remaining" message.
- **#76 — Part-payment reminder fires after Name Approval.** A configurable
  per-step `REMIND_PART_PAYMENT` effect on the (editable) definition pushes the
  client an in-app + email reminder to clear the balance when its step completes —
  attached to step 20 "Name Approval Letter Received". Fires only while the matter
  is still `part_paid` (a fully-paid matter gets nothing). `f13dcf52`.
  e2e: `part-payment-reminder.spec.ts` (part-paid notifies; fully-paid does not). (E-06.)
- **#58 — Payment gate only when unpaid + override reporting.** Step-29 full-payment
  gate auto-passes when created fully-paid (engine guard). New **Payment Overrides
  report** (`/reports/payment-overrides`) lists no-payment / gate-overridden matters. (E-08.)
- **#56 — Step-28 approval logic.** Form Check is owner-gated approve/reject;
  Reject (`REWORK`) reverts to Step-27 and notifies its owner. (E-03.)
- **#59 — Removed Step-35 email-trigger step.**
- **#60 — Resubmission notification.** Step-34 fires `NOTIFY_CLIENT_RESUBMISSION`
  → in-app client notification (email send pending E-07 transport). (E-07.)
- **#61 — Step-38 rename + per-step docs.** "Client Approval/Signature Required";
  per-step document upload (generic `allowDocUpload` flag); "Please Proceed"
  (CLIENT_APPROVE) auto-completes → next. (E-05, E-04.)
- **#57 — Early DSC/MCA** documented as editor-configurable transitions.
- **#52 — Checklist step.** Generic `checklistItems` per-step flag (schema + UI);
  applied to "Name & Objects received".
- **#46 — Client assignee.** `CLIENT_ASSIGNEE` (`__CLIENT__`) sentinel selectable in
  phase/step assignee config; client-owned steps auto-assign to the matter's client. (E-11.)

### Task management & visibility
- **#48 — Assignee shows correctly.** Backend returns resolved `assigneeName` on
  tasks/my-steps so team members no longer see a false "Unassigned". (E-03.)
- **#49 — Restrict completion to assignee.** Completion events gated to the step
  assignee; managers reassign-only; admin keeps an audited override. (E-03.)
- **#50 — My Tasks = mine + unassigned pool only.** Steps assigned to others no
  longer appear in any staff member's My Tasks. New **Unassigned Tasks report**
  (`/reports/unassigned`). (E-11, E-08.)
- **#55 — Step numbering.** Client step list renders a display index (1,2,3,4…)
  over visible steps, not the stored stepNumber (which can gap when steps are hidden).
- **#69 — Completed steps struck through.** Per client request (completed steps
  were confusing to identify), a completed step's TITLE renders with a subtle
  `line-through` (muted, decoration-1) in the shared step row — applies to both the
  client tracker and the internal list. Confined to the title text (icon + "Done"
  badge + layout unchanged) to keep the design language. e2e: `interactions.spec.ts`.
- **#66 — Continuous step numbering everywhere.** The stored `stepNumber` is a
  gappy internal identity (deleted steps leave holes: 1,4,5,7…). Every DISPLAY
  surface now shows a gap-free 1..N position over the ordered steps instead:
  Service **Step Settings** list, matter-detail subtitle, activity-thread headers
  (`ff7ba72a`), and the Service Detail **"Configured Workflow" diagram** nodes
  (`2519aa94`). Identity/state keys/transition targets are untouched.
  e2e: `step-settings.spec.ts` (list + diagram are 1..N; aria-labels keep gaps).
- **#53 — Client-approval → proceed.** Auto-advance + explicit "Client approval
  received, please proceed" notification to the next assignee. (E-07.)

### Reporting (E-08 additions)
- New reports: **SLA / Delay** (E13-S04), **Payment Overrides** (#58),
  **Professional / Group Mapping** (#62), **Unassigned Tasks** (#50).

### Workflow editor (E-10 write side)
- Full create/update/**delete** of workflow definitions (admin); delete refuses if
  matters still use the definition. Step-config now includes `clientVisible`,
  `checklistItems`, `allowDocUpload`, ETA, assignee (incl. CLIENT_ASSIGNEE).
- **Plain-language redesign for non-technical admins (2026-06-27).** The editor now
  speaks human, not engine: per step a **"What kind of step?"** picker (Work /
  Client action / Government wait / Payment checkpoint / Split into options /
  Final), a **"What happens next?"** section with **named step pickers** (no raw
  step numbers or event codes), **automatic-action toggles** (instead of free-text
  effects), and a **"Who does this?"** selector (team role / the client). Every
  field has an **ⓘ tooltip** (`components/common/FieldLabel.tsx`). "Phases" relabeled
  **"Stages"** (raw id/order hidden). Validation messages are plain-language
  ("…points to a step that doesn't exist"). A collapsed **"Advanced (raw)"** panel
  per step still exposes the underlying transitions/effects for power users. The
  underlying data model/engine is unchanged — purely a presentation layer.
- **Create a workflow from scratch.** "+ New workflow" on the Service Catalog page
  (admin) → `/workflows/new` opens the same editor in create mode (blank
  definition, pick the service it powers) → **Create** (`POST /api/workflow-definitions`).

### Per-step comments & attachments on the matter detail (2026-06-28)
- Expanding a step on the matter detail (Steps tab) now shows that step's **comments**
  (from the activity log, matched by from/to step) and its **document attachments**
  (filtered by `stepNumber`) with click-to-open download — for completed AND
  in-progress steps. A small "N comments · M files" hint shows on the collapsed row.
- Visibility follows existing rules: **staff** see everything; **clients** see only
  the client-safe activity (E12 whitelist) and documents the API already scopes to
  them — no new client-side data exposure. (E-04, E-05.)

### Platform fixes
- **Phase pointer** on the matter detail now advances as steps complete into a new phase.
- **Notification resolution.** In-app notifications carry an optional `stepNumber`;
  on step-done / matter-complete / matter-stopped, the related active notifications
  are auto-resolved (marked read, non-destructive). (E-07.)
- **#62 — Professional/Group mapping.** `professionalName` + `groupCompany` on the
  client profile + the mapping report. (E-09, E-08.)

### Email transport — E07-S02 (BUILT 2026-06-27)
- **Gmail SMTP transport** (`backend/src/services/emailService.js`) — Nodemailer →
  smtp.gmail.com:465 with an **App Password**. Env: `GMAIL_USER`,
  `GMAIL_APP_PASSWORD`, `EMAIL_FROM`, `FRONTEND_URL` (documented in
  `backend/.env.example`). **Safe no-op when unconfigured** (logs + skips; never
  throws / blocks a workflow action).
- **Mirrors all in-app notifications**: `createNotification` now resolves the
  recipient's email and sends a branded HTML + plain-text email (deep link to the
  matter), fire-and-forget. So every wired event (step ready, client action-needed,
  approvals, resubmission #60, doc review, matter complete, correction required,
  etc.) emails automatically.
- Also delivers the **account password-setup link** (was a SendGrid TODO in
  `userService`) and the **#60 resubmission** email via the same transport.
- To go live: set `GMAIL_USER` + `GMAIL_APP_PASSWORD` (App Password) in the backend
  env. Full e2e suite green (email no-ops under test).
- **Open refinement:** "mirror all" may be chatty for staff; could narrow to
  clients-always + staff-high-signal if noisy in practice.

---

*Document generated by Winston (BMAD Architect Agent) — 2026-05-31; change log appended 2026-06-27.*

### Website Theme C, round 4 — the firm accepts the alignment recommendation (#209) (2026-10-30) ✅ Released in v1.6.0-lt.10

The firm replied "Apply recommendation", adding that Home now looks right, and asked
for the Private Limited page and every Policies page to be fixed.

- **Home is unchanged** (pixel-identical at 1280px before and after).
- **Every other page:** paragraphs left-aligned, not justified; only a one-line
  description under a headline is centred, a longer one is left-aligned in a centred column.
- **Terms & Conditions:** heading centred, terms left-aligned with the numbers in a column.
- **Same Terms & Conditions on every service page** (the firm's follow-up, 30 Oct): the
  first pass reached only the Private Limited family, leaving the others' lists at the
  left under a centred heading. The rule now matches the section by class name, and the
  spec walks every route.
- **Policies:** the text sat in a narrow column at the left under a centred heading,
  with the right half of the page empty. Now one centred 720px column, title included.
- Not changed: testimonials stay the same block as Home, including its justified text,
  as the firm asked for one common bottom section. Live build untouched (Theme C only).
- Tests: `Frontend/tests/e2e/theme-alignment.spec.js`; all-routes with the switch on.

### Security: exact CORS allowlist (2026-10-31) ✅ Released in v1.6.0-lt.9

Any site on `web.app` or `firebaseapp.com`, and lookalike domains, could make credentialed
calls to the API. Ported Ambyflow's anchored allowlist by content. QA also allows
`https://localhost` and `http://localhost:5173` for the Android build. Not user-visible.
Tests: `backend/src/__tests__/corsOrigins.test.js`.

### Team members: no button they cannot use, and a dashboard they can load (2026-10-31) ✅ Released in v1.6.0-lt.9

From the firm's QA sanity report that team members could not close steps. The rule is
unchanged by decision: a team member completes a step only if they own the matter or
the step. The page offered the button anyway, and it failed with 403.

- **Step page:** a team member who owns neither sees no action buttons. An unassigned
  step says to ask a manager or admin to assign it.
- **Dashboard:** team members no longer load the admin/manager cockpit, whose reports
  returned 403. Admins and managers no longer see My Work twice.
- **My Tasks:** an unassigned step is no longer Available to a team member who owns
  neither it nor the matter. It stays with managers and admins until someone assigns it.
- Tests: `Portal/e2e/team-step-access.spec.ts`, `Portal/e2e/dashboard-cockpits.spec.ts`.

### Blog headline on one line (2026-11-01) ✅ Released in v1.6.0-lt.10

#209: "Discover Our Articles & News" now fits on one line at every width, sized to fit.
Tests: `Frontend/tests/e2e/theme-alignment.spec.js`.

### Pricing cards aligned like Private Limited on every page (2026-11-02) ✅ Released in v1.6.0-lt.10

#209, the firm on 2 Nov: "make the text alignment consistent with the Private Limited
pricing section". 49 of the 55 service pages with pricing cards had the plan name,
prices and the fees line left-aligned, because each page family names its card header
differently and the round-3 centring named only Private Limited's.
- Every family's header is now centred and its ribbon ("Most popular", "Up to 10
  employees") sits over the middle of the card. Feature lists stay a left checklist.
- Checked at 1440, 768 and 360 px: no ribbon wider than its card, no sideways scroll.
- Same day, after QA: five more families (Change Company Name, Change LLP Name,
  Society, Trust, Section 8) and the "(Popular)" ribbon of Add/Remove Director had been
  missed, because their prices carry no ₹ sign and the first check looked for one. The
  test now also finds a figure in an element named for a price.
- The firm then named the pages for a fourth plan: see the next entry.
- Tests: `Frontend/tests/e2e/theme-alignment.spec.js` ("Pricing cards read the same
  on every page").

### Supreme Plus on OPC and Trademark Registration (2026-11-02) ✅ Released in v1.6.0-lt.9

#209, the firm on 2 Nov, with a picture of each table: a fourth plan, "Supreme Plus", on
the OPC and Trademark Registration pages, as Private Limited has.
- OPC: Supreme Plus ₹24,999 (cut ₹32,999). The other three plans take the firm's new
  feature lists; Supreme becomes ₹14,999, the price the firm had already set in the portal.
- Trademark: Supreme Plus ₹21,999 (cut ₹32,499); the firm's new features and taglines
  on all four. The Odisha trademark page sells the same product, so it shows the same
  four plans (the catalogue generator refuses two pages with different plans for one
  product).
- Portal: `shared/pricing/catalog.json` regenerated, and the two new plans seeded into
  the QA catalogue (`seedPricing.js`, which adds missing plans and never overwrites a
  price the firm has set). They appear on the portal's Website Prices page on QA.
- ~~Not in the live catalogue yet.~~ Done 2026-11-03: the live catalogue was empty (the
  site showed each page's built-in plans), and QA's whole catalogue was copied to it.
  See the next entry.
- Confirmed the same day: OPC Supreme Plus starts "Everything in Supreme" (the table
  said Enriched), and the OPC cards say "Professional fee only • + 18% GST", the
  wording of the firm's OPC table. The trademark table keeps "+ Govt. fees & GST
  extra", as the firm's own trademark table does.
- Not done: #221 (Prior User pricing on the trademark plans) is a separate issue.
- Tests: `Frontend/tests/e2e/pricing-plans.spec.js`.

### Theme C live; live prices taken from QA (2026-11-03) ✅ Released in v1.6.0-lt.10

#209: the firm approved the test website on 3 Nov ("Approved").
- The production build now sets `VITE_THEME_C=true`. Payments (`VITE_PAYMENTS_ENABLED`)
  stay off in production. Checked locally with production's flags first:
  theme-alignment and pricing-plans, 24/24.
- **Prices.** At the user's word, the live `pricingCatalog` became an exact copy of QA's
  (61 products). QA's held ten prices the firm had changed in the portal, which the seed
  file does not have, so this was a copy, not `seedPricing.js`. The live
  `/api/public/pricing` now returns the same body as QA's.
- **Backup first.** A managed export (`gcloud firestore export`) is refused to the
  Editor account, so the live database was dumped document by document
  (every collection and subcollection, typed values) to
  `gs://legal-terminus-web-backups/2026-11-03-before-lt.10/`, with the script that made it.
  Checked against the live counts: every root collection and all 912 steps match.
  The bucket is new, private, in asia-south2.
- Before tagging, confirmed the three production hotfixes of October (`f59e0f34`,
  `06211e1f`, `4c4e1c0e`) are all on `main`.

### App traces off the live site; comment images open on Safari (2026-11-03) ✅ Released in v1.6.0-lt.11

The Android app (E-26) is still in development, so the user asked that nothing on the
website, the portal or in emails point to it.
- Checked first: no page, screen or email mentions the app. Two files did:
  `/.well-known/assetlinks.json` (made emailed account links open the app) and
  `/portal/webview-update.html` (the app's "update your WebView" page, reachable by URL).
- `assetlinks.json` is removed from the repo, but after the release `legalterminus.com` and
  QA still serve one: Firebase Hosting generates it from the Android app registered in the
  Firebase project settings (its SHA-256 fingerprints). Removing that is a project setting,
  left alone because the build in Play review signs in with the same registration.
- `webview-update.html` moved to `MobileApp/web/`; only the
  app build (`--mode mobile`) emits it.
- Kept, not user-visible: the app's origin on the production API and bucket, and the
  Capacitor code, which does nothing in a browser. Removing them would only break the
  build in Play review.
- Safari risk fixed: since `c2be951d`, "open full size" on a comment image opened its tab
  after an `await`, outside the click, which Safari blocks as a pop-up. The browser now
  opens it in the click. `Portal/e2e/comment-images.spec.ts` checks the tab opens during
  the click; it fails on the previous code.

### Technology Services page, with Infynia Labs (2026-11-04) — ✅ Released in v1.6.0-lt.12

The user asked for a new product: software development for the firm's clients — website,
payment gateway, business email, online store, apps — sold by Legal Terminus and delivered
by its technology partner Infynia Labs (https://infynialabs.com).
- New page `/technology-services` (`Frontend/src/Pages/TechServices`), a top-level
  "Technology Services" item in the main menu, SEO entry and sitemap row. It is built from
  the service-page family's markup (the Add-a-Director reference), so Theme C styles it
  with no new CSS — the user asked that it look like every other product page.
- Plans: Elemental and Enriched are catalogue product **SVC-062 `technology-services`**,
  priced from Website Prices in the portal and sold through the shared checkout (Buy Now
  shows only where `VITE_PAYMENTS_ENABLED` is on). ₹14,999 / ₹29,999 are placeholders
  for the firm to set. Supreme is custom, "Pricing on request", and opens the
  consultation form instead of the checkout. `serviceKey` is null: there is no portal
  service for technology work, so a paid order does not open a matter by itself.
- Leads from every form on the page go to `/api/contact` → the portal's Leads, labelled
  "Technology Services" (added to the website's service-name map).
- Why-us copy the user asked for: end-to-end ownership by Legal Terminus, and AI-native
  fast development and deployment. No counts are claimed. "View Portfolio" links to
  `infynialabs.com/#work` — the site has no separate portfolio page (/portfolio, /work
  and /projects are 404).
- Test: `Frontend/tests/e2e/technology-services.spec.js`.
- Payments on the live site followed in v1.6.0-lt.13 (next entry). Before that, the production API has no Razorpay keys (only
  the unused PhonePe secrets), so switching `VITE_PAYMENTS_ENABLED` on there would show
  Buy Now buttons that fail. Needs the firm's LIVE Razorpay key id, secret and webhook
  secret as `production` environment secrets, the webhook registered in Razorpay, and
  the deploy workflow change (a `.github/` change, so it is the owner's merge).

### Payments on the live site (2026-11-04) — ✅ Released in v1.6.0-lt.13

The owner switched "Buy Now" on for legalterminus.com. The firm's Razorpay LIVE Key ID,
Key Secret and webhook secret are `production` environment secrets (`RAZORPAY_*`), the
webhook `https://legalterminus.com/api/orders/webhook` is registered in the firm's
Razorpay account (payment.captured, order.paid, payment.failed, refund.processed,
refund.created), and `deploy-production.yml` now passes the keys to the API and builds the
website with `VITE_PAYMENTS_ENABLED=true`. Every product with catalogue prices sells online
from the release that carries this; paid orders wait for admin approval before a matter
opens (#212). The unused PhonePe variables are left in place.

### Technology Services on the home page and footer (2026-11-04)

The owner asked for Technology Services to be visible from the home page, not only the menu.
- A home tile directly above the PDF tools tile (`HomeTechServicesCta`): a light twin of the
  PDF tile (same `hpt-*` layout, `hpt-cta--tech` variant, Theme C overrides in
  `src/theme/home.css`), linking to `/technology-services`.
- "Technology Services" added last in the footer's Service Links column.
- Fix: the top menu set `fontWeight: 700` on every link without a dropdown, meant only for
  Home (May 2026). Technology Services is the second such link and turned bold. Now only Home.
- Tests added to `Frontend/tests/e2e/technology-services.spec.js`.

### Pay Now for the amount due, and the payment checkpoint follows the ledger (2026-11-04, #220)

**Pay Now (#220).** On a part-paid matter the client sees "Pay Now ₹<amount due>" in the
Payments tab. It opens the same Razorpay checkout as the website; the amount is the
matter's amount due, computed by the server — the client cannot change it. Once the
gateway confirms, the payment is added to the matter's payment history by itself, the
amount due and status update, and admins/managers are notified. Admin/manager can switch
Pay Now off (or back on) per matter in the same tab; it is on by default. Details in
architecture.md, "Website orders and payments".
- A matter with nothing paid yet gets no Pay Now: the issue asks for part-paid matters.
- Paying does not advance a payment checkpoint step by itself; staff press Mark as Paid.
- Tests: `backend/src/__tests__/payNow.test.js`, `Portal/e2e/pay-now.spec.ts`.

**Security fix ported from Ambyflow (audit F-01, 2026-10-04).** "Mark as Paid" is now
admin/manager only and checks the payment history; a typed status is ignored. Before,
any team member on a matter could mark it fully paid without a payment recorded. Team
members now see "Waiting for payment to be recorded." instead of the button.
- Tests: `Portal/e2e/payment-gate-ledger.spec.ts`; `step-execution.spec.ts` records the
  balance before Mark as Paid.

### GST return reminders: a matter and an email every period (2026-11-04, #219)

The firm asked for GST return filing to run itself: a client set to Monthly gets a new
matter on the 1st of every month, for the month just ended, and an email asking for its
sale, purchase, bank and expenditure details with the GSTR-1 and GSTR-3B due dates.
Quarterly clients get the same on 1 July, 1 October, 1 January and 1 April for the quarter
just ended (financial-year quarters). Design in architecture.md, "GST return reminders".
- Set per client in the client form: "GST return filing" — Not filed by us / Monthly /
  Quarterly. It starts from the next 1st; choosing it never opens back-dated matters.
- Two editable templates (monthly, quarterly). The subject is "<Company> - GST Return -
  September 2026" / "… - Q2 2026-27". Period, due dates and company stay automatic after
  editing. Quarterly due dates (13th, 24th) were added to the Statutory Calendar.
- The matter uses the existing "GST Return Filing (Monthly)" service (`gst-returns`), or
  `gst-returns-quarterly` for quarterly clients once the firm creates one. It is opened
  unpaid, so it waits for admin approval like a recurring matter; the email goes out when
  it opens.
- Documents now accept .csv, .json, .txt and .zip.
- Open: there is no Cloud Scheduler job, so a period opens on the first API request on or
  after the 1st (any portal or website traffic). A scheduler call to
  `/api/internal/run-gst-returns` would make it run at a fixed time.
- Tests: `backend/src/__tests__/gstReturns.test.js`, `Portal/e2e/gst-returns.spec.ts`,
  `matter-payments-docs.spec.ts` (#77 upload types).

### Chat: edit and delete messages, confirm before sharing (2026-11-05)

A staff member's shared message reached a client with two stray lines pasted into it
(writing-assistant suggestions), and there was no way to fix it: the text had to be
changed in the database by hand. Design in architecture.md, "Chat: editing, deleting
and confirming a shared message".
- The matter tab "Discussion" is now **Chat** (the default email wording follows).
- The author of a message, or an admin, can edit or delete it. An edited message shows
  "· edited"; a deleted one leaves "This message was deleted" in its place. Neither sends
  a notification or an email.
- Before a staff message shared with the client is sent, a preview shows exactly what
  will go out and says it will be emailed and cannot be recalled.
- Tests: `Portal/e2e/discussion.spec.ts` (three new tests); other specs use the new tab
  name.

### Service editor keeps conditions, forms and actions; GST runs at 09:00 (2026-11-05)

- **Service editor.** Saving a Service silently dropped each step's condition ("only
  when the client has GST"), client form and actions (notify, send email). The editor
  offered them and the engine runs them, but the API schema did not list them. Ported
  from Ambyflow, with its save-time checks: a condition whose operator cannot apply,
  or a form that could not be filled in, is refused with a message naming the step.
  Services saved before this have none of these settings and need re-entering.
- **GST timing.** A Cloud Scheduler job (`lt-gst-returns-daily`, asia-south1) calls
  `/api/internal/run-gst-returns` at 09:00 India time every day. It signs in as its own
  service account, `lt-scheduler@`, which holds no project roles; the API checks the
  Google-signed token, so no shared secret exists. The traffic fallback now also waits
  until 09:00 India time. Before, a period opened with the first request after midnight.
- Tests: `serviceStepSchema.test.js`, `schedulerAuth.test.js`.

### Managers can change website prices (2026-11-05, #241)

- Settings → Website Prices was read-only for a manager. A manager can now change and
  save prices exactly as an admin can, and the website picks the change up the same
  way. Team members, clients and professionals still cannot open the screen or call
  the API (`PUT /api/pricing/:productKey` now allows `admin, manager`).
- Tests: `Portal/e2e/pricing.spec.ts` (a manager saves a price through the API and the
  screen; other roles still 403).

### Refund log; the client dashboard before approval (2026-11-05, #240, #242) ✅ Released in v1.6.0-lt.18

**Refund log (#240).** Admins and managers record a refund under a matter's Payments →
**Refund History** — reason, refund amount, initiation date, transaction id, status
(Initiated, Processing, Successfully Credited, Failed) — and move the status on by hand.
The client name, matter and payment amount come from the matter. A refund of a website
order that was never approved is recorded on the order (Website Orders → Details), and
stops it being approved. The client sees their matter's refunds read-only and a fifth
**Refund** card on the dashboard when they have one. Design in architecture.md, "Refund
log and the client dashboard before approval".
- Not built: refund automation. Razorpay's refund API is not connected; the refund is
  made in Razorpay or at the bank and recorded here.
- Decision: a refund does not change the payment history. Amount paid stays what was
  received; the log shows net received beside it.
- Refund total never exceeds the amount paid (server-checked). Credited needs the
  transaction id. Credited and Failed are final.

**Client dashboard before approval (#242).** A client who paid on the website and has no
matter yet sees Payment status, Matter status, Amount paid and Service requests with a
Pending approval notice, never ₹0 due or progress. After approval the usual four cards
return on the next refresh. A client with matters sees a "Waiting for approval" list. A
service cancelled and refunded before approval shows as Refunded with amount, status and
reason (the open question in #242), and the notice reads "Service cancelled".
- New endpoint `GET /api/orders/mine` (the client's own orders, from the sign-in).
- Tests: `backend/src/__tests__/refunds.test.js`, `Portal/e2e/refunds.spec.ts`.

### Additional payment requests with a government fee breakup (2026-11-05, #222)

The firm asked to request more money from a client on a matter — usually government
fees — with the fees listed one by one, and for the client to pay the total online.
Design in architecture.md, "Website orders and payments" → "Additional payment requests".
- In the matter's Payments tab, staff press **Request additional payment**, add fees
  (name, description, amount), add or remove them, see the total and send. Any member of
  staff can send; team members get a "Payment requests" tab that shows only the
  requests, never the matter's figures or payment history.
- The total is always the server's sum of the fees; a total sent by the page is refused.
  A sent request is added to the matter's total cost, so the amount due includes it.
  A matter with no total cost cannot be sent a request.
- The client is told in the portal and by email, sees every fee and the total, and pays
  with **Pay ₹<total>** through Razorpay. The payment lands in the payment history by
  itself and the request shows as paid. Pay Now now offers only the rest of the amount due.
- Admin/manager can cancel an unpaid request (it comes off the total cost) or record it
  as paid when the client paid some other way. A request is paid once: a second payment
  for it is not added, and admins/managers are told.
- No GST is added: the fees are charged as entered.
- Open: a request paid by hand while the client has a Razorpay checkout open leaves that
  payment, if completed, unapplied (staff are told, to refund it). Editing the total cost
  by hand afterwards can remove a request's amount from it; the firm should change fees
  by cancelling and re-sending the request.
- Tests: `backend/src/__tests__/paymentRequests.test.js`,
  `Portal/e2e/payment-requests.spec.ts`.

### Website cart: several services, one payment (2026-11-05, #244) ✅ Released in v1.6.0-lt.18

The firm asked for an Add to Cart on the website: choose several services, review them, and
pay for all of them in one checkout. Design in architecture.md, "Website orders and
payments" → "Cart".
- "Add to Cart" sits beside "Proceed to Checkout" on a plan's summary, on every service
  page. A cart icon with a count is in the header; `/cart` lists each service with a plan
  picker, Remove, and the price, GST and total, and "Checkout — pay ₹…" opens the usual
  checkout for the whole cart.
- One plan per service (the plans are tiers; picking another swaps it), no quantity, at
  most 10 services. The cart is kept in the browser and emptied once paid. Shown only where
  online payment is on.
- The server prices every line from the catalogue; the order total is their sum and is
  paid once through Razorpay. One approval under Website Orders opens one matter per
  service; a service with no workflow is left for staff to open by hand. A one-service
  order is stored and handled exactly as before.
- The confirmation page, the confirmation email and Website Orders list every service.
- Tests: `backend/src/__tests__/orderItems.test.js`; `Portal/e2e/orders.spec.ts` (three
  "#244" tests: server pricing and refusals, one approval opening N matters, a line with
  no workflow).
- Open: no Frontend Playwright test for the cart page itself (the website suite only
  checks that pages render); a cart order cannot be partly refunded — a refund is for the
  whole order, as before.

### Website cart page opens directly; website builds again (2026-11-06, #244)

- `/cart` had no hosting rewrite, so opening or reloading it went to the home page
  (only clicking through inside the site worked). Both hosting configs now send `/cart`
  to the app, like `/payment/result`.
- Dependabot #235 moved `@vitejs/plugin-react` to 6, which needs vite 8; the site is on
  vite 7, so `npm ci` failed and so would the next website deploy. Back on 5 until vite 8
  is its own change.

### Coupon codes at the website checkout (2026-11-06, #256, #257, #260) — E-27 ✅ Released in v1.6.0-lt.19

- Admins and managers create coupon codes under Settings → Coupons: a percentage or a fixed
  amount; for every service, for chosen services only, or for orders above an amount; usable
  once (by one payment, then off for everyone) or between two dates (7 days, 30 days or chosen
  dates, India time). They switch codes on and off and can delete one nobody has used.
- At checkout on the website the client types a code; the server checks it and shows the
  original price, the discount, the GST and the total, and the order is charged that. The
  discount comes off before GST. A code that does not fit says why in words, and the client
  can always pay without it.
- A one-time code is held by the checkout that applied it for 30 minutes, and used up when
  that order is paid — inside the same transaction that marks it paid, so it counts once.
- Reports → Coupon & Discount lists every use with its own figures, uses per coupon, a date
  filter and CSV. Website Orders, the payment result page and the confirmation email show the
  discount.
- Tests: `backend/src/__tests__/coupons.test.js`; `Portal/e2e/coupons.spec.ts`,
  `auth-rbac.spec.ts`; `Frontend/tests/e2e/cart.spec.js`.
- Open: no browser test of the website checkout's coupon field (needs a signed-in website
  session); a payment held for review does not use up its code.

### Trademark user type: Proposed to be Used or Prior User (2026-11-06, #221) — E24-S07 🔄 On QA

- The trademark page asks "Proposed to be Used" or "Prior User" above its four plans. Prior User
  adds ₹2,500 (the firm can change it under Website Prices) to every plan at once, before GST.
- 7 Nov (owner): the page starts on **Proposed to be Used**, so Buy Now goes straight to checkout;
  the hint under Prior User says what the surcharge pays for ("Includes preparing your user
  affidavit and evidence of use" — the affidavit rule 25 of the Trade Marks Rules, 2017 requires
  when earlier use is claimed). The default applies only while the catalogue still offers that
  answer; otherwise nothing is chosen and Buy Now asks, as before. A cart line saved without an
  answer still has to be answered in the cart.
- The server adds the surcharge from the answer's id; the browser never sends a price. Works for
  Buy Now, the cart (which keeps and shows the answer) and coupons. Website Orders and the matter
  opened on approval show the user type.
- Catalogue: a generic one-question `choice` on a product (`pricing.service.js`); the question is
  in `scripts/build-pricing-catalog.py` (`CHOICES`) and `shared/pricing/catalog.json`. Stored
  products without it are read with the seed's question, so no seed run is needed to deploy;
  `npm run db:seed:pricing` stores it, keeping any surcharge the firm set.
- Open: the Elemental badge "★ PROPOSED-TO-BE-USED" and the answer hints need the firm's sign-off.

### Technology Services: Request Portfolio instead of View Portfolio (2026-11-10, #243) 🔄 On QA

The firm does not want the Technology Services page to send visitors to infynialabs.com for the
portfolio (#243). The page's "View Portfolio ↗" button opened `infynialabs.com/#work` in a new tab.

- The button is now **Request Portfolio** and opens the existing consultation form in a popup
  (title "Request Portfolio", button "Request Portfolio"). The lead is recorded like any other from
  this page (`source: technology-services`) but its subject and message start with
  "Portfolio request", so staff see what was asked for.
- Two other places on the page pointed visitors at the same portfolio: the note's "portfolio" link
  now reads "request the portfolio" and opens the same form; the FAQ "Where can I see Infynia
  Labs' past work?" now says to use the Request Portfolio button. The plain `infynialabs.com`
  credit link in the note, and the footer's "Developed by … InfyniaLabs" credit, are unchanged.
- `ConsultationForm` / `ConsultationModal` gained two optional props, `request` and
  `submitLabel`; every other use is unchanged.
- `tests/e2e/technology-services.spec.js`: the old "portfolio opens in a new tab" test is replaced
  by two that open the form, submit it (intercepted) and check the lead and that no tab opens.
  Not fixed here, failing before this change too: "the menu item is not bold" in the same spec,
  and two lint errors in its header (`document`, `process` globals).

### Unused website components removed (2026-11-06)

- 512 files under `Frontend/src` (old page versions, components no route renders, their
  images) were not reachable from `src/main.jsx` by any import. They misled work on
  #221: an old trademark component with a ₹1 price and a hidden Buy Now was mistaken
  for the live page. Removed.
- Proof of no change: the website built byte-for-byte identical before and after
  (`vite build`, `diff -r` of the two outputs is empty).
- **Kept on purpose:** the CSS files of the removed components (`src/Components/*/*.css`),
  because `scripts/theme/fanout.py` groups every component stylesheet to generate
  `src/theme/families.css`, and some live classes get their Theme C rule only through a
  group a dead stylesheet belongs to. Dropping them and regenerating would restyle live
  pages. `src/theme/ref/`, and `src/data/urlMap.js` (the #175 URL record), stay too.
- Not user-visible.

### Completed matters stay listed; Clients list and renamed clients (2026-11-10, #275, #277) ✅ Merged (PR #283), on QA

**#275 — completed matters disappeared from the Matters list.** The Matters page asked
`GET /api/tasks` for one page — the 25 most recently updated matters — and filtered that
in the browser. A completed matter dropped off once 25 others were touched after it, and
"Status: Completed" found only those still in the first page. The admin dashboard's
"Awaiting approval" and "Active" counts were taken from the same 25 rows.

- The Portal now reads every page (`fetchAllPages`, `getTasks()`); the background
  refresh is 60 s instead of 15 s. The list opens filtered when reached by a dashboard
  link (`/tasks?status=completed`), which it ignored before.
- Same for every staff role: admin and manager used the paged query; team members,
  clients and professionals already got everything in one response.
- `scripts/backfillTaskUpdatedAt.mjs` (dry run by default): an ordered query leaves out a
  matter with no `updatedAt`. QA dry run: 5 matters, all fine. Not run on production.

**#277 — new clients missing from the Clients list; a rename did not reach matters.**
- The Clients page read one page of 100 clients, ordered attention-first then by name, and
  never the next — a new client (no attention signals) late in the alphabet was not on it
  once the firm had over 100 clients. It now reads every page (`/api/clients` allows 500
  per page). Saving a client also refreshes the cached Clients list, which was cached for
  30 s and not told about a new client.
- `clientName` on a matter is a copy made at creation and was never refreshed. A client's
  name change (staff edit, the client's own profile, re-adding an existing client) now
  rewrites it on all their matters (`services/clientName.service.js`); `updatedAt` is not
  touched. Matters where they are only an additional contact (#188) keep their owner's
  name. Refunds, website orders and sent notifications keep the name of the time.
- `scripts/syncClientNamesOnMatters.mjs` repairs matters renamed before this (dry run by
  default). QA dry run: 0 to update, 4 already right, 1 matter with no client profile.
  Not run on production.

Tests: `backend/src/__tests__/clientName.test.js`; Playwright
`Portal/e2e/matters-and-clients-lists.spec.ts`. User-visible: yes (lists, names).

**Follow-up found before release (2026-11-10): sign-in wrote the email over a client's name.**
Previewing the one-off repair on the live database (`syncClientNamesOnMatters.mjs`, dry run)
showed three clients whose profile name had become their email address. Cause: `POST
/api/auth/register` runs on EVERY sign-in, the sign-in page sends `fullName: displayName ||
email`, and an email-and-password account has no displayName — so every such sign-in merged the
email over the real name (and blank `mobile` / `businessName` / `state` over saved ones). With
#283's rename sync this would have renamed all of that client's matters to their email on each
sign-in. Fixed before #283 reached production:
- `services/signInProfile.js` (`buildSignInProfile`): for an existing user, sign-in fills a field
  only when the profile has nothing there (for the name: nothing, or only an email) and the value
  sent is real; a new user is created as before.
- `clientName.service.js` `clientRealName`: the rename sync and the repair script never take an
  email or an empty name; such matters keep the name they have.
- Live preview after the fix: 26 matters would be updated, 25 already right, 4 left alone (the
  three email-named clients and one matter with no client profile). Not applied yet.
- Still to repair by hand or by decision: the three live client profiles whose name is now an
  email address (their real name survives on their matters).


### TDS Sheet in Worksheets; dropdown choices staff can edit (2026-11-10, #280) — E18-S10 🔄 In review

The firm asked for its TDS register as a sheet under Worksheets, "following the uploaded Excel format
… do not copy the GST Sheet columns", with the yellow columns as dropdowns whose values Admin,
Manager and Team can add, edit and remove. Design in architecture.md, "Worksheets" → "Dropdown
choices", "Row numbers", "TDS Sheet".
- **Columns, read from the image attached to the issue, in its order:** Sl. No., Company Name,
  **Assigned to**, **Checker**, **Client**, TAN NO, USER ID, Traces Password, IT Password, **TDS Data
  Received**, **Excel Prepared**, **Final Excel Mail to Client**, **Challan paid by client**, SALARY
  (Form 138) FILING DATE, NON-SALARY (form 140) FILING DATE, SALARY (Form 138) PR NO, NON-SALARY (form
  140) PR NO, STATEMENT STATUS 26Q (Form 140), STATEMENT STATUS 24Q (Form 138). Bold = yellow in the
  file = dropdown. The two filing dates are date columns; everything else is text.
- **Sl. No.** is the row number of the sheet as shown (after filters, search and sort), also in the
  download; it is not stored, and an upload skips it.
- **Dropdowns:** Assigned to, Checker and Client start empty — the firm adds its people and clients
  under **Edit dropdowns**; the four status columns start Yes / No. Edit dropdowns works on every
  dropdown column of every worksheet and Trademark Report, for admins, managers and team members.
  A choice that is renamed or removed stays on the rows that already hold it.
- **Upload** matches rows by TAN NO (one row per TAN). The image's PR numbers display as
  "75230960006822400%" — an Excel percentage format on a 15-digit number; the upload reads the number
  and keeps it whole as text.
- **Open questions for the firm:**
  - "Form 138" / "form 140" are kept exactly as in the file; are they Form 24Q (salary) and 26Q
    (non-salary)? The upload accepts either spelling.
  - One row per TAN: if the firm keeps a separate sheet per quarter, a Quarter column (and TAN +
    Quarter as the key) is needed — otherwise uploading Q2 updates the Q1 rows.
  - Traces and IT passwords are stored as plain text visible to every admin, manager and team member,
    as in the firm's Excel file. The GST Sheet left them out deliberately (#217). Should they be
    masked or restricted?
  - Should "Assigned to" / "Checker" list the portal's staff automatically instead of a typed list?
- Tests: `backend/src/__tests__/worksheetEngine.test.js` (5 new); `Portal/e2e/worksheets.spec.ts`
  (columns and buttons; a team member adds a choice and uses it in a new record; upload in the firm's
  layout; clients refused, non-dropdown column refused). Run locally against QA on 2026-11-10: worksheets.spec 13/13 passed.

### TDS Sheet: Assigned to and Checker list the portal's staff (2026-11-19, #280) — E18-S10 🔄 In review

The firm answered the four questions on 11 Nov: (1) "Form 138" / "form 140" are correct — no change;
(2) one row per TAN — already how the upload works (key `tan`), no change; (3) the Traces / IT
password columns stay visible to Admin, Manager and Team — no change; (4) **Assigned to** and
**Checker** should list the portal's staff automatically. Only (4) is code. Design in
architecture.md, "Worksheets" → "Staff columns".
- New field type **`staff`**. Assigned to and Checker are `staff` columns: the picker lists the
  active admins, managers and team members by name (never clients or professionals; seeded e2e
  accounts are hidden outside test runs). The row stores the person's **uid**; the grid, search,
  filters, sort and Download Excel show the **name**. A deactivated colleague still shows by name on
  the rows that hold them, but is not offered for new picks.
- **Edit dropdowns** no longer lists these two columns (`PUT …/options/assigned_to` → 400 "not a
  dropdown column"). The firm's typed list for them (`optionOverrides.assigned_to/checker` on live)
  is left in the config and ignored.
- **Existing rows on live keep what they hold.** A name typed before this change is not a uid; it
  shows as written (and filters together with the same person's picked rows, since both read as the
  same name). Picking the person on the row, or uploading the sheet again, turns it into the person.
  No data migration.
- **Upload:** a cell is matched to a person by display name (case and spacing ignored) or email;
  active staff first, then former staff. A cell that matches nobody — or two people of the same
  name — is **kept as written** and listed in the preview's "cells were kept as written" warnings,
  the same way untidy dates are. Download → upload round-trips (the download writes names).
- **Manual edits** must pick an active staff member (`400 Pick a person from the "Assigned to"
  list.`); clearing is allowed.
- The GST Return Filing sheet's **Assign Person** is unchanged: the matter sync writes the matter's
  assignee there as a name, so making it a staff column is a separate change, not the same mechanism.
- Tests: `backend/src/__tests__/worksheetEngine.test.js` (6 new, 3 adjusted to use Client as the
  editable list); `Portal/e2e/worksheets.spec.ts` (the Edit dropdowns list omits Assigned to /
  Checker; a team member picks a staff member, the row shows the name and stores the uid; upload
  matches a name in capitals, keeps an unknown name with a warning; typed name refused by the API;
  options on Checker refused).

### GST Return Filing sheet under Reports, kept up to date from the GST matters (2026-11-10, #279) — E18-S11 🔄 In review

The firm asked for a GST Return Filing sheet under Reports (not Worksheets), filled automatically
from the GST workflows, editable by hand, with a Monthly / Quarterly dropdown "similar to the
Marketing Report section" whose views do not mix. Design in architecture.md, "GST Return Filing
sheet".
- **Columns, read from the image attached to the issue, in its order:** Sl. No., GST Return Clients,
  **CONSTITUTION**, GSTN No, Mail ID for data collection, GST User ID, GST Pswd, Contact No., **Assign
  Person**, Current Status, **Data Received**, **Tally/ Excel Prepared**, Date of GSTR-1 Filing,
  **GSTR-1 Filed Mail**, **GSTR_2B Reco Mail to Client**, **Additional Data or Confirmation Received
  from Client**, **Challan Mail to the client**, **Challan paid by client**, **Annual Working Sheet
  Update**, Date of GSTR-3B Filing, Completion Check (shaded pink, not yellow — kept as text), Remarks.
  Bold = yellow = dropdown (Constitution: Company, Partnership, Proprietorship, OPC, LLP, Section 8;
  Assign Person: empty, the firm adds its people; the rest Yes / No — all editable under Edit
  dropdowns). We added **Return Period** and **Matter** at the end.
- **What a row is (decision):** one client's return for one period. The firm's image shows one
  client per row with per-return status columns, so a register without a period would overwrite
  last month's status with this month's. Alternative considered: one row per client with the
  current period's status only (simpler, but the history the firm keeps month by month would be
  lost). Upload matches rows by GSTN No + Return Period within the view.
- **From the workflows (decision):** a matter of a linked GST service gives one row; client details
  from the client's profile; Current Status = the current task; Assign Person = who holds it; each
  status column = "Yes" (or the date, for the two filing dates) once the task whose NAME says so is
  completed — e.g. a task named "GSTR-1 filed" fills Date of GSTR-1 Filing; Completion Check = Done
  when the matter is completed. A workflow without such a task leaves that column to people. The
  live GST services' task names were not available to us (QA has none) — the name rules are in
  `gstReturnSheet.service.js` and are listed in the open questions.
- **Edits vs the workflow (decision): last change wins** per cell. A typed value stays until the
  workflow changes that cell, then the workflow's value shows. Alternatives: workflow always wins
  (typed values on derived columns would be lost at the next sync) or typed always wins (then "any
  updates made to workflow data should automatically reflect" would fail for edited cells).
- **Monthly vs Quarterly:** from the matter's GST period (#219), else its service, else the client's
  GST return setting. A record is in one view only; keys, uploads and edits never cross.
- **When it updates:** each time the sheet is opened (at most every 15 seconds), reading only the
  matters changed since the last time. A change to the client's profile (new GSTIN) shows once the
  matter next changes.
- **Indexes to deploy with the release:** `tasks (serviceKey, updatedAt)`, `worksheetRecords (book,
  sourceMatterId)`. Without the first, the sheet still works but only re-reads the newest 200 GST
  matters.
- **Open questions for the firm:**
  - Confirm "one row per client per month / quarter". If the firm wants one row per client showing
    only the current period, the model changes.
  - Name the tasks of your GST Return Filing services the way the columns read (e.g. "Data received",
    "Tally / Excel prepared", "GSTR-1 filed", "GSTR-1 filed mail", "GSTR-2B reco mail", "Additional
    data / confirmation", "Challan mail", "Challan paid", "Annual working sheet", "GSTR-3B filed"), or
    tell us your names and we map them. Or should each column be mapped to a task in the service
    settings instead of by name?
  - Completion Check is shaded differently in the file: should it be a dropdown, or set by the
    portal only when the matter is completed (as now, plus typing)?
  - Assign Person: should it list the portal's staff automatically?
  - GST Pswd is stored as plain text visible to all staff, as in the file — mask or restrict?
  - Renaming a dropdown choice does not rename it on existing rows — should it?
- Tests: `backend/src/__tests__/gstReturnSheet.test.js` (13: columns, exclusive keys and uploads,
  derivation, step-name matching, period and frequency, last change wins);
  `Portal/e2e/gst-return-filing.spec.ts` (dashboard tile, dropdown and columns; a matter's row
  follows its workflow and a typed cell yields to the next workflow change; a manual Quarterly row
  stays out of Monthly and is 404 through it; Constitution choice added by a team member; client,
  team and validation guards). Run locally against QA on 2026-11-10: 5/5 passed (the new tasks index is not on QA, so the sync used its fallback); trademark-reports.spec 8/8 still pass.

### Matter steps and Chat fixes (2026-11-14, #293, #295, #296, #297) 🔄 In review

**#293 (1) — the team member assigned on a GST matter got no email.** Root cause: a matter
created with no payment — every GST return matter the #219 sweep opens, every #167
recurring copy, any matter created as "No payment" — waits in `pending_admin_approval`.
Creation tells only the admins, and approving it told only the matter's creator (for GST:
`system:gst-returns`, nobody). The people the first step is assigned to were never told, at
creation or at approval. A paid matter skips approval and was announced at creation —
hence "especially matters with no payment".
- `services/stepAssignmentNotice.service.js`: one "this step is yours" notice, used at
  creation, at approval (new) and on every move to an internal step.
- It now reaches every assignee of a shared step (#192); creation and transitions told
  only the primary assignee.
- `notify()` skips `system:*` recipients.
- Not changed: a matter whose first step is the CLIENT's is not announced to the client
  at approval (the client already got the matter-created / GST email when it opened).
- Tests: `backend/src/__tests__/stepAssignmentNotice.test.js` (8).

**#296 — payment messages out of the Steps tab (supersedes #293 part 2).** Two things showed
there: the amber, blinking "Part payment received" banner (client and staff), and the
payment entry ("Payment received: ₹1000 via UPI. ₹0 remaining of ₹2000.") as the current
step's "From the previous step" note — which reached team members, who must not see
figures (#148). Both are gone for everyone; the Payments tab is unchanged. Because #296
removes them for all roles, #293's "only Admin and Manager" ask is met in the Steps tab.
- `shared/payments/ledgerEvents.js`: the event types that carry payment figures, used by
  the Portal and the API.
- The API also stopped returning those entries in a team member's or professional's
  activity feed; admins and managers keep them in the history.
- Tests: `backend/src/__tests__/paymentLedgerEvents.test.js` (4); Playwright
  `Portal/e2e/payments-not-in-steps.spec.ts`. User-visible: yes.

**#295 — Chat in the mobile app: name, Send button, 5,000 words.**
- **Rename:** the Portal tab has been "Chat" since 2026-11-05 (v1.6.0-lt.17), everywhere
  — website and app, because the app renders the Portal. A phone app built before that
  still shows "Discussion" until the next app build. Portal-wide is the right scope: an
  app-only name would make the same screen read differently on the website. The last
  user-visible "discussion" (the load-error message) now says "chat".
- **Send button:** the Chat card had a 70% height cap and the text box grew without
  limit, so a long message pushed Send out of the card, where the fixed bottom navigation
  covered it. Now the thread carries the cap, the text box stops at about a third of the
  screen and scrolls inside, Send is kept in view while typing, and the bottom navigation
  steps aside while the composer has focus on a phone. Send is a 44px target.
- **5,000 words:** Chat messages only; step comments and notes stay at 1,000. One copy of
  the numbers in `shared/richText/limits.js`, read by the API and the editor. A message's
  edit history is trimmed oldest-first so a long, often-edited message stays under
  Firestore's document limit.
- Tests: `backend/src/__tests__/richTextWordLimit.test.js` (+4),
  `chatMessages.test.js` (3); Playwright `discussion.spec.ts` (+2, a 390px phone screen),
  `comment-editor.spec.ts` (5,000-word boundary). User-visible: yes.
- Not verified on a device: the Playwright check uses a 390x520 browser window to stand
  in for a phone with its keyboard open.

**#297 — Chat edits are announced; only the author can edit; darker sent bubble.**
- An edit is announced exactly like a new message, through one shared path
  (`services/chatMessageNotify.service.js`): a staff edit of a message the client can see
  emails the client (and the matter's CC addresses); a client's edit emails the matter's
  owner and the people on its current step, or the admins. The email says the message was
  edited and carries the new text — two new editable templates, "Client — Chat message
  edited" and "Internal — A client edited a message". An internal staff note tells only
  colleagues @mentioned for the first time. One bell notification and one email per
  person; an unchanged save sends nothing (checked in a transaction).
- **Bug fixed:** staff, admins included, could edit a client's message (the 2026-11-05
  rule let an admin edit anyone's). Edit is now the author's only — the Edit icon shows
  only on your own messages and the API refuses anything else with 403, judged from the
  signed-in user, not the request. **Decision:** an admin can still DELETE any message as
  moderation; the issue asked only about editing. Say if admins should lose that too.
- Sent bubbles are a darker green (`emerald-100`, visible edge) for contrast on white.
- Tests: `backend/src/__tests__/chatMessages.test.js` (+9: edit rights, the API check,
  edit emails for both directions, no internal leak, new-message wording unchanged,
  templates); `singleEmailPerEvent.test.js` now guards the shared service. Playwright
  `discussion.spec.ts` (edit notifies once, client edit reaches the owner, edit rights by
  role, no Edit on a client's bubble, bubble colour). User-visible: yes (emails, Edit
  icon, colour).


### Website cart: quantities per service (2026-11-14, #244) 🔄 In review

The firm asked (2026-11-12) for + and − on each cart line, Flipkart-style, so a client can
buy several units of one service — "3 Trademark Registrations" — without going back to the
service page. Design in architecture.md, "Website orders and payments" → "Cart" →
"Quantities".
- Each cart line has − / quantity / +. − stops at 1 (Remove takes the line out); + stops at
  **10 of a service** and **20 services in all** (the server refuses more, too). The line
  shows its total and the unit price ("₹9,499 each"); the summary's price, GST, the cut-price
  saving and the total follow the quantity. The header count is the number of units.
- Every unit is a service of its own: the server prices each one from Website Prices
  (GST per unit, and a coupon's discount spread over the units), and the order total — the
  figure Razorpay is asked for and every payment is checked against — is their sum.
- One approval under Website Orders opens **one matter per unit** (3 units → 3 matters),
  each fully paid with that unit's share; approving again, or Try again, never opens more.
  A unit whose service has no workflow is listed for staff to open by hand.
- Website Orders, the confirmation page and the confirmation email show "× 3" and the line
  total. Carts saved in a browser before this load with 1 of each; orders stored before it
  are read as 1 of each.
- Tests: `backend/src/__tests__/cartQuantity.test.js` (caps, pricing, coupons, settlement,
  one matter per unit, old orders); `Portal/e2e/orders.spec.ts` (two "#244 quantity" tests);
  `Frontend/tests/e2e/cart.spec.js` (+/−, caps, 360px). Playwright not run by the author.
- Open: Buy Now on a service page still buys one; quantities are set in the cart. A refund
  is still for the whole order.

### Convenience fee on online payments: Razorpay Customer Fee Bearer (2026-11-14, #276) 🔄 In review — waits on Razorpay

The firm chose Option 1 (2026-11-12): Razorpay itself works out the convenience fee for the
payment method the client picks and adds it at checkout, for website orders (cart included)
and Pay Now / payment requests. Shown to the client only at checkout. Design in
architecture.md, "Website orders and payments" → "Convenience fee".
- We never add a fee: our totals and the Razorpay order stay price + GST.
- A payment settles when its verified amount is the amount due, or the amount due + the fee
  Razorpay reports for that payment (read from Razorpay's API or the signed webhook, never
  from the browser; at most 10% of the order, or ₹25 on a small one). Anything else is held
  for review, as before.
- The fee is recorded on the order (`convenienceFee`, `convenienceFeeTax`, `gatewayAmount`)
  and shown to staff under Website Orders as "Convenience fee (paid by client)". The matter
  is credited the amount due only; client receipts, order history and emails do not show it.
- **Owner action:** ask Razorpay to enable Customer Fee Bearer on the TEST account (QA) and
  the LIVE account. Until then nothing changes.
- Tests: `backend/src/__tests__/convenienceFee.test.js`; Playwright (not run by the author):
  `Portal/e2e/orders.spec.ts` "#276", `Portal/e2e/pay-now.spec.ts` two "#276" tests, using
  the simulator's `success_fee` / `fee_webhook` / `fee_mismatch`.
- Open: Razorpay's docs do not say in so many words that the payment `amount` is order + fee
  under Customer Fee Bearer, nor whether `fee` is present while a payment is only
  `authorized` (handled: such a return waits for the webhook). Confirm on the TEST account
  before LIVE. A full refund in Razorpay also returns the fee; our refund record stays the
  order's amount.

### Security: CodeQL code-scanning alerts triaged and fixed (2026-11-14) 🔄 In review

CodeQL with `security-extended` (enabled in PR #298) opened 67 alerts on `main`. Branch
`fix/codeql-alerts` fixes the ones in shipped code; the rest are listed for the owner to
dismiss on GitHub with a reason. Not user-visible, except: the PDF tools no longer run a
file name as markup, and the Android app must be signed in again after a phone restore
(backups are off because the app holds a signed-in session).

- **One linear sanitiser** — `backend/src/utils/sanitize.js` (`stripTags`, `removeDelimited`,
  `isPlausibleEmail`, `isSafeKey`, `logValue`). Replaces the regex tag stripper in the contact
  form, leads, Client Database, payment-request, refund, coupon and marketing-column cleaners,
  and the worksheet engine (ReDoS, incomplete sanitisation).
- **No request key reaches a prototype** — marketing day values, statutory calendar overrides,
  worksheet record/dropdown/column edits.
- **Logs** — request values go in structured fields, single-line (`userService`, `portalUsers`,
  PayU routes, the Portal's static server).
- **Android** — `allowBackup="false"` plus data-extraction rules excluding cloud backup and
  device transfer.
- **PDF tool pages** — file names set as text; SRI on every CDN script.
- **Left for later:** `tasks.controller.js` log lines (parallel branches editing the file);
  pdf.js worker scripts cannot carry SRI (self-host to close).
- Tests: `backend/src/__tests__/sanitize.test.js` (15).
### Filing Month and filing dates on GST return matters (2026-11-14, #292, #294) — E18-S12 🔄 In review

The firm asked for a Filing Month tag on GST Return Filing matters (header and All Matters,
staff and client, only on GST matters — #292) and a "Filed on" date tag on the GSTR-1 filed and
GSTR-3B filing tasks (#294: "Step 6 – GSTR-1 Filed", "Step 13 – Proceed Towards GSTR-3B Filing").
Design in architecture.md, "GST tags on the matter".
- **Which matters / which tasks (decision): the GST Return Filing sheet's rules, reused.** A GST
  return matter is one the GST reminders opened, or one of a service linked to the sheet. The
  period is the sheet's Return Period. The two tasks are the ones that fill "Date of GSTR-1 Filing"
  and "Date of GSTR-3B Filing", found by task NAME (services are editable — no step numbers are
  assumed; the issue's step 6 and 13 are matched by "GSTR-1 Filed" and "Proceed Towards GSTR-3B
  Filing"; "… filed mail" tasks are excluded). Changing a task's name in the service, or the
  sheet's linked services, changes both the sheet and the tags.
- **"Actual date of successful filing" (decision): the day the task was completed** (India date),
  as the sheet's date columns already use. Nothing new is stored — the completion time is the
  record. Alternative considered: a separate stored filing date with an edit box for staff; not
  built. Consequences to confirm with the firm: if a task is ticked a day after the return was
  filed, the tag shows the day it was ticked; reopening a filing task removes its date until it is
  completed again. The sheet's date cell can still be corrected by hand.
- **Visible where:** the header (Filing Month, then "GSTR-1 filed on …", "GSTR-3B filed on …") and
  next to each task's name in the step list. The header carries the dates because completed tasks
  are folded behind "Show completed". The matters list (desktop table and phone cards) shows the
  Filing Month under the service, and its search finds a matter by month.
- **Open questions for the firm:** ~~should staff be able to correct the filed date on the matter
  (e.g. ticked late)?~~ Answered yes by the owner on 2026-11-14 — see the next entry. Should the quarterly tag read "Q2 2026-27" (as now, the sheet's period) or a
  month range?
- Tests: `backend/src/__tests__/gstReturnSheet.test.js` (+2: which matters are tagged and their
  period; Filed on per task, with the issue's names, India date, reopened task);
  `Portal/e2e/gst-return-filing.spec.ts` (+2: header, step rows, list and client view; a non-GST
  matter has no tag). Playwright not yet run.

### Correcting a GSTR-1 / GSTR-3B filing date (2026-11-14, #294) — E18-S12 🔄 In review

The owner answered the open question above: staff must be able to correct "Filed on" when the
filing task was ticked after the real filing. Design in architecture.md, "GST tags on the matter".
- **Who (decision):** admin and manager on any matter; a team member on a matter they own or hold
  a task of (the matters their list shows). Never a client or a professional — refused by the route
  guard and by the handler from the verified token.
- **Where:** a pencil beside "GSTR-1 filed on" / "GSTR-3B filed on" in the matter's header opens a
  date picker (the header always shows, while completed tasks are folded in the step list). Only on
  the two filing tasks, and only once completed.
- **Range (decision):** a real date, no later than today (India), and no earlier than the 1st of
  the month after the return's period ended (September → 1 October; Q2 → 1 October) — a return is
  filed after its period. If the period cannot be told, no earlier than the day the matter opened.
- **Stored on the task:** the corrected date plus who/when and the date it replaced; the completion
  time is kept. The matter's history says "GSTR-1 filing date corrected from 12 November 2026 to 11
  November 2026" (staff only; the client sees just the date). "Use completion date" undoes it.
- **One source (decision):** the matter's tags and the sheet's Date of GSTR-1 / GSTR-3B Filing read
  the date through one function. On a sheet row fed by a matter whose filing task is completed,
  that cell is no longer typed over or overwritten by an upload ("correct it on the matter's filing
  task"); rows without a matter keep the cell typable, as before.
- **Reopen (decision):** a correction belongs to the completion it corrected. Reopening the task
  removes the date; completing it again shows the new completion date, and the old correction is no
  longer used.
- Tests: `backend/src/__tests__/gstReturnSheet.test.js` (+5: one source — tag and sheet agree,
  re-completion; who may — client/professional refused, route guard; validation and range; the
  history entry; the sheet's matter-owned cell); `Portal/e2e/gst-return-filing.spec.ts` (+1:
  guards, header correction, step row, history, sheet follows and refuses a typed edit, client view).
  Playwright not yet run.

### Filing dates entered on the task; a matter updates only its own sheet row (2026-11-19, #294) — E18-S12 🔄 In review

The firm asked (17 Nov) for an **Add Filing Date** option beside the GSTR-1 filed task ("Step 6")
and the GSTR-3B task ("Step 13"): staff pick and save the actual filing date, then complete the
task — "do not automatically update the date"; the saved date and every edit to show in the GST
Return Filing sheet's Date of GSTR-1 / GSTR-3B Filing column; and they reported that the sheet
updates the wrong record for a matter. Design in architecture.md, "GST tags on the matter".
- **Manual date (decision):** saved on the filing task once the matter has reached it (in
  progress or completed), beside the current task and in the matter's header; changeable (pencil)
  and removable; same range and same who-may as the 14 Nov correction; each save in the history
  ("GSTR-1 filing date set to … / changed from … to … / removed"). Completing a filing task sets
  no date.
- **Completing without a date (decision): allowed.** Blocking the step would stop the workflow
  for a missing date; instead the task shows no date and "Add Filing Date" stays in the header.
  The sheet's cell stays blank (and typable) until a date is saved.
- **Existing matters (decision): nothing visible disappears.** A filing task completed before the
  release, with no saved date, keeps the date it showed (its completion day or its correction).
  The cut-off is recorded automatically the first time the new code runs (`system/gstFilingDates`),
  so no migration script is needed. Saving a date replaces it.
- **Sync (owner: matter → report only):** the sheet shows the saved date and follows every edit on
  its next opening; the sheet never writes to a matter, and a matter-fed date cell cannot be typed
  over or uploaded over.
- **Wrong record — root cause:** a row was tied to a matter not only by the sync but whenever a
  person picked a matter in the row's Matter cell, with no check that the matter was for that
  row's client and period, or that it did not already have a row. The sync then wrote to whichever
  linked row it read first and, that row never having been synced, overwrote its client, GSTIN,
  period, statuses and dates with the matter's. Adoption of a typed row (same GSTIN + period)
  could also take another company's row, because the GSTIN comes from the client's one profile
  while a client can hold matters for several organisations.
- **Fix:** the Matter cell only accepts a matter of the row's client and period, of that sheet's
  kind, with no row yet (otherwise refused, with the reason); every sync keeps only the matter's
  own row and **releases** any other link (the released row keeps its cells, loses its link, and
  is never written to again); adoption also checks the client name. Rows damaged before this fix
  keep the values they were given — staff should check rows the sync released (logged) and delete
  duplicates.
- **Not changed (open):** a matter opened BY HAND takes the period that had just ended when it was
  opened; a matter opened late for an older month still maps to the later month. A period picker
  on hand-opened GST matters would close this.
- Tests: `backend/src/__tests__/gstReturnSheet.test.js` — 28 (was 23): manual date shown before /
  after completion, never from completion; legacy dates; validation incl. a reached-not-completed
  task and removal; history lines; the sheet follows an edit; row fit; the bug case (another
  client's row linked by the Matter cell is released, the matter's own row kept, order-independent);
  link check; source checks of the sync and controller. `Portal/e2e/gst-return-filing.spec.ts`
  updated: completion sets no date; Add Filing Date beside the current task; add and change from
  the header; history; sheet follows and refuses a typed edit; the Matter cell refuses another
  client's row and a second row. Playwright not yet run (to run on QA after merge).

### GST Return Filing sheet: GSTR-1 date shown under GSTR-3B (2026-11-14, #279) — E18-S11 🔄 In review

The firm reported (11 Nov) a GSTR-1 filing date (11 Nov 2026) under "Date of GSTR-3B Filing".
- **Cause (as far as can be told without the live service):** the date columns took the FIRST task,
  by step NUMBER, whose name contained "GSTR-3B" and "fil" — a task whose name mentions both forms
  (e.g. "GSTR-1 filed – proceed towards GSTR-3B filing", or a data task "for GSTR-1 & GSTR-3B
  filing") filled the GSTR-3B column, and step numbers do not follow the flow once tasks are
  added later. QA has no GST return service and the live service was not read (repository rule),
  so the firm's exact task names are unconfirmed — **open: ask the firm for the task list of their
  GST Return Filing service** (or the owner may allow a read-only look at live).
- **Fix:** a task fills a form's date only if its name names that form first; data, preparation,
  reminder and mail tasks never fill a filing date; a task saying "filed" wins over "filing";
  tasks are taken in the service's order, not by number. The matter's "Filed on" tags (#294)
  use the same rule. Rows already synced under the old rule correct themselves: the rules version
  is part of the sync's watermark key, so the next openings re-derive every GST matter (200 per
  page, 3 pages per opening) and the wrong GSTR-3B cell is cleared or set right (a cell a person
  typed since is kept, as always).
- Tests: `gstReturnSheet.test.js` +2 (forms named; dates in their own columns with mixed names
  and out-of-order step numbers).

### GST return matter opened by hand: first email subject "Company - GST Return - period" (2026-11-14, #219)

The firm asked (11 Nov) that the FIRST email of a GST Return Filing matter be "<Company Name> - GST
Return - <Month Year>" ("ABC PRIVATE LIMITED - GST Return - September 2026"; quarterly "… - Q2
2026-27"). Matters opened by the GST reminders already did. A GST matter opened by hand — or a
duplicate or recurring copy — sent the generic "matter created" email with the subject
"[Legal Terminus] Org | Service (#id)".
- **Decision:** such a matter now sends the monthly / quarterly GST email (the firm's data-request
  text, editable under Email Templates) as its first email, instead of "matter created" — so a
  hand-opened GST matter behaves like one the reminders opened. Subject sent exactly as the template
  says, still threaded with the matter. One email, never two. The period and company are worked out
  by the same rules as the Filing Month tag and the sweep (the matter's organisation first).
- Note: the firm's quarterly example reads "Q1 2026-27"; the label is the quarter the return is FOR
  (Q1 = April–June), as the reminders already use.
- Tests: `backend/src/__tests__/gstFirstEmail.test.js` (4: monthly by hand, quarterly and a copy,
  another service unchanged, the sweep still suppresses and sends one). Not verified by sending.

### GST Return Filing sheet: Completion Check is a dropdown (2026-11-14, #279) — E18-S11 🔄 In review

The firm asked (11 Nov) for Completion Check in "data validation format". It is now a dropdown
like the other yellow columns, choices **Done** and **Pending** (editable under Edit dropdowns by
admin, manager and team member; shared by Monthly and Quarterly). The workflow still writes Done
when the matter is completed. Values already in the column are kept as they are.
Tests: `gstReturnSheet.test.js` +1; `gst-return-filing.spec.ts` +1.

### GST Return Filing sheet: Return Period filter (2026-11-14, #279) — E18-S11 🔄 In review

The firm asked (11 Nov) for a period filter "as in the Marketing report".
- A **Return period** dropdown beside Monthly / Quarterly. Monthly lists "October 2026, September
  2026, …" (24 months); Quarterly "Q2 26-27 (July–September), Q1 26-27 (April–June), …" (8
  quarters); the list changes with the view. Any period typed on a row that is not in the list is
  offered too, and "All periods" shows everything.
- **Default (decision):** the period being filed now — in November, October 2026 (monthly) and Q2
  26-27 (quarterly) — the one whose matters the reminders opened on the 1st. A literal "current
  month" (November) has no rows until 1 December, so it would open on an empty sheet. Open: confirm
  with the firm.
- The firm's example "Q1 26-27 (July–September)" mixes two quarters; the filter uses the financial
  year (Q1 = April–June, Q2 = July–September), as the reminders and Return Period already do.
- The filter works over the whole loaded sheet (search and column filters apply on top); Download
  Excel exports what is shown.
- Tests: `gstReturns.test.js` +1 (options and default); `gst-return-filing.spec.ts` +1; the other
  GST sheet tests now pick "All periods".

### GST Return Filing sheet: GST portal password — masked, click to log in (2026-11-14, #279) — E18-S11 🔄 In review

The firm asked (11 Nov) that clicking the GST password open the GST portal with the user ID and
password filled in, as their Google Sheet does; masked by default; editable by admin, manager and
team.
- **What was NOT possible:** filling in the GST portal's login form. A web page cannot type into
  another website (the browser forbids it), and the GST portal's login also needs a captcha. The
  Apps Script attached to the issue is the mail automation only — it contains no login code.
- **What was built:** the password shows as ••••••••. Clicking it copies the password, shows the
  GST user ID, and opens the GST portal's login page in a new tab, ready to paste. The same button
  is in the record's Edit form (so it works on a phone). Changing it: Edit → GST Pswd (an empty box
  keeps the saved one).
- **Protection:** only admin, manager and team member can get or change it — refused for clients
  and professionals on the server. No list, search or Excel download contains it (Download Excel
  leaves the column empty); a row's password is fetched only when it is clicked. Existing passwords
  move out of the visible columns at their first edit or use; nothing is lost.
- **Scope decision (owner, 2026-11-14):** the first version (#301, QA only, never released) also
  had Show / Copy buttons, a record of every reveal and encryption at rest. Removed as beyond what
  the firm asked for (PR "simple GST password"). Not encrypted; no access log. Encryption, an access
  log and the same treatment for the Traces / IT passwords would be a separate change request.
- Tests: `backend/src/__tests__/worksheetSecrets.test.js` (7: secret field, stored as typed,
  kept as typed, migration, lists never include it, guard, no caching or logging);
  `gst-return-filing.spec.ts` (masked; click copies it and opens the GST portal; client 403).

### Invoices on a matter's Payments tab (2026-11-19, #313) 🔄 In review

The firm asked for invoice upload and download in a matter's Payments section. Design in
architecture.md, "Invoices on a matter's Payments tab".
- Admins and managers press **Upload invoice** in the Payments tab and choose a PDF (up to
  10 MB). A matter can hold several; each is listed with its file name and upload date, and
  can be **Replaced** (the new file takes its place) or **Deleted** (after a confirmation).
  Each change is on the matter's activity log.
- The matter's client sees an **Invoices** card on their Payments tab once one is uploaded,
  and downloads each invoice. A client asking for another client's matter gets 404.
- **Decision — team members:** the issue does not mention them. They are refused (no
  Payments tab, API 403), because a team member must not see payment information (#148).
  Opening invoices to them read-only is one line on two routes if the firm wants it.
- Only PDFs: the type is checked on the request, pinned into the upload link, and the
  file's first bytes are checked before it is accepted.
- Not built: notifying or emailing the client when an invoice is added (not asked).
- Tests: `backend/src/__tests__/invoices.test.js` (14), `Portal/e2e/invoices.spec.ts` (8).


### Chat: received bubble, drafts kept, images shown at one size (2026-11-19, #297 follow-up, #319) 🔄 In review

**#297 follow-up (2026-11-16 comment) — the firm meant the RECEIVED bubble.** It was
near-white (`surface-soft`, #f8f9fa — 1.05:1 against the white thread). It is now
`surface-strong` (#e5e7eb) with a visible edge; the sent bubble is unchanged. On the darker
grey the name, shared/internal hint and time move to `ink-soft` (8.3:1), and "Read more"
moves to `brand-700` (5.4:1), so all text stays WCAG AA.

**#297 follow-up — drafts.** The Chat tab unmounts when someone opens another tab of the
matter, so an unsent message was lost. The new-message box and an edit in progress are now
kept with the step-comment draft store (`hooks/useCommentDraft.ts`, #83): localStorage,
keyed per matter (and per message for an edit) AND per signed-in user, so a draft never
shows on another matter or to another person on a shared computer. It survives tab
switches and reloads, and goes when it is sent/saved, cancelled, or emptied. The hook used
to DROP the last keystrokes (still in the 800 ms autosave delay) on unmount; it now writes
them — step comments benefit too. The "Visible to client" tick is not kept: a restored
draft is internal until ticked again (#115).

**#319 — images in Chat did not display.** Root cause: `RichText` returned its content bare
while it fitted and wrapped it in a new `<div>` once it overflowed the "Read more" fold.
A tall image overflows only after it loads, so its load event flipped the fold, React
remounted the content node from the stored HTML — where an image never has a src (bytes
are fetched with the viewer's credentials) — and the hydrate effect did not re-run: a
broken-image box with "Read more" under it. The wrapper is now always rendered. This also
affected step comments with tall images.
- **One display size:** every image in Chat (thread and composer) is shown in a 15rem ×
  11.25rem box (240 × 180 px; narrower on a small phone), the whole picture fitted inside
  (`object-fit: contain`). Click still opens the original full size.
- **Dimension check before sending:** at least **20 × 20 px** and at most **8,000 px** on
  either side. One copy in `shared/richText/limits.js`; the editor reads the image's size
  in the browser before uploading and shows a clear error (nothing is uploaded or
  inserted), and the upload endpoint enforces the same rule from the real bytes (sharp
  header read) with 422 `IMAGE_DIMENSIONS`. Type (JPEG/PNG/WebP) and 5 MB checks unchanged.
  20 px (not 50) so a cropped screenshot of one line of text is still accepted; 8,000 px
  because a 5 MB PNG can claim enormous dimensions that every viewer's browser must decode.
- Tests: `backend/src/__tests__/commentImages.test.js` (+5: limits, edges, messages, reading
  PNG/JPEG/WebP sizes, unreadable bytes). Playwright: `discussion.spec.ts` (+5: received
  bubble colour, draft across tab switch/reload/send, edit draft, fixed image box with
  decoded images, too-small/too-large refused); `comment-images.spec.ts` (API 422 for
  out-of-range sizes; a tall image in a step comment still decodes; fixtures are now real
  64×48 PNGs from `e2e/png.ts`, since a 1×1 pixel is refused). Playwright not run by the
  author (QA after merge). User-visible: yes.

### Completion email: "Explore more services" block (2026-11-19, #310) — E-07 🔄 In review

The firm asked that the thank-you email a client gets when a service is completed also
promote the firm's other services, with one common text for every service, editable by
Admin and Manager in Settings.
- **The existing email:** the one completion email is the client's "Your service is
  complete" notification, mirrored to email by `createNotification` from `transitionTask`
  when the matter reaches `completed` (CC the matter's `ccEmails`, threaded with the
  matter). It goes to the client already; its wording is unchanged.
- **What was built:** a block appended below the message and its "View in Portal" button —
  a heading and a text, seeded with the firm's example (services list, tagline,
  https://legalterminus.com/). Settings → Email Templates → "Client — Service completed:
  Explore more services". An on/off switch; auto-saves like the templates; Reset restores
  the seed text. Bare web addresses become links, "- " lines become bullets.
- **Off or empty → the email is exactly as before** (asserted byte-for-byte in the unit test).
- **Who:** admin and manager (`GET/PUT /api/settings/completion-marketing`). A manager now
  reaches Settings → Email Templates but sees only this block; the other templates stay
  admin-only (their API still refuses a manager).
- **No database write needed:** the seed text is a code default merged on read; nothing
  was written to QA or live. Only the client's completion email carries it — not the
  matter owner's "Matter completed" notice, not the in-app notification.
- **Unchanged edge:** if the CLIENT performs the final step themselves, no completion
  notice is sent at all (existing "don't notify the actor" rule), so no block either.
- Tests: `backend/src/__tests__/completionMarketing.test.js` (6: default in the email,
  off/empty unchanged, empty stays empty, no markup injection, schema, only the client's
  notice); `email-templates.spec.ts` (+4: admin/manager allowed, team/client 403;
  manager round-trip, tags stripped, 400s; manager UI edit + switch save; admin sees it).

### Several assignees on one step — reopened again (2026-11-19, #192) — E10-S01 🔄 In review

The firm wrote (18 Nov): Step settings do not let them add more than one assignee, and when a
step has several assignees they cannot complete it. Both were real; the September fixes were
right in the parts they touched but three other writers undid them.
- **Cause 1 (both symptoms):** saving a Service from the workflow editor dropped every step's
  assignee list — the save schema did not list `defaultAssigneeUids`. The step went back to one
  person, so on new matters the others were not assignees and got no Complete button (and the
  server refused them).
- **Cause 2 (symptom 1):** after **Save step settings** on the Service page, the picker showed
  only the first person (the save response left the list out), and the next change built on
  that one.
- **Cause 3 (both):** on a matter, **Step owner** was a single dropdown. It could hold one
  person, and using it on a shared step removed everyone else — who then could not complete it.
- **Fix:** the list is kept on save and returned after it; the workflow editor gains **Who does
  this? → Specific people** (tick several); the matter's **Step owner** becomes a tick-list
  (admin/manager; changes apply at once; each newly added person is notified). Any one owner
  completes the step. One rule keeps the two stored fields consistent — see architecture.md.
  The step-owner endpoint gains a role guard and a strict schema; owners must be staff.
- **Existing data:** a Service saved in the editor since September has lost its lists — re-tick
  the people (either screen) and save. Matters already open keep their steps as created; add
  the missing person with **Step owner** on the matter.
- Tests: `backend/src/__tests__/stepAssignees.test.js` (6); `step-multi-assignee.spec.ts` +6
  (save response, editor save keeps the list, editor picker, Step Settings after save, step-owner
  API incl. client 400 / team 403, add a second owner on the matter screen and that person
  completes the step).


### Quarterly GST matters are quarterly everywhere; the period is in every email subject (2026-11-19, #219 follow-up of 16 Nov) — E-07 🔄 In review

The firm marked it "High – Critical": a GST Return Filing matter created as **Quarterly** still
showed the monthly format in its Filing Month tag, in its email subject and content, and in the
GST Return Filing sheet (row in Monthly, a month as Return Period). And only the first email to
the client carried "<Company> - GST Return - <Month Year | Qn YYYY-YY>"; they asked for it on
every email about the matter, client and staff alike. Design in architecture.md, "GST return
reminders (#219)".
- **Root cause:** the only Monthly / Quarterly a person picks when creating a matter is
  **Repeats** (#167). The rule that decides a GST matter's frequency (`frequencyOf`) read the
  sweep's period, the quarterly service key and the client's GST setting — never `recurrence`.
  A matter on the GST Return Filing service for a client without the Quarterly setting fell
  through to monthly, and the tag, the first email (template and period) and the sheet row all
  come from that one rule. A copy of such a matter (one click from the recurring reminder) is
  not itself recurring, so it would have been monthly even after reading `recurrence`.
- **Fix:** `frequencyOf` reads, in order, the sweep's period, a frequency frozen on the matter at
  creation (`gstFrequency`, new), `recurrence`, a quarterly service (key, or key/name saying
  "quarter"), the client's setting. `createTask` stamps `gstFrequency` on every GST return matter
  (server-side only; a copy inherits its source's through `duplicateMatterCore`), so changing
  Repeats or the client's setting later, or the series ending, never turns a quarter back into a
  month. The tag reads "Filing quarter" for a quarter.
- **Every subject (decision: one place):** `sendTemplatedEmail` and `sendNotificationEmail` (the
  two paths every matter email takes, with its matter id) ask `gstEmailSubjectForMatter` first:
  for a GST return matter the subject is its first email's — the firm's GST template subject,
  filled for the matter's frequency and period — for client and staff, replacing the usual
  "[Legal Terminus] Org | Service (#id)". No template was edited, so no doubled period. The first
  email (and the sweep's) keep their own subject as before.
- **Existing matters (decision): no migration needed to show correctly.** The frequency is
  computed on read, and their Repeats still says Quarterly, so tag and emails are right at once;
  the sheet's rules version moved to 4, so the next opening of the sheet re-derives every GST
  row — a quarterly matter's row moves to Quarterly with the quarter as Return Period (a value a
  person typed over yields, last change wins). Optional `backend/scripts/backfill-gst-frequency.js`
  (report by default, `--write` to apply, refuses the default database unless told) freezes
  `gstFrequency` on older matters; NOT run on live. A matter whose series has already ended no
  longer says it was quarterly and is not recovered by anything.
- Tests: `backend/src/__tests__/gstQuarterlyEverywhere.test.js` (10); `gst-return-filing.spec.ts`
  (+2: a "Repeats: Quarterly" matter — API frequency, period and subject, the tag on the page, its
  row in Quarterly and not Monthly, its copy stays quarterly; the run's matter's subject; a
  non-GST matter has no GST subject). Email delivery is off in E2E, so the subject is checked
  through the matter's `gstEmailSubject`, the same function the email service calls.
  User-visible: yes.

### The Odisha landing pages have prices of their own (2026-11-21, #241 follow-up of 19 Nov) — E-24 🔄 In review

The firm asked for the prices of two landing pages to be added to Website Prices:
Company Registration in Odisha (`/company-registration-consultancy-in-odisha`) and Trademark
Registration in Odisha (`/trademark-registration-in-odisha`). Decision (21 Nov): **the Odisha
pages are priced separately from the India pages.** Design in architecture.md, "The price
catalogue".
- **Root cause:** the pages already took live prices, but from the INDIA products: their cards
  checked out as `private-limited` and `trademark-application`. Website Prices had no entry
  for them (they hid under "…in India"), and a price changed for the India page changed the
  Odisha page too. A third product, "Company Registration in Odisha" (`company-registration`,
  `/companyregistration-in-odisha`), has the same page title, so it looked like the right
  entry and is not.
- **Fix:** the Odisha cards sell their own products — `private-limited-odisha` (SVC-063, both
  `/company-registration-consultancy-in-odisha` and `/company-registration-odisha`, which share
  one set of cards) and `trademark-application-odisha` (SVC-064, with the same Proposed to be
  Used / Prior User question). Same plans and the same portal service as the India products.
  They start at the live prices of 21 Nov (Private Limited Enriched ₹9,499, Supreme ₹14,999 —
  the figures the firm had set; trademark as India), so nothing on the site moves on the day.
  Under Website Prices they are "Company Registration in Odisha — landing pages" and
  "Trademark Registration in Odisha — landing page"; the third product is renamed
  "Company Registration in Odisha — /companyregistration-in-odisha".
- **Also fixed, typed prices that had drifted:** the company hero said "starting from ₹4,999"
  (cheapest card ₹5,999) and the trademark terms quoted Enriched ₹2,499, Supreme ₹6,499,
  Supreme Plus ₹14,999 (cards ₹4,499, ₹11,999, ₹21,999). Both heroes and the terms now read
  the live prices. Visible change: the hero reads ₹5,999 and the terms match the cards.
- **To do on each environment: `npm run db:seed:pricing`** (QA with
  `FIRESTORE_DATABASE_ID=qa-data`; live at the release). Until then the two products are not
  stored there. The seed only adds them and refreshes the India products' page lists; it never
  overwrites a price.
- Not changed: the India pages and their prices; the trademark terms' tier descriptions
  (only the figures); government fees and other fixed charges in the page text.
- Tests: `backend/src/__tests__/odishaOwnPrices.test.js` (9), `productChoice.test.js` updated;
  `Frontend/tests/e2e/odisha-own-prices.spec.js` (5: each Odisha page shows its own prices on
  the cards, hero and terms; the India pages keep theirs).
  User-visible: yes.

### The apps: main made ready to test, the BeatMyEMI model (2026-11-21, #268) — E29-S14 🔄 In review

Akash only tests from now on (`docs/mobile-testing.md`); the porting of his branch is done on
`main`. Taken: the iPhone UI tests (D-5 now must pass), the reload after a website deploy, his QA
reports. Not taken: the three app folders, the `.qa` app, the bundled Portal, iPad. Aligned with
BeatMyEMI: the Android build number is worked out from the Releases (never below 8), the Apple Team
ID is filled in, build 8 on both platforms. Both apps build from `main`. Details in E29-S14.
User-visible: the apps reload onto a new website version after a minute in the background; nothing
on the website.

### The Portal starts faster: its files are compressed and cached (2026-11-21, #268) 🔄 In review

Found while testing the apps on production: both apps sat on the splash for a long time, and so
did the Portal in a browser. Measured on `legalterminus.com/portal/`: the whole Portal is one
2.46 MB JavaScript file, sent **uncompressed** and with `no-cache, no-store`, so it was downloaded
in full on every start. The website's own files were fine (brotli, cached a year): Hosting serves
those itself, while the Portal's come from its Cloud Run service through a rewrite, which Hosting
does not compress, and the "never cache" rule for pages (`**`) also matched `/portal/assets/**`.
- `Portal/server.js` compresses responses (`compression`, gzip): 2.46 MB → 699 KB.
- `firebase.json` and `firebase.qa.json`: `/portal/assets/**` cached for a year (`immutable`), like
  `/assets/**`. The file names carry a content hash, so a deploy is still picked up at once;
  `index.html` stays `no-store`.
- Not done yet: splitting the bundle per screen (routes loaded on demand), which would cut the
  first start further. A larger change; proposed separately.
- Checked locally: the real `server.js` on the real build sends `Content-Encoding: gzip`,
  `Vary: Accept-Encoding`, 698,606 bytes for the main file; `index.html` 200.
  User-visible: the Portal and both apps open faster; nothing else changes.

### Clients have no Reports; staff reports fit a phone (2026-11-21, #268, iPhone app test) 🔄 In review

Found by the owner testing the iPhone app on production.
- **Clients have no Reports (owner decision, 21 Nov).** The client's "Reports" menu entry was
  `/reports/my-services` (#84 reports 12–16). It is removed with its page; its "← Reports" link
  also led a client to `/reports`, which is staff-only, so "Access denied" and then the sign-in
  page. The client dashboard's **Amount due** tile now opens My Services (`/tasks`), which shows
  each matter's payment status and filters by it. The API `GET /api/reports/my-services` is left
  as it was (client-scoped, server-enforced), with nothing in the Portal calling it.
- **Staff reports on a phone.** The eight reports built on `DataGrid` had no phone layout, so each
  was a wide table scrolling sideways. Where a page gives no `renderMobileCard`, `DataGrid` now
  shows every row as a card below `md`: the first column as the title, the other columns as
  label/value lines. The desktop table is unchanged.
- Tests: `auth-rbac.spec.ts` (a client is refused `/reports/my-services`); `reports-84.spec.ts`
  (at 390px a report shows cards and nothing is wider than the screen). Portal build clean.
  User-visible: yes.

### The Services page opens with its categories collapsed (2026-11-22, #356) 🔄 In review

Found in the iPhone app's every-screen timing test (#268): the Service Catalog rendered every card
of every category at once, about 2,800 page elements against 200–500 on other screens, and grows
with each service added.
- `ServicesPage.tsx`: each category is a header (name, chevron, number of services, 44 px tap
  target); its cards mount only when it is open. Categories start closed; the ones a user opens are
  kept for the browser session (`sessionStorage`). **Expand all / Collapse all** beside the filter
  chips.
- A search or a workflow filter (Workflow set / No workflow) shows every matching category open,
  so a search still lands on the service. A catalog with a single category is always open.
- Tests: `service-catalog.spec.ts` — categories start closed with no cards, open on tap, stay open
  after a reload, Collapse all; a search opens the matches; the rename and badge tests open the
  categories first. Portal build clean.
  User-visible: yes (staff Services page).

### A client's document upload emails the people on that step (2026-11-24, #358) 🔄 In review

Asked by the firm: when a client uploads, the person assigned to that step should get an email,
as with Chat. Before, a client's **Submit** sent one notice (mirrored as a generic email) to the
matter's owner only; the step's assignee was told only on a matter with no owner, and only the
first assignee. Fixed in Ambyflow first (Story 42.39, `3fb7a39`), ported by content.
- **Who is told:** the matter's owner + everyone assigned to the step the documents were
  uploaded for (the current step for a document not tied to a step); if nobody, the admins.
  Active staff only — the rule of a client's Chat message (#200), with the document's step.
- **One notification and one email per person per Submit**, listing every file with its step,
  even when a batch spans steps. New editable internal template **"Internal — A client uploaded
  documents"** (`documents_submitted_team`) in Settings → Email Templates. No CC.
- A staff Submit is unchanged. Uploading without Submit still tells nobody (#113).
- Tests: `documentSubmitNotify.test.js` (5); `email-templates.spec.ts` lists the new template.
  Backend 616/616.
  User-visible: yes (staff emails; new template in Settings).

### Reports, payments and documents fixes (2026-11-28, #294, #365, #366, #367, #368, #369, #370, #373) ✅ Released v1.6.0-lt.29

Client tickets of 28 Nov. LT first; Ambyflow port to follow (all but #294, which is LT-only).
Decisions by the owner on 28 Nov: managers audit too; Master Sheet From/To = Created date; #365,
#369 (export) and #370 built as recommended — on the Master Sheet, not as new report screens.
- **#294 (follow-up):** a GSTR-1 / GSTR-3B filing task cannot be completed without its filing
  date. The server refuses the transition (`409 FILING_DATE_REQUIRED`, "Add the GSTR-1 filing date
  before completing this task."); the matter page disables **Complete Step** and says why. A
  completed filing task's date can be changed, not removed.
- **#366:** the filters above the Master Sheet (Status, Service, Payment, From, To) never applied —
  only the dates, and those to the last update. All task reports (All, Completed, Pending, Master
  Sheet) now filter through one rule, `reportFilters.service.js`: every chosen filter must match;
  Service matches the service key (it used to match the workflow id); dates are whole India days,
  inclusive — the To day used to be left out. No composite index is needed any more. Master Sheet
  From/To are its **Created** date.
- **#367:** matter creation stored the dropdown's "Part Payment" even with the whole amount
  received. The status is now derived from the figures (`deriveRollup`, the ledger's rule).
  `backend/scripts/backfill-payment-status.js` (dry run first) corrects existing matters;
  QA had none (18 matters scanned) — run on live after release.
- **#368:** **Audit** on the matter's Payments tab — an admin or manager marks a matter Audited
  (only once fully paid) or Un-audited; recorded in the matter's history. **Audit Status** column in the
  Master Sheet and the All / Completed / Pending reports.
- **#369:** **Admin Remarks**, the Master Sheet's last column — the admin types into it; saved on
  the matter; in the Excel and CSV exports. **Exports are what is on screen:** the shared report
  grid has **Download Excel** (and CSV on the Master Sheet) exporting the rows left by the page's
  filters, the search box and the column filters, in the current sort, all pages — on Master Sheet,
  All, Completed, Pending, Payment Overrides, SLA and Unassigned. Payment shows as "Part paid", not
  a code. The Master Sheet's old server CSV is no longer used by the page (the API keeps it).
- **#370:** client-wise pending payments on the Master Sheet. Payment filter **"Has amount due"**
  (something due, on a matter not stopped / rejected / archived — a completed matter with a balance
  still owes it) and **"Any payment received"**; a totals line (matters · fees · paid · due) for
  the rows on screen; with "Has amount due", a **Due by client** panel (one line per client:
  matters, services, total due; largest first) with its own Excel.
- **#365:** Revenue Analytics' **Collected / Outstanding / Total Fees** cards open the Master Sheet
  filtered to the matters behind them ("Any payment received" / "Has amount due" / all).
  **Pending** was the same figure as Outstanding and is removed. **Outstanding now counts completed
  matters with a balance** and leaves out stopped / rejected / archived ones (it used to leave out
  completed matters), so the card equals the list it opens; Service-wise Outstanding follows.
- **#373:** WinRAR (`.rar`) uploads in Documents (`application/vnd.rar`, typed by extension).
- **Known, not from this change:** `gst-return-filing.spec.ts` "#219 … quarterly everywhere" fails
  on unchanged `main` too (no row in the Quarterly sheet for the new matter) — to investigate.
- **#279 (27 Nov comment):** already as asked — admin, manager and team member all open GST Return
  Filing (route, API and dashboard tile); no change.
- Tests: `reportFilters.test.js` (6), `matterReview.test.js` (3), `gstReturnSheet.test.js` (+1, removal
  rule), `paymentLedger.service.test.js` (+1); e2e `report-review-marks.spec.ts` (new),
  `gst-return-filing.spec.ts` (date required), `matter-payments-docs.spec.ts` (#367, `.rar`),
  `master-sheet.spec.ts` (CSV of the rows on screen).
  User-visible: yes (matter page, Master Sheet and reports, Documents).

### The firm publishes website content without a release (2026-11-30) 🔄 In review

Asked by the firm: create blog posts and edit page text regularly, straight to the live
site. Decided by the owner on 30 Nov: no approval; QA and production in one run; blog and
page components in scope.
- New workflow **Deploy website content** (`deploy-website-content.yml`, manual, `main`
  only): job `check` refuses unless every shipped website change since the last release
  tag is under `CONTENT_PATHS`; job `qa` builds and deploys `Frontend/` to QA; job
  `website` rebuilds with the live settings and deploys to legalterminus.com in the new
  GitHub Environment `website` (no reviewers, `main` only). API, Portal and apps are not
  touched.
- Infrastructure: environment `website` created; workload identity condition on
  `github-provider` extended with `environment=='website' && ref=='refs/heads/main'`.
- Docs: `docs/website-content.md` (the firm's how-to and the developer rules),
  `docs/delivery.md`, `architecture.md` (Delivery).
- Tested: the path check against `v1.6.0-lt.20`, `lt.25` (refuses: `src/utils`,
  `firebase.json`, app-link files) and `lt.29` (passes).
- Automatic: the pipeline runs by itself on a merge to `main` that touches content; when
  website code is waiting for a release it skips the deploy quietly (a manual run fails).
- Skill `publish-website-content` (`.claude/skills/`): the firm's staff ask Claude to
  publish a post or change text; it edits the content files, checks them, shows a
  preview, merges, watches the deploy and confirms the live page
  (`scripts/check-live.mjs`).
- Overwrite protection: **Content guard** (`content-guard.yml`, every PR,
  `Frontend/scripts/check-content.mjs`) refuses a PR that removes a published post or
  picture (label `remove-content` to allow) or half-adds one; `deploy-production.yml`
  refuses to deploy the website from a commit older than content on `main`
  (`allow_content_rollback` to override).
- Blog SEO: all 73 posts are now in `sitemap.xml` (148 urls, was 75) with their own
  dates, are prerendered, and have their own title, description and `og:image`
  (`SeoHead`, from `blogData.js`). Before, every post had the site-wide default title.
- Tested: full build, 152 routes prerendered, post snapshot has its title, canonical and
  text; check-content refuses a dropped post and a half-added post, and allows the drop
  with the label.
- Open: make "Website content kept" a required check in ruleset `main` after merge.
  The proper editor (blog in the Portal, Publish button) is the follow-up.
  User-visible: yes. Blog posts have their own titles and previews in search results
  and shared links; the firm has a new publishing path.

### GST schedule, back periods, storage, document remarks and fixes (2026-12-03, #200, #380–#387) 🔄 In review

Client tickets of 1–3 Dec. LT first; Ambyflow port after the LT release. Decisions by the owner on
3 Dec: GST matters repeat from the client's GST setting only; back periods — only the first needs
approval; the sheet's edit form shows the saved password, and clearing it removes it.
- **Found while checking (live data, read-only):** each of the 3 GST clients had two schedules — the
  client's "GST return filing: Monthly" (#219, opens a matter on the 1st) and the 28 Nov matter's
  "Repeats: Monthly" (#167, would copy it on 28 Dec) — so from December, two matters a month.
- **#386 / one schedule:** "Repeats" on a GST return matter now switches the client's GST setting on
  (`setClientGstFrequency`) and arms no recurrence on the matter; the #167 sweep and the "due"
  list skip GST return matters. **Stop auto-creation / Resume** on a GST matter's header (admin,
  manager; `PUT /api/tasks/:id/gst-auto-creation`) switches the client's setting off / on, clears any
  leftover "Repeats" on their GST matters, and records `GST_AUTO_CREATION` in the history.
- **#383:** the GST sweep opens a client's matter already approved (`req.gstAutoApprove`, request
  object only) when the client has an approved GST return matter; `autoApprovedAt` and an
  "Approved automatically" TASK_APPROVED event are stored. The first one still waits.
- **#385:** Create Matter offers **Starting month / quarter** for a GST return service (the sheet's
  linked services). `gstStartPeriod` (validated against `periodOptions`: 24 months / 8 quarters)
  creates one matter per period up to now, oldest first, each with its `filingPeriod`; periods the
  client already has (same organisation) are skipped; the first follows the usual rules (payment,
  approval, "Repeats"), the rest are unpaid and auto-approved; each period of the client's own
  organisation is claimed in `gstReturnRuns` so the sweep never reopens it.
- **#387:** GST User ID, GST Pswd and Constitution carry forward on the GST Return Filing sheet: a new
  row (sync) takes them from the client's latest earlier row; an edit is written to the client's
  later rows (`carryForwardEdit`). Rows of a client = rows of their GST matters + rows with their
  GSTIN. The edit form loads the saved password; a password sent blank on an edit removes it.
- **#382:** the Storage report read a size the upload never stored (all 0). It now lists the storage
  bucket (`storageUsage.service.js`): totals, files, per-client rollup via `tasks/{taskId}/…`.
  Uploads also record `sizeBytes` at confirm. Live: 876 files, 418 MB (was shown as 0).
- **#384:** optional **Remarks** (≤ 500) with a document upload, staff and client; shown under the
  document's name.
- **#381:** the user form had no Professional role — professionals were saved as Team Members, and
  editing one demoted it. Professional added (admin only, as the server already allowed).
- **#380:** Pay Now also on a NOT-paid matter with an amount due (created with No Payment, amount
  added later); never on a stopped, rejected or archived matter.
- **#200:** the red note "To mention someone in the chat, use @ followed by their name." under the
  Chat box (staff).
- Also: `auditLabel` moved to `lib/auditLabel.ts` (lint: fast-refresh rule).
- Tests: `gstSchedule.test.js` (8), `gstCarryForward.test.js` (6), `storageUsage.test.js` (4),
  payNow and secrets tests updated — backend 647/647. e2e: `gst-schedule.spec.ts` (new) and additions
  to users, discussion, pay-now, documents, reports-84, gst-return-filing.
  User-visible: yes.
- **After release (live data):** clear "Repeats" on the 3 GST matters of 28 Nov (their clients'
  GST setting is already Monthly) — approved by the owner on 3 Dec.

### Worksheets from matters, professional as client, remarks required, one GST service (2026-12-04, #394, #393, #384, #386) 🔄 In review

Client tickets / follow-ups of 3–4 Dec. Decisions by the owner on 4 Dec: #394 fills client + matter data
(not step-based columns); a trademark matter fills TM Master only. The Tally-backup change for #373 was
built and withdrawn the same day (owner, after talking to the firm; PR #392 closed unmerged).
- **#394:** every register other than GST Return Filing that links a service now fills itself from the
  matters and clients (`matterSheet.service.js` rules, `matterSheetSync.service.js`; run when a sheet is
  opened, ≤ every 15 s, under the GST sheet's lock doc). One row per matter in the first sheet of the
  register that links its service; GST return services never fill the GST Registration sheet. Cells:
  client / company / trade name, PAN, GSTIN, state, address, mobile, email, constitution / entity /
  organisation type and status mapped to the column's own choices, Matter link. Last change wins
  (`derived`); typed rows with the same record key are adopted; a key held by another row is left off.
  Every run re-derives all the register's matters (≤ 1000), so existing matters and client edits are
  covered without triggers. Live today: Trademark 53, Incorporation 13, GST Registration 9, Udyam 7.
- **#393:** a professional who is a matter's client (#179) acts as that matter's client:
  `professionalAsMatterClient` (before `denyReadOnlyRoles` on the matter routes) sets the role to
  `client` for `/:taskId…` requests whose matter has `clientUid` = the professional; their list adds
  `clientUid == uid`; `getTask` returns `viewerRole: 'client'` and the matter page uses it. Elsewhere
  they stay view-only. (Live: no matter has a professional as client yet.)
- **#384 follow-up:** Document type removed from the upload box; files are chosen first and REQUIRED
  Remarks sit below them (schema `min(1)`, server refuses); submit refuses drafts without remarks
  (`409 REMARKS_REQUIRED`); `PATCH /documents/:docId/remarks` adds remarks to an older draft; re-upload
  asks for remarks; remarks shown highlighted.
- **#386 follow-up:** the All Matters Service filter groups by `serviceKey` (label: catalog name), so
  monthly GST matters are one "GST Return Filing" option.
- Tests: `matterSheet.test.js` (5), `professionalAsClient.test.js` (4); e2e `matter-sheets.spec.ts`
  (new), additions to professional-access, matters, documents; all document upload specs updated for
  required remarks (`uploadViaPanel`).
  User-visible: yes.

### Recurring services: TDS, PF / ESI and any periodic service on GST's engine (2026-12-06, #398–#403) 🔄 In progress

Client tickets of 5 Dec asked for GST Return Filing's behaviour on TDS return (#398), TDS payment (#399),
EPF (#400), ESI (#401), EPF & ESI (#402), and a data reminder on the 5th (#403). **Why a new epic:** rather
than five more copies of GST, one recurring-services engine that any service switches on, GST included.
Owner decisions (6 Dec): assumptions taken on the product's side; per service, per client approval;
quarterly reminder on the 5th of the month the matter opens (Q1 → 5 July); GST moves onto the new modules
(no GST-only path), proven unchanged by tests on QA (no parallel old / new code); production data may be
cloned to QA, anonymised and read-only.
- **Phase 1 — engine (done on branch):** families, the sweep, back periods, approval, stop / resume, tags,
  filing dates, first email and subjects on one engine; Repeats card; client schedules; Create matter for
  any recurring service. GST before / after: IDENTICAL (35 synthetic + 13 production-clone scenarios).
- **Phase 2 — reminders (#403, done on branch):** reminder day per service (GST's on its Repeats card),
  reminder templates, daily reminder run.
- **Phase 3 — the new services (#398–#402, done on branch):** TDS return due dates (31 Jul / 31 Oct /
  31 Jan / 31 May); the TDS Sheet with one row per quarter (client cells carried forward, columns "Filled
  from the matter"). The five services already exist on the live site (built by the firm, no matters yet):
  they need only their Repeats setting and email wording — configuration, no code. TDS return's "Filing of
  TDS Return" is the final step there; for its filing date to be required it must be a normal task
  followed by a final step (the firm's edit).
- **Phase 4 — simpler service editor:** essentials first, the rest under "More options" (separate epic).
- Risks / open items: TDS "TY" shipped as "FY"; EPF & ESI shipped as one ready service (clone for separate);
  PR No. and statement status stay manual; GST's reminder day lives on a GST service's catalog entry.

### Hosting and Firestore cost (2026-12-06, #431, #432, #433, #435) 🔄 In progress

November's bill: Hosting downloads 25 GB against a 10 GB free tier, and about 420k Firestore reads a
weekday against 50k free. **Why a new epic:** cost work across the website, the Portal and the API that
fits no feature epic. Branch `perf/lt-cost-431-435`. Design: `architecture.md`, "Hosting and Firestore cost".
- **#435 blog:** one chunk per post, generated at build time from `blogContent.js` (the firm's editing
  is unchanged). The BlogPost chunk went from 1.24 MB to 17 KB; the largest post is 34 KB.
- **#433 images:** 18 images recompressed and resized to their displayed size (q100 originals), e.g.
  Blog-1 1.4 MB → 39 KB, bg-banner 1.0 MB → 73 KB; `pvtltd-types.png` → WebP (1.07 MB → 46 KB);
  `loading="lazy"` below the fold; public images cached 7 days on Hosting (were `no-store`). No
  website asset over 300 KB except the video.
- **#432 Portal:** every page is a lazy chunk; vendor libraries in their own chunks (rolldown
  `codeSplitting` groups). First load 576 KB → 278 KB (brotli), app entry 17 KB; a code-only build
  leaves every vendor hash unchanged. A tab open across a deploy reloads once instead of erroring.
- **#431 reads:** the matter page polls `GET /api/tasks/:id/version` (about 5 reads) every 30 s and
  reloads only the part that changed; full reloads every 5 min as a safety net. The bell polls an
  unread count (1 read) every 2 min; the list reads the newest 50, only when opened. Pickers use
  `GET /api/portal/users/staff` (60 s server cache). User names cached 60 s. Other timers lengthened
  (My Tasks 60 s, dashboards / board / website orders / Master Sheet / Revenue 120 s, Matters list
  and Practice cockpit 180 s); reference data 5–10 min.
- **#431 part 2:** history and notifications read only what is new (`?since=`, merged by id;
  a full read every 5 min). My Tasks reads every active step in one collection-group query and
  then only the matters in the person's basket, instead of every open matter plus one step query
  each. Create Matter's picker comes from `GET /api/portal/users/picker` (60 s server cache, picker
  fields only). Per-request read estimates at `debug` (`readMeter`), off unless `LOG_LEVEL=debug`.
- **Not done as written:** `activeStep` copied onto the matter. 17 modules write steps; one missed
  write would show the wrong work in My Tasks. The collection-group query gets most of the saving
  with no copy and no backfill. `?q=` search for clients: Firestore has no substring search, so it
  would scan every client per keystroke; the cached picker list costs nothing per open instead.
- Risks / open items: the release deploys the API before the two new notification indexes finish
  building; until then the API falls back to the old unbounded reads (tested), so nothing breaks.
  Staff now see another person's change within 30 s instead of 10 s. User-visible: no new screen.
- Local testing beside Ambyflow: other ports, `Portal/e2e/README.md` ("Running beside another app").

### Recurring services follow-ups: placeholders, the firm's wording, two templates per frequency, March TDS (2026-12-06, #398–#403) 🔄 In review

Gaps left after v1.6.0-lt.34 shipped the recurring-services engine. Branch `feat/lt35-recurring-fixes-and-reads`.
- **Placeholders (#398–#402):** recurring emails (not GST) also fill `{{quarterName}}` ("1st QUARTER" …
  "4th QUARTER"; empty monthly), `{{periodRange}}` ("APR 2026 TO JUN 2026" / "NOVEMBER 2026"),
  `{{financialYear}}` ("2026-27") and `{{monthName}}` ("November 2026"; empty quarterly) —
  `shared/workflows/recurringPeriodVars.js`. GST's fill-ins are unchanged.
- **The firm's wording as defaults:** `backend/src/services/recurringTemplateDefaults.js`, keyed by the
  production service keys. TDS Return Filing (#398) request: subject `{{companyName}}_E-TDS RETURN FOR
  {{quarterName}} ({{periodRange}}) for the FY {{financialYear}}` ("TY" → "FY", owner) and #398's body.
  EPF (#400), ESI (#401), EPF & ESI (#402): GST-style subject `{{companyName}} - {{serviceName}} -
  {{periodTitle}}`, #400's request and reminder bodies (owner decision for #402). TDS Payment (#399): the
  generic text (no wording given). A service's own `recurring.templates` and the firm's edits in Settings
  still win.
- **Two templates per frequency (#398 item 8):** a service whose frequency is chosen per client has
  `recurring__<key>__request_monthly|_quarterly` and `__reminder_monthly|_quarterly`; fixed-frequency
  services keep one of each. A firm edit saved under the old single key carries over to both.
- **March TDS payment (#399):** `day_of_month` takes a validated per-month exception `dayFor`;
  `tds_payment` = the 7th of the next month, March → 30 April. Shown on the Statutory Calendar page.
- Tests: `recurringEmailDefaults.test.js` (9); backend 687/687. e2e `recurring-services.spec.ts` +2
  (per-frequency templates, March TDS on the calendar). GST before / after (lt.34 vs branch, same day):
  IDENTICAL, 35 synthetic + 13 production-clone scenarios.
- Risks / open items: the shipped EPF-only and ESI-only wording says "EPF & ESI return" (#400's words, owner
  decision); `{{monthName}}` is empty for a quarterly period, so a monthly wording on a quarterly service
  reads oddly; the defaults are keyed by the production service keys — a service re-created under another
  key gets the generic text. User-visible: yes (email wording, Settings → Email templates, Statutory
  Calendar).

### Weekly maintenance fixes (2026-12-06, no issue — maintenance run) 🔄 In review

Found by the weekly maintenance check of 2026-12-06 (SRE-style: SLOs, logs, IAM, drift,
dependencies). One commit per item on `chore/maintenance-2026-12-06`.
- **Rate limits key on the real client** (ported from Ambyflow SEC NV-4): `trust proxy` was
  never set, so every user shared one bucket in the global limiter and in the strict
  auth/payment/contact limiter; 98 requests were refused with 429 for three staff users on
  2026-11-30. `backend/src/config/trustProxy.js` trusts the socket peer and Google proxy hops
  only; `validate: { forwardedHeader: false }` on both limiters. Design: `architecture.md` §3.1.
  Tests: `trustProxy.test.js` (5).
- **Dependencies:** `npm audit fix` (no majors) in backend, Portal, Frontend, MobileApp —
  websocket-driver 0.8.3, react-router 7.18.6+, uuid; MobileApp gets the `@grpc/grpc-js`
  override the Portal has had since #218. Shipped dependencies audit clean except backend
  moderates that need firebase-admin 14.
- **CodeQL:** Dependabot groups `github/codeql-action*` (separate init/analyze bumps failed).
- **Hosting headers:** `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  strict-origin-when-cross-origin` on website and portal (live and QA configs). CSP later.
- **iOS privacy manifest:** `MobileApp/ios/App/App/PrivacyInfo.xcprivacy`, matching the App Store
  privacy answers; file-timestamp reason C617.1 for `@capacitor/filesystem`.
- **Firestore rules and indexes ship with every deploy** (`docs/delivery.md` rule 6). Both
  databases had run the rules of 2026-10-04; the live catch-all deny already covered the newer
  rules, so nothing was exposed.
- **PhonePe removed:** `utils/phonepe.js` and the `PHONEPE_*` deploy variables (Razorpay is the
  gateway). The `BACKEND_PHONEPE_*` GitHub secrets are deleted by an admin.
- Verified: backend `npm test` 661/661; Portal and Frontend `vite build`; iOS simulator build
  (manifest bundled); Android `assembleDebug`. `docs/releases/SYNC.md` gets its row with the
  release that carries these. User-visible: no.

### Filing date on a final task; Content-Security-Policy report-only (2026-12-07, #400, #423) ✅ Released v1.6.0-lt.36

Branch `fix/400-423-filing-date-csp`.
- **#400 — filing date mandatory on TDS / EPF / ESI:** the firm asked for GST's rule (the filing task
  cannot be completed without its filing date) on TDS Return Filing, TDS Payment, EPF, ESI and EPF & ESI.
  The engine already did this for any recurring service (`recurring.filingStep`, the FILING_DATE_REQUIRED
  gate in `transitionTask`), but the Repeats card's "Filing date recorded at" list left out every `final`
  step — and those workflows end on an authored final task ("Filing of TDS Return"). The list now leaves
  out only the generated "Completed" / "Done" marker (`isSyntheticFinalStep`). Authored final steps park
  on `COMPLETE_STEP` (#144), which the gate covers. No workflow has to change.
  e2e `recurring-services.spec.ts`: the test service ends on an authored final task, which the list offers.
- **#423 — CSP report-only:** one `Content-Security-Policy-Report-Only` header on `**` in `firebase.json`
  and `firebase.qa.json` (website and Portal; the apps' bundled Portal is not covered), plus
  `Reporting-Endpoints`. Reports go to `POST /api/public/csp-report` (`routes/cspReport.routes.js`):
  public by necessity, logs only, per-IP limit 60 / 15 min, 16 KB, Zod keeps six fields, URLs cut to origin
  + path (sign-in links carry tokens). Policy dry-run on the live home, blog, contact and Portal sign-in
  pages: 4 gaps found and added (GA collect, DoubleClick, Google Maps embed), then 0 violations. Rules:
  `docs/agents/security.md` §6a. Tests: `cspReport.test.js` (4), e2e `csp-report.spec.ts`.
- Verified: backend 708/708, Portal unit 8/8, Portal build, e2e recurring-services 15/15 + csp-report.
- Risks / open items: the firm still has to pick the filing task on each of the five services (Services →
  service → Repeats → "Filing date recorded at"; owner approval to set it for them); matters already open
  pick the rule up at once, so an in-progress filing task with no date can no longer be completed until a
  date is saved. CSP: signed-in Portal pages and GTM-added tags were not dry-run — the week of reports
  covers them; enforcing is a later change (QA first). `'unsafe-inline'` stays for scripts while GTM and the
  Meta pixel are inline. User-visible: #400 yes (Repeats card option); #423 no.

### TDS Sheet carry-forward and period filter; several filing dates per service (2026-12-12, #398, #400) ✅ Released v1.6.0-lt.37

The firm's comments of 8 Dec (#400) and 9 Dec (#398). Branch `feat/398-400-tds-sheet-filing-tags`.
- **#400 — several filing dates per service:** a service's Repeats setting holds `filingSteps: [{ step,
  label }]` (at most 6, one per task) instead of one `filingStep`; an older setting reads as one tag named
  "Filing" and is replaced on the next save (one source of truth). Each tag is its own "Add Filing Date",
  completion gate and "<name> filed on" tag on the matter; the sheet's "filing date" columns already worked
  per task. Repeats card: rows of task + name, add / remove, a task only once, Save blocked while a row has
  no task. `recurringFamilies.filingTagsOf`, `serviceRecurringSchema.filingSteps`.
- **#398 — TDS Sheet:** (1) a change to the client's carry-forward columns (user id, Traces / IT password,
  company, assignee, checker, client) on one quarter's row is carried to the client's later quarters, a
  cleared value cleared there too (`matterSheetSync.carryForwardSheetEdit`; the row key — TAN, Return Period
  — never moves); (2) a new quarter's row copies from the latest EARLIER quarter, not the last row created
  (`latestEarlierRow`), so a back period opened late does not copy a later quarter; (3) the Return Period
  filter the GST sheets have (a sheet with `periodDefault` now exposes `frequency`). A cleared password was
  already accepted (tested on qa-data 11 Dec: PATCH null / '' removes it) — not reproduced.
- Tests: `tdsSheetCarry.test.js` (2), `recurringFamilies.test.js` +1; backend 711/711. e2e
  `recurring-services.spec.ts` (second filing date via the card; Q2 edit reaches Q3, cleared password
  clears Q3, Q1 untouched) and `worksheets.spec.ts` (TDS period filter): 31/31 with `csp-report`.
- Risks / open items: TDS passwords are stored and shown as plain text, unlike the GST sheet's sealed
  password — owner to decide; the carry overwrites later quarters' values even if someone typed them there
  (as the GST sheet does). Production: EPF / ESI / EPF & ESI were re-saved by the firm with task 41 on
  8–9 Dec; after this release they can add task 44 as a second filing date. User-visible: yes.
- **TDS passwords sealed (12 Dec, owner):** Traces Password and IT Password are `secret: true` like the
  GST password (#279): stored encrypted under `secrets`, masked in the sheet, copied with one click
  (no portal is opened — the server sends a login link only for the GST password). A new quarter's row
  copies the sealed value; an edit or a clear carries to later quarters. Older plain values are sealed
  on their first reveal or edit. The Excel download no longer carries these two columns (as GST).


### TAN on the profile, values recorded on a task, reminder N days after opening, EPF & ESI Sheet (2026-12-12, #398, #403, #446) ✅ Released v1.6.0-lt.38

The firm's comments of 12 Dec on #398 and #403, and #446. Built in Ambyflow first (Stories 48.7–48.10, PR #57),
ported by content. Branch `feat/398-403-446-tan-reminder-values-epf`.
- **#398 TAN (bug):** the 9 Dec carry copied only from rows linked to the client; the firm's quarters were
  uploaded, so the TAN never carried. Now the TAN is on the client's profile (TAN Number) and fills every
  quarter's row; without one, a new quarter carries from uploaded rows matched by TAN or company name.
- **#398 four filing values:** a workflow task can list up to six values to record (date / text, required or
  not). LT sets "Filing of TDS Return" to Salary / Non-Salary Filing Date and PR No. of Salary / Non-Salary
  Filing, then links each to its TDS Sheet column under Edit columns → Filled from.
- **#403:** Remind the client → *Days after the matter opens* (5 → opened on the 1st, reminded on the 6th),
  for GST, TDS Return Filing and TDS Payment; set on each service's Repeats card after release. The two TDS
  reminder templates asked for already existed (one per recurring service, since lt.34).
- **#446:** EPF & ESI Sheet with the firm's columns; EPF No. / ESI No. on the client profile; passwords sealed
  and carried; statuses Filed / Pending from tasks. LT links its three services after release.
- Tests: backend 727/727 (new: recordFields, epfEsiSheet, tdsSheetCarry +2, recurringReminders +2);
  Portal build clean; e2e on qa-data: recurring-services, step-values, epf-esi-sheet, worksheets,
  matter-sheets, gst-return-filing 55/55 (12 Dec).
- Risks / open items: one row per matter on the EPF & ESI Sheet (separate EPF and ESI matters → two rows a
  month); existing clients have no TAN / EPF / ESI on their profile until entered; a matter over 7 days past
  its days-after reminder date when the setting is switched on is not reminded. User-visible: yes.

### Major dependency upgrades: firebase-admin 14, firebase 13; Capacitor 9 held (2026-12-07, #422) ✅ firebase parts released v1.6.0-lt.37; Capacitor 9 open

Branch `chore/422-major-upgrades`. Design notes: `architecture.md`, "Dependency sources and the
Node.js pin", paragraph "Major upgrades of 2026-12-07".
- **Backend `firebase-admin` 12.7 → 14.5.1.** v14 removes the `admin.*` namespace; all call sites
  use the modular entry points (`firebase-admin/app`, `/auth`, `/firestore`, `/storage`).
  Clears 7 of the 9 backend moderate advisories; the 2 left are `minimatch` under `nodemon` (dev).
- **`firebase` 12.19 → 13.4.0** in Portal, Frontend and MobileApp. No call site changed (13's
  breaking changes are all in AI Logic). Portal and MobileApp override the optional `firebase`
  peer of `@capacitor-firebase/authentication` 8.x (`^12.6.0`); its web layer never runs.
- **Capacitor 8 → 9: not done.** `@capacitor-firebase/authentication` has no Capacitor 9 release
  yet (9.0.0 is in its release PR), and 8.x under Capacitor 9's SwiftUI entry point does not get
  the sign-in return URL on iOS; 9.x also drops CocoaPods, so the iOS project moves to SPM with it.
  Capacitor 9 further needs Xcode 27, Android SDK 37 / AGP 9.4, minSdk 26 (drops Android 7.x) and
  edge-to-edge. Next step: a separate change once the plugin's 9.0.0 is published.
- User-visible: no.

### Dependency batch: Dependabot #450, #451, #452 and Frontend vite 7.3.8 (2026-12-19, no issue — weekly maintenance M-7) ✅ Released v1.6.0-lt.39

Branch `chore/deps-2026-12-19`. One PR in place of three Dependabot PRs that all touch `Portal/package-lock.json`.
- **#451** Portal `vite` 8.3.3 → 8.4.4 and **Frontend `vite` 7.3.7 → 7.3.8** (by hand; no Dependabot PR covered it): clears the two critical "network-exposed dev server" alerts. Dev only; neither `dev` script binds beyond localhost.
- **#452** Portal `minimatch` → 11.0.19 (dev). **#450** minor-and-patch group across Frontend, Portal and backend (45 updates); the one conflict, `Portal/package.json`, took the higher of each (`typescript-eslint` ^8.75.0, `vite` ^8.4.4).
- Left on purpose: MobileApp `tar` / `glob` / `minimatch` (19 high, 5 medium, dev only, under `@capacitor/cli` 8) clear only with `@capacitor/cli` 9.2.0, so they go with Capacitor 9 (#422). Backend `minimatch` under `nodemon` (dev) stays.
- Checks: backend `npm test` 727/727; Portal `npm run build` and `npm test` 8/8; Frontend `vite build`. `npm audit`: 0 critical/high in Portal, Frontend and backend.
- User-visible: no.

### Dependency batch: Dependabot #454, #458–#465 (2026-12-29, no issue — weekly maintenance) ✅ Released v1.6.0-lt.40

Branch `chore/deps-2026-12-29`. One PR in place of nine Dependabot PRs; five of them touch `Frontend/package.json` and its lockfile.
- **Actions and images:** #458 `softprops/action-gh-release` 3.1.0, #460 `google-github-actions/auth` 3.1.0, #459 new `node` image digest in `Dockerfile` and `Portal.Dockerfile`.
- **#461** minor-and-patch group (21 updates in Frontend, MobileApp, Portal, backend) and **#465** backend `domutils` 4.1.2, which clears the backend's one high production advisory (6 domutils DoS advisories).
- **Frontend majors.** Conflicts in `Frontend/package.json` took the higher of each; the lockfile was regenerated with `npm install --package-lock-only`.
  - **#454 `vite` 7.3.8 → 8.4.4** (Rolldown + Oxc). Oxc follows the JSX spec and rejects a bare `>` in JSX text, so twelve of them in four LLP pages became `&gt;` (renders the same). `build.rollupOptions.output.manualChunks`, `minify: 'terser'` and the prerender's `preview()` call work unchanged; `@vitejs/plugin-react` 5.2.0 accepts Vite 8.
  - **#462 `@emailjs/browser` 5:** listed in `package.json` but imported nowhere in `Frontend/`; no code change.
  - **#464 `framer-motion` 15:** the APIs used (`motion`, `useSpring`, `useTransform`, `useMotionValue`) are unchanged; no code change.
  - **#463 `eslint` 10 (dev):** the flat config already uses `defineConfig` from `eslint/config`; no change. `npm run lint` still fails as it did on `main` (55 problems, all pre-existing React Compiler / unused-var findings; `main` had 61); none is new.
- Checks: backend `npm test` 727/727; Portal `npm run build` and `npm test` 8/8; Frontend `npm run build` with prerender 152/152 routes (QA config); MobileApp `npm ci` and `npm test` 6/6 (no build script). `npm audit --omit=dev`: 0 in all four folders (backend was 1 high).
- User-visible: no.

### Supply chain: lockfile installs in the Docker images; firebase-tools pinned (2026-12-29, #470 #471) ✅ Released v1.6.0-lt.40

Branch `chore/supply-chain-470-471`. Found in the December supply-chain check (#425).
- **#470 Portal image.** The runtime stage no longer writes its own `package.json` and runs `npm install`.
  The static server's dependencies (express 4.22.3, compression 1.8.2, same majors as before) are in
  `Portal/server/package.json` + `package-lock.json`; `Portal.Dockerfile` copies both and runs
  `npm ci --omit=dev --ignore-scripts`. `/Portal/server` added to `.github/dependabot.yml`.
- **#470 backend image.** `Dockerfile` runs `npm ci --omit=dev --ignore-scripts`. The only install scripts
  in the tree are `@firebase/util`, `protobufjs` and `fsevents` (macOS); none is needed at runtime.
  `sharp` 0.35 has no install script and uses its prebuilt `@img/sharp-linuxmusl-*` packages.
- **#471.** Every `npm install -g firebase-tools` in `deploy-qa.yml`, `deploy-production.yml` and
  `deploy-website-content.yml` is now `firebase-tools@15.40.0 --ignore-scripts` (latest 15.x; major 15
  kept for multi-database support). Dependabot does not see versions in a `run:` line: bump by hand.
- Checks: Docker was not available on the developer Mac, so the image steps were run by hand in temporary
  copies on Node 26: Portal runtime `npm ci` + `node server.js` serves `index.html` gzip-compressed and
  `/health`; backend `npm ci --omit=dev --ignore-scripts` + `node backend/src/server.js` (dummy
  credentials) answers `/health` 200; a `package.json`/lockfile mismatch fails `npm ci`;
  `firebase-tools@15.40.0` installed with `--ignore-scripts` runs `firebase --version`.
- Risks / open items: the images themselves (alpine, musl `sharp`) are first built by the next QA deploy.
- User-visible: no.

### Dedicated runtime service accounts and Secret Manager (2026-12-29, #415) ✅ Released v1.6.0-lt.40

Branch `chore/security-hardening-415`. Recommender findings: all four Cloud Run services ran as the default
compute account (Editor), the API carried a service-account key and its passwords as plain env vars.
Design and role table: `architecture.md`, "Runtime service accounts and Secret Manager (#415, 2026-12-29)".
- **Owner script** `scripts/ops/415-hardening.sh qa | production | verify`: creates `lt-api-run`,
  `lt-portal-run`, `lt-api-qa-run`, `lt-portal-qa-run`; grants the API accounts Firestore (own database only,
  IAM condition), Firebase Auth admin, `storage.objectAdmin` on their own bucket, `serviceAccountTokenCreator`
  on themselves (signed upload URLs); the portal accounts nothing. Copies `RAZORPAY_KEY_SECRET`,
  `RAZORPAY_WEBHOOK_SECRET` and (production) `GMAIL_APP_PASSWORD` from the running service into Secret Manager
  without printing them, `secretAccessor` per secret to that service's account; `serviceAccountUser` on the four
  accounts for the deploy login. Idempotent; deletes nothing; rollback and post-release cleanup are commented.
- **Workflows:** `deploy-qa.yml` and `deploy-production.yml` deploy with `--service-account` and
  `--set-secrets`; the five key variables (`FIREBASE_PRIVATE_KEY`, `_ID`, `CLIENT_EMAIL`, `CLIENT_ID`,
  `CLIENT_CERT_URL`) are no longer passed. Other env vars unchanged.
- **Backend:** `config/firebaseCredential.js` — Application Default Credentials unless a full key is in the
  environment (local `.env`, rollback revision). Startup log names the mode (`credential: adc|key`).
- Order: Owner runs `qa` → merge → QA deploy and checks → Owner runs `production` → release tag → cleanup by hand
  (disable/delete the `firebase-adminsdk-fbsvc` key, delete unused GitHub secrets, Editor off the compute account).
- Tests: backend `npm test` 730/730 (new: firebaseCredential ×3). `scripts/ops/415-hardening.sh verify` run
  read-only against the project (2026-12-29): all four services on the compute account, no new accounts or secrets yet.
- Risks / open items: the ADC path (signBlob for signed URLs, Auth admin without a key) is proven only by the QA
  deploy; a release tag before the Owner's production part fails the deploy (the running revision keeps serving);
  the key may also sit in developers' `backend/.env` — check before deleting it; Cloud Build last ran as the compute
  account, so removing its Editor needs a check. User-visible: no.

### Content-Security-Policy enforced on website and Portal (2026-12-29, #423) ✅ Released v1.6.0-lt.40

Branch `fix/csp-enforce-2026-12-29`. Follows the report-only release (lt.36, 12 Dec).
- **Reports reviewed:** Cloud Logging `jsonPayload.csp.directive:*`, 12–29 Dec: 11,638 reports (production
  11,515, QA 123), every one `disposition: report`. No browser-extension noise at all.
- **Legitimate, added** (both files, identical policy):
  - `connect-src`: the Portal's production API `https://legal-terminus-api-ehmeeqnkdq-em.a.run.app` (8,806 —
    every signed-in Portal page), the website's API base `https://legal-terminus-web.web.app` (1,110 —
    prices, contact, register) and `https://legal-terminus-qa.web.app` (90, QA site opened on its
    `firebaseapp.com` host); Google Ads `https://www.googleadservices.com` (305) and
    `https://www.google.co.in` (108, `ads/ga-audiences`); `https://apis.google.com` (6, Firebase Auth gapi).
  - `script-src`: the PDF tools' CDN libraries by path — cdnjs `pdf.js`, `pdf-lib`, `jszip`, `jspdf`; unpkg
    `pdf-lib@1.17.1`, `@pdf-lib/fontkit@1.1.1`; jsdelivr `pdf-lib@1.17.1` (405 together). Scripts carry SRI.
  - `frame-src`: `https://legalterminus.com` (Firebase Auth iframe when the site is opened on `www.`) and
    `https://legal-terminus-qa.web.app` (same on QA's `firebaseapp.com` host) — 3.
- **Not added:** Meta pixel config posting to `mpc2-prod-21-is5qnl632q-uc.a.run.app/events` (782) and
  `e5-….ecs.us-east-2.on.aws/events` (12) — not Meta-owned hosts. **Decision (lt.40, 2026-12-30): blocked**, because their owner is unknown; a comment next to `connect-src` in both Hosting files says so.
  `eval` (3, GTM / fbevents) and `wasm-eval` (2) — too rare to justify `'unsafe-eval'`. 6 reports of origins
  the policy already allows (doubleclick, www.google.com, connect.facebook.net) — browser noise.
- Header renamed to `Content-Security-Policy` in `firebase.json` and `firebase.qa.json`; `report-uri` and
  `report-to` kept. `docs/agents/security.md` §6a and `architecture.md` updated.
- Verified: JSON valid; Frontend and Portal build; built sites served locally with the new header, headless
  Chromium on home, contact, a service enquiry page, blog, three PDF tools (PDF.js worker parses a PDF) and
  Portal sign-in: 0 violations (the old policy, enforced, gives 9 on the same pages).
- Risks / open items: signed-in Portal flows, Razorpay checkout, Google/Apple sign-in and EmailJS sending
  were not exercised locally — the QA checklist in the PR covers them. A new GTM tag or a change of the
  Portal API URL now needs a policy change first. User-visible: no (unless something is blocked).

### Website page speed: hydrate the prerender, defer tag scripts, lighter home page (2026-12-29, #474, #475, #476) ✅ Released v1.6.0-lt.40

From the December page-speed check (#425): every public page failed LCP and CLS on phones. **Why no
new epic:** follow-up of "Hosting and Firestore cost" above (#433, #435), same site, same kind of
work. Branch `perf/website-speed-2026-12-29`. Design: `architecture.md`, "Website: hydrated
prerender, deferred tags, Firebase on demand".
- **#474 hydrate:** `main.jsx` hydrates the prerendered HTML (`hydrateRoot`) instead of rebuilding
  it; the fallback shell (login, cart, 404, dev) still renders from scratch. `prerender.mjs` writes
  React's Suspense and text markers into the snapshot from the fiber tree, so the HTML hydrates.
  Mismatches found by opening all 152 prerendered routes in Chromium and fixed: footer sections and
  the About page sections (shown 500 ms after mount), the page loader (visible for 100 ms after
  mount), the cart count (localStorage), the blog post body (loaded in an effect), the floating
  contact button and the rotating reviews (timers, now still while prerendering), and Theme C's
  hero fit (1280 px size painted on phones; also `typography.js` measured a refit through the
  reduced-motion transition and left the blog heading overflowing). Footer logo: WebP at the same
  proportions (15 KiB, was a 130 KiB PNG) with width/height; a navigation's loading gap holds the
  footer below the fold. Left: three event-based pages whose FAQ answers nest `<div>` in `<p>`
  are detected by the prerender and render from scratch as before (not hydrated).
- **#475 tags:** GTM, the Google tag (GA4 + Ads) and the Meta Pixel keep their IDs; commands are
  queued at once, scripts load on first interaction or browser idle after load (3 s at most). No
  duplicate tag existed (one gtag loader, Ads is its second destination). No new CSP origin.
- **#476 home:** client logos load only once their section is within 800 px of the screen
  (`loading` lazy → eager; plain lazy left empty tiles scrolling into the strip). The doubled list
  stays: the marquee scrolls by `scrollLeft` and wraps at half the width, and the copies are the same
  files, fetched once. Testimonial and About images `loading="lazy"`, `decoding="async"`.
  Firebase no longer loads on public pages: Navbar loads it only with a stored sign-in, the
  checkout modal body and `ProtectedRoute` are lazy, the Google redirect is finished only on the
  return from Google. Home requests 324 → 68. Start-up no longer initialises Firebase, so the
  checkout modal and `registerUser.js` now use `getFirebaseAuth()` instead of a bare `getAuth()`
  (found by the e2e suite: Buy Now crashed the page); the Google return mark is cleared only by the
  load that came back with it.
- Lighthouse mobile, local build with `firebase.json`'s headers, median of 3, run before/after in
  turn: home LCP 15.2 → 3.4 s, CLS 1.08 → 0.02; GST page 18.6 → 2.2 s, 1.00 → 0.02; blog 10.2 →
  4.0 s, 1.04 → 0; post 12.0 → 3.9 s, 1.04 → 0; contact 14.0 → 1.8 s, 1.04 → 0. Home transfer
  3.7 → 1.5 MB. TBT did not improve (hydration and the tags still run in its window; noisy).
- Risks / open items: GA4, Ads and Meta page views to be confirmed in their consoles on QA; the
  cart/checkout modal now fetches its code on first open. Blog posts whose featured image has no
  dimensions still shift (29 of 73 posts over 0.1, up to about 0.23, in a headless check). Not done: self-hosting the five
  `randomuser.me` portraits. User-visible: no.

### Release lt.40: one maintenance build of #468, #470/#471, #473, #469 and #477 (2026-12-30) ✅ Released v1.6.0-lt.40

Branch `release/lt-40` from `main` (`e8e6beaa`); the five branches merged in order with `--no-ff`, so each
history stays: #468 dependencies, `chore/supply-chain-470-471` (no PR), #473 runtime service accounts, #469 CSP
enforce, #477 page speed. Fixes #470, #471, #474, #475, #476, #415 (after production), refs #423; replaces
Dependabot #454, #458–#465.
- **Conflicts:** only `epics.md` (every entry kept) and `architecture.md` (#469's "Enforced" paragraph and #473's
  service-account section, both kept). Lockfiles merged without conflict; `npm install --package-lock-only` in
  each of the five packages changed nothing.
- **CSP decision:** the two Meta Conversions API Gateway hosts (`mpc2-prod-21-is5qnl632q-uc.a.run.app`,
  `e5-cce25cf3b4a5476fbb3aaa2312efbe1a.ecs.us-east-2.on.aws`) stay out of `connect-src` and are blocked, because
  their owner is unknown. A `//` comment above the header in `firebase.json` / `firebase.qa.json` says so
  (firebase-tools reads both as CJSON; checked that the parsed policy is unchanged).
- **Found in the combination and fixed:** with Vite 8 (#468) the prerender (#477) captured the preload helper's
  absolute `http://localhost:4183/assets/…` links into all 153 pages, which the enforced CSP blocked (23 violations
  on home). `prerender.mjs` now rewrites the preview origin to `/` (`architecture.md`, #474 section).
- Checks: backend 730/730; Portal `npm run build` + 8/8; Frontend build with prerender 152/152 + 404; MobileApp 6/6;
  lint no worse than `main` (Frontend 54 vs 61, no new file/rule pair; Portal 3 vs 3); `npm audit --omit=dev` 0 in
  backend, Portal, Portal/server, Frontend and MobileApp (`main`: backend 1 high); Hosting emulator with the enforced
  policy, headless Chromium on home, GST registration, a blog post and contact: 0 violations, GTM, gtag, fbevents
  and the GA4 collect call load without interaction; no code refers to `FIREBASE_QA_SERVICE_ACCOUNT_JSON` or
  `FIREBASE_SERVICE_ACCOUNT_LEGAL_TERMINUS_WEB`.
- Before the production deploy: the Owner runs `scripts/ops/415-hardening.sh production`. `docs/releases/SYNC.md`
  row comes with the release tag.
- Risks / open items: the QA checklists of #469, #473 and #477 (in the PR). User-visible: no.
- **Released 2026-12-30:** PR #478 merged as `2d4c6fcd` (QA results: PR comment 8201075988); tag
  `v1.6.0-lt.40`; Deploy to Production run 52695143068 succeeded. API runs as `lt-api-run`
  (`legal-terminus-api-01283-j7p`), Portal as `lt-portal-run` (`legal-terminal-portal-00678-tbk`); secrets from
  Secret Manager, no Firebase private key (ADC). Logs after deploy: 481 requests, 0 5xx, 6 emails sent, an order
  created, no permission errors. Owner checked production by hand: website, Portal sign-in, upload/download,
  password reset email, contact form, mobile app. Closed #415, #470, #471, #474, #475, #476.
- Still open after release: the #415 cleanup (retire the `firebase-adminsdk` key, the old plain env vars and the
  default compute account's use; owner's go-ahead); the Owner removes the three temporary IAM roles from the admin
  login around 6 Jan 2027. The few `disposition: report` connect-src reports for the API `run.app` address after the
  deploy all came from one Portal tab opened before it, still under the old lt.36 report-only header (which did not
  list that address); the live `/portal/` response carries only the enforced header, which does. No follow-up needed.
