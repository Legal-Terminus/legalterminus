import { db } from '../config/firebase.js';
import { VALID_ROLES, isValidRole, canAssignRole } from '../config/roles.js';
import { logger } from "../config/logger.js";
import { logValue } from '../utils/sanitize.js';
import { invalidateIdentity } from '../middleware/auth.middleware.js';
import {
  upsertUser,
  getUserByUid,
  deleteUser,
  normalizeUserProfile,
} from '../services/userService.js';
import { afterClientProfileWrite } from '../services/clientName.service.js';
import { noteReads } from '../middleware/readMeter.middleware.js';

/**
 * Unified user-management controller (BMAD architecture §3.5).
 *
 * Single API surface for ALL user types — admin, manager, team_member, client.
 * All users live in the `users` collection; `role` is just a field. Replaces the
 * legacy split `/api/clients` + `/api/team-members` endpoints and the redundant
 * `clients` collection.
 */

const COLLECTION = 'users';

const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));

/**
 * #151: resolve the "Professional" picked in Role & Access to a {uid, name} pair.
 * Mirrors the matter-level handling professional (#85): store the UID as the
 * stable reference and snapshot the display name so lists and exports don't need
 * a join. An empty string means "clear it"; `undefined` means "leave unchanged".
 *
 * Throws an Error with `.status` so callers can surface a 400 rather than a 500.
 */
async function resolveProfessional(professionalUid) {
  if (professionalUid === undefined) return {}; // field absent — don't touch it
  if (professionalUid === '') return { professionalUid: null, professionalTitle: null };

  const doc = await db.collection(COLLECTION).doc(professionalUid).get();
  if (!doc.exists) {
    const err = new Error('Professional not found');
    err.status = 400;
    throw err;
  }
  const p = doc.data();
  if (p.role === 'client') {
    const err = new Error('Professional must be a staff user');
    err.status = 400;
    throw err;
  }
  return {
    professionalUid,
    professionalTitle: p.name || p.fullName || p.email || null,
  };
}

/* ================= STAFF LIST (#431) ================= */
// GET /api/portal/users/staff: every non-client user, in the few fields an
// assignee or professional picker needs. The matter page and the pickers used to
// page through ALL users (clients included) just to keep the staff, on every load
// and window focus. The list is cached here for 60 s and cleared whenever this
// controller writes a user, so a new or edited staff member shows at once.
const STAFF_CACHE_TTL_MS = 60_000;
const NON_CLIENT_ROLES = VALID_ROLES.filter((r) => r !== 'client');
let staffCache = null; // { at, data }
let pickerCache = null; // { at, data }

/** Drop both cached lists. Called after every write through the users router. */
export function clearStaffCache() { staffCache = null; pickerCache = null; }

export function toStaffRow(uid, d) {
  return clean({
    uid,
    name: d.name,
    fullName: d.fullName,
    email: d.email ?? '',
    role: d.role,
    designation: d.designation,
    createdAt: d.createdAt,
  });
}

export const listStaff = async (_req, res) => {
  try {
    if (!staffCache || Date.now() - staffCache.at > STAFF_CACHE_TTL_MS) {
      const snap = await db.collection(COLLECTION).where('role', 'in', NON_CLIENT_ROLES).get();
      staffCache = { at: Date.now(), data: snap.docs.map((doc) => toStaffRow(doc.id, doc.data())) };
      noteReads(_req, Math.max(1, snap.size));
    }
    res.status(200).json({ data: staffCache.data });
  } catch (error) {
    logger.error({ err: error }, 'Error listing staff');
    res.status(500).json({ message: 'Could not load the staff list. Please try again.' });
  }
};

/** #431: the Create Matter picker's row: a staff row plus the client fields it reads. */
export function toPickerRow(uid, d) {
  return clean({
    ...toStaffRow(uid, d),
    organisation: d.organisation,
    gstReturnFrequency: d.gstReturnFrequency,
    recurring: d.recurring,
  });
}

// GET /api/portal/users/picker: everyone, in picker fields. Create Matter used to
// page through every full user document on each open; this is served from a 60 s
// cache (cleared on any user write here), so opening the modal is usually free.
export const listPickable = async (_req, res) => {
  try {
    if (!pickerCache || Date.now() - pickerCache.at > STAFF_CACHE_TTL_MS) {
      const snap = await db.collection(COLLECTION).get();
      pickerCache = { at: Date.now(), data: snap.docs.map((doc) => toPickerRow(doc.id, doc.data())) };
      noteReads(_req, Math.max(1, snap.size));
    }
    res.status(200).json({ data: pickerCache.data });
  } catch (error) {
    logger.error({ err: error }, 'Error listing users for the picker');
    res.status(500).json({ message: 'Could not load the list of people. Please try again.' });
  }
};

/* ================= LIST USERS ================= */
// GET /api/portal/users?role=client|team_member|manager|admin  (role optional)
export const listUsers = async (req, res) => {
  try {
    // limit/cursor validated+coerced by paginationSchema; role is a free filter.
    const { role, limit, cursor } = req.query;

    const roleFilter = role && isValidRole(role) ? role : null;
    let query = db.collection(COLLECTION);
    let data;
    let nextCursor;

    if (roleFilter) {
      // Filtering by role + orderBy('createdAt') would need a composite index
      // (role ASC, createdAt DESC). To avoid that dependency we filter in
      // Firestore and sort the result in memory. Fine at current scale; if the
      // filtered set grows large, add the composite index and order server-side.
      const snapshot = await query.where('role', '==', roleFilter).get();
      data = snapshot.docs
        .map((doc) => ({ uid: doc.id, ...doc.data() }))
        .sort((a, b) => {
          const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return tb - ta;
        });
      // In-memory paging over the sorted set (cursor = last uid of prev page).
      if (cursor) {
        const idx = data.findIndex((u) => u.uid === cursor);
        if (idx >= 0) data = data.slice(idx + 1);
      }
      const hasMore = data.length > limit;
      data = data.slice(0, limit);
      nextCursor = hasMore && data.length ? data[data.length - 1].uid : null;
    } else {
      // No role filter: order + paginate in Firestore (single-field index only).
      // NOTE: orderBy('createdAt') silently DROPS docs lacking the field — every
      // user doc is guaranteed `createdAt` by the upsertUser write path + the
      // backfill-user-createdat.js migration. If a legacy doc ever lacks it,
      // run that backfill rather than removing the orderBy.
      query = query.orderBy('createdAt', 'desc').limit(limit);
      if (cursor) {
        const cursorDoc = await db.collection(COLLECTION).doc(cursor).get();
        if (cursorDoc.exists) query = query.startAfter(cursorDoc);
      }
      const snapshot = await query.get();
      data = snapshot.docs.map((doc) => ({ uid: doc.id, ...doc.data() }));
      nextCursor = snapshot.docs.length === limit
        ? snapshot.docs[snapshot.docs.length - 1].id
        : null;
    }

    res.status(200).json({ data, nextCursor });
  } catch (error) {
    logger.error({ err: error }, 'Error listing users:');
    res.status(500).json({ message: "Internal server error" });
  }
};

/* ================= USER COUNTS ================= */
// GET /api/portal/users/counts → { all, admin, manager, team_member, client }
// Uses Firestore count() aggregation: one cheap query per group, no doc reads,
// accurate at any scale (powers the role tabs without fetching all users).
export const getUserCounts = async (req, res) => {
  try {
    const base = db.collection(COLLECTION);
    const groups = ['all', ...VALID_ROLES];

    const results = await Promise.all(
      groups.map((g) => {
        const q = g === 'all' ? base : base.where('role', '==', g);
        return q.count().get().then((snap) => [g, snap.data().count]);
      })
    );

    res.status(200).json(Object.fromEntries(results));
  } catch (error) {
    logger.error({ err: error }, 'Error counting users:');
    res.status(500).json({ message: "Internal server error" });
  }
};

/* ================= GET SINGLE USER ================= */
// GET /api/portal/users/:uid
export const getUser = async (req, res) => {
  try {
    const user = await getUserByUid(req.params.uid);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.status(200).json(user);
  } catch (error) {
    logger.error({ err: error }, 'Error fetching user:');
    res.status(500).json({ message: "Internal server error" });
  }
};

/* ================= CREATE / UPSERT USER ================= */
// POST /api/portal/users  — body includes role + all profile fields
export const createUser = async (req, res) => {
  try {
    const adminUid = req.user?.uid || 'admin';
    // Body shape, required fields, role enum, and formats are guaranteed by
    // createUserSchema (validate middleware). Only authorization remains here.
    const {
      name, email, phone, role,
      designation, joiningDate, fathersName, dateOfBirth, address,
      organisation, businessName, professionalName, professionalUid, groupCompany, gstNumber, panNumber, tanNumber, epfNumber, esiNumber, aadhaarNumber, state, emailIds,
      altPhone, contactDesignation, // #205
      gstReturnFrequency, // #219
    } = req.body;

    // Privilege guard: a manager cannot create admin/manager accounts (escalation).
    if (!canAssignRole(req.user?.role, role)) {
      return res.status(403).json({ message: `You are not allowed to assign the role '${role}'.` });
    }

    // #151: validate + snapshot the assigned professional before any write.
    const professional = await resolveProfessional(professionalUid);

    // Build role-appropriate profile (clean() strips undefined for the other role's fields).
    const profileData = clean({
      name, email, phone,
      designation, joiningDate, fathersName, dateOfBirth, address,
      organisation, businessName, professionalName, groupCompany, gstNumber, panNumber, tanNumber, epfNumber, esiNumber, aadhaarNumber, state,
      altPhone, contactDesignation,
      // #219: the day it was chosen decides the first period opened.
      ...(role === 'client' && gstReturnFrequency ? { gstReturnFrequency, gstReturnFrequencySetAt: new Date().toISOString() } : {}),
      ...professional,
      emailIds: role === 'client'
        ? (emailIds && emailIds.length > 0 ? emailIds : [email])
        : undefined,
    });

    const result = await upsertUser(email, role, profileData, {
      sendEmail: true,
      authProvider: 'email',
      createdBy: adminUid,
    });

    res.status(result.isUpdate ? 200 : 201).json({
      uid: result.uid,
      email: result.email,
      name: result.name,
      role: result.role,
      isUpdate: result.isUpdate,
      scenario: result.scenario,
      message: result.message,
    });
  } catch (error) {
    // resolveProfessional() tags client errors with a status (#151) — surface
    // those as 400s instead of masking a bad reference as a server fault.
    if (error?.status) return res.status(error.status).json({ message: error.message });
    logger.error({ err: error }, 'Error creating user:');
    res.status(500).json({ message: "Internal server error" });
  }
};

/* ================= UPDATE USER ================= */
// PATCH /api/portal/users/:uid
export const updateUser = async (req, res) => {
  try {
    const { uid } = req.params;
    const adminUid = req.user?.uid || 'admin';

    const current = await getUserByUid(uid);
    if (!current) return res.status(404).json({ message: 'User not found' });

    const {
      name, phone, role,
      designation, joiningDate, fathersName, dateOfBirth, address,
      organisation, businessName, professionalName, professionalUid, groupCompany, gstNumber, panNumber, tanNumber, epfNumber, esiNumber, aadhaarNumber, state, emailIds,
      altPhone, contactDesignation, // #205
      gstReturnFrequency, // #219
    } = req.body;

    // #151: validate + snapshot the assigned professional before any write.
    const professional = await resolveProfessional(professionalUid);

    // Role is a privileged field: only admin may write it (BMAD E09-S03).
    // For any non-admin caller we drop `role` from the update entirely — it can
    // never be persisted from a non-admin request, regardless of what was sent.
    const roleChangeRequested = !!role && role !== current.role;
    if (roleChangeRequested && !canAssignRole(req.user?.role, role)) {
      return res.status(403).json({ message: `You are not allowed to assign the role '${role}'.` });
    }
    // Self-role-change guard (E09-S03): a user may not change their OWN role.
    // An admin demoting themselves could lock the org out of admin functions;
    // role changes must always be made by a different admin.
    if (roleChangeRequested && uid === req.user?.uid) {
      return res.status(403).json({ message: 'You cannot change your own role. Ask another admin to do it.' });
    }
    // Role is privileged: only persist it when the caller may assign it.
    const writableRole = roleChangeRequested && canAssignRole(req.user?.role, role) ? role : undefined;

    const updates = clean({
      // Canonicalise name/phone (mirrors fullName/mobile) so edits never reintroduce drift.
      ...normalizeUserProfile({ name, phone }),
      role: writableRole,
      designation, joiningDate, fathersName, dateOfBirth, address,
      organisation, businessName, professionalName, groupCompany, gstNumber, panNumber, tanNumber, epfNumber, esiNumber, aadhaarNumber, state,
      altPhone, contactDesignation,
      // #219: a change of frequency restarts the clock — the first period opened
      // is the one whose 1st falls on or after today. '' switches it off.
      ...(gstReturnFrequency !== undefined && (gstReturnFrequency || null) !== (current.gstReturnFrequency ?? null)
        ? { gstReturnFrequency: gstReturnFrequency || null, gstReturnFrequencySetAt: gstReturnFrequency ? new Date().toISOString() : null }
        : {}),
      // #151: {} when absent (leave as-is), explicit nulls when cleared to "None".
      ...professional,
      emailIds: emailIds && emailIds.length > 0 ? emailIds : undefined,
      updatedAt: new Date().toISOString(),
      updatedBy: adminUid,
    });

    await db.collection(COLLECTION).doc(uid).set(updates, { merge: true });
    // A changed role must apply on this user's next request, not after the
    // 60s identity cache expires.
    invalidateIdentity(uid);

    // #277: a renamed client's existing matters still showed the old name —
    // `clientName` on a matter is a copy, and nothing refreshed it.
    if (updates.name !== undefined) {
      await afterClientProfileWrite(db, uid, { ...current, ...updates });
    }

    // Sync the Firebase custom claim only when a role was actually (and
    // legitimately) written. `role` itself is already persisted in `updates`.
    if (writableRole) {
      const { getAuth } = await import('../config/firebase.js');
      try {
        await getAuth().setCustomUserClaims(uid, { role: writableRole });
      } catch (e) {
        logger.warn({ err: e, uid: logValue(uid) }, '[updateUser] Could not set claims');
      }
    }

    res.status(200).json({ uid, message: 'User updated successfully', roleChanged: !!role && role !== current.role });
  } catch (error) {
    // resolveProfessional() tags client errors with a status (#151).
    if (error?.status) return res.status(error.status).json({ message: error.message });
    logger.error({ err: error }, 'Error updating user:');
    res.status(500).json({ message: "Internal server error" });
  }
};

/* ================= BULK REASSIGN WORK ================= */
// POST /api/portal/users/:uid/reassign   body: { toUid }   (admin only)
// Moves ALL of a user's open work to another staff user in one operation:
//   • matter-level ownership  (tasks.assignedTo == :uid)
//   • step-level ownership     (collectionGroup steps.assignedTo == :uid)
// This is the companion to the delete guard (E11-S02): an admin offboarding a
// team member reassigns their work here, then the user becomes deletable. The
// target must be an existing STAFF user (never a client). Idempotent: running it
// with no matching work simply reports 0 moved.
export const reassignUserWork = async (req, res) => {
  try {
    const { uid } = req.params;
    const { toUid } = req.body; // validated non-empty by reassignWorkSchema

    if (toUid === uid) {
      return res.status(400).json({ message: 'Cannot reassign a user to themselves.' });
    }

    const [fromUser, toUser] = await Promise.all([getUserByUid(uid), getUserByUid(toUid)]);
    if (!fromUser) return res.status(404).json({ message: 'Source user not found' });
    if (!toUser) return res.status(404).json({ message: 'Target user not found' });
    if (toUser.role === 'client') {
      return res.status(400).json({ message: 'Cannot reassign work to a client.' });
    }

    const now = new Date().toISOString();

    // 1) Matter-level ownership.
    const matters = await db.collection('tasks').where('assignedTo', '==', uid).get();

    // 2) Step-level ownership across all matters (collection-group).
    let steps = { docs: [], size: 0 };
    try {
      steps = await db.collectionGroup('steps').where('assignedTo', '==', uid).get();
    } catch (e) {
      // Missing collection-group index → can't safely complete a full reassign.
      logger.warn({ err: e?.message }, 'reassignUserWork: step collection-group query failed (index missing?)');
      return res.status(503).json({
        message: 'Step reassignment is temporarily unavailable (search index not ready). Try again shortly.',
      });
    }

    // Batch the writes (cap 500/batch; chunk to be safe). Touch the parent task's
    // updatedAt so reassigned matters resurface in lists.
    const allWrites = [
      ...matters.docs.map((d) => ({ ref: d.ref, data: { assignedTo: toUid, updatedAt: now } })),
      ...steps.docs.map((d) => ({ ref: d.ref, data: { assignedTo: toUid, updatedAt: now } })),
    ];
    for (let i = 0; i < allWrites.length; i += 450) {
      const batch = db.batch();
      allWrites.slice(i, i + 450).forEach((w) => batch.set(w.ref, w.data, { merge: true }));
      await batch.commit();
    }

    logger.info({ uid: logValue(uid), toUid: logValue(toUid), matters: matters.size, steps: steps.size }, '[reassignUserWork] Work reassigned');
    res.status(200).json({
      message: 'Work reassigned successfully',
      mattersMoved: matters.size,
      stepsMoved: steps.size,
    });
  } catch (error) {
    logger.error({ err: error }, 'Error reassigning user work:');
    res.status(500).json({ message: 'Internal server error' });
  }
};

/* ================= DELETE USER ================= */
// DELETE /api/portal/users/:uid  (admin only — enforced at route)
export const removeUser = async (req, res) => {
  try {
    const { uid } = req.params;
    const user = await getUserByUid(uid);
    if (!user) return res.status(404).json({ message: 'User not found' });

    // Guard: refuse to delete a user who still has tasks (as client or assignee).
    // Deleting would orphan task history / leave dangling refs. The admin must
    // reassign or close those tasks first. (count() = cheap aggregation, no reads.)
    // Includes STEP-level assignment (E11-S02): pre-assignment + per-step "Step
    // owner" route users onto steps without making them the matter owner, so a
    // matter-level check alone would let us orphan those steps with a dead UID.
    const [asClient, asAssignee, asStepAssignee] = await Promise.all([
      db.collection('tasks').where('clientUid', '==', uid).count().get(),
      db.collection('tasks').where('assignedTo', '==', uid).count().get(),
      db.collectionGroup('steps').where('assignedTo', '==', uid).count().get()
        .catch((e) => {
          // collection-group count index may be missing → degrade (don't 500 a
          // delete). Matter-level checks still apply.
          logger.warn({ err: e?.message }, 'removeUser: step-assignee count failed (index missing?)');
          return { data: () => ({ count: 0 }) };
        }),
    ]);
    const clientMatterCount = asClient.data().count;
    const staffWorkCount = asAssignee.data().count + asStepAssignee.data().count;
    const taskCount = clientMatterCount + staffWorkCount;
    if (taskCount > 0) {
      // Two distinct blockers, handled differently by the caller:
      //  • staff work (assignee/step) → REASSIGNABLE to another staff member;
      //  • client-owned matters (clientUid) → NOT reassignable (a matter belongs to
      //    its client) — those matters must be deleted/closed first.
      // `reassignable` tells the UI whether the reassign-then-delete flow applies.
      const isClientOwner = clientMatterCount > 0;
      const message = isClientOwner
        ? `This client still owns ${clientMatterCount} matter(s). Delete or close those matters before deleting the client${staffWorkCount > 0 ? ` (they also hold ${staffWorkCount} assigned step/task)` : ''}.`
        : `This user is assigned to ${staffWorkCount} task(s)/step(s). Reassign them before deleting.`;
      return res.status(409).json({
        message,
        taskCount,
        clientMatterCount,
        staffWorkCount,
        reassignable: !isClientOwner && staffWorkCount > 0,
      });
    }

    // No tasks → safe to delete the user, their Auth account, and the
    // payments subcollection (handled inside deleteUser).
    const result = await deleteUser(uid);
    // LT #205: a deleted client takes its Client Database record with it, so a
    // re-used uid can never inherit someone else's contact details.
    if (user.role === 'client') {
      await db.collection('clientDatabase').doc(uid).delete().catch((err) => {
        logger.warn({ err, uid }, 'removeUser: could not delete the client database record');
      });
    }
    res.status(200).json({ message: 'User deleted successfully', ...result });
  } catch (error) {
    logger.error({ err: error }, 'Error deleting user:');
    res.status(500).json({ message: "Internal server error" });
  }
};

/* ── #166: additional logins for a client organisation ──────────────────────
 *
 * A client may need to give a partner or team member access to the same matters.
 * Rather than sharing one password, each person gets their OWN Firebase Auth
 * account whose users doc carries `primaryClientUid` pointing at the account that
 * owns the matters. Authorisation resolves through that link (see
 * `clientScopeUid` in tasks.controller.js), so an additional login can do exactly
 * what the primary can — approve, reject, upload, download — while the audit
 * trail still records which individual acted.
 *
 * Only a PRIMARY client can host logins: an additional login cannot itself spawn
 * more (no chains), which keeps the link one level deep and easy to reason about.
 */

/** Load a client that is allowed to host additional logins, or send an error. */
async function loadPrimaryClient(res, uid) {
  const snap = await db.collection(COLLECTION).doc(uid).get();
  if (!snap.exists) { res.status(404).json({ message: 'User not found' }); return null; }
  const data = snap.data();
  if (data.role !== 'client') {
    res.status(400).json({ message: 'Additional logins can only be added to a client.' });
    return null;
  }
  if (data.primaryClientUid) {
    res.status(400).json({
      message: 'This is already an additional login. Add further logins on the main client account.',
    });
    return null;
  }
  return data;
}

// GET /api/portal/users/:uid/logins
export const listClientLogins = async (req, res) => {
  try {
    const primary = await loadPrimaryClient(res, req.params.uid);
    if (!primary) return;

    const snap = await db.collection(COLLECTION)
      .where('primaryClientUid', '==', req.params.uid)
      .get();

    const logins = snap.docs.map((d) => {
      const u = d.data();
      return { uid: d.id, email: u.email, name: u.name ?? null, status: u.status ?? 'active', createdAt: u.createdAt ?? null };
    });
    res.json({ data: logins });
  } catch (err) {
    logger.error({ err }, 'listClientLogins error:');
    res.status(500).json({ message: 'Failed to load additional logins' });
  }
};

// POST /api/portal/users/:uid/logins  { email, name? }
export const addClientLogin = async (req, res) => {
  try {
    const primaryUid = req.params.uid;
    const primary = await loadPrimaryClient(res, primaryUid);
    if (!primary) return;

    const { email, name } = req.body;
    if (email === primary.email) {
      return res.status(400).json({ message: 'That is already the main login for this client.' });
    }

    // Refuse if the address already belongs to ANY account — silently re-pointing
    // an existing user (possibly staff) at this client would be a privilege bug.
    const existing = await db.collection(COLLECTION).where('email', '==', email).limit(1).get();
    if (!existing.empty) {
      return res.status(409).json({ message: 'That email already belongs to another user.' });
    }

    const result = await upsertUser(email, 'client', {
      name: name || email.split('@')[0],
      // The link that makes this account act for the primary client.
      primaryClientUid: primaryUid,
      organisation: primary.organisation ?? undefined,
    }, { sendEmail: true, authProvider: 'email', createdBy: req.user?.uid ?? null });

    res.status(201).json({ uid: result.uid, email, name: name || email.split('@')[0], primaryClientUid: primaryUid });
  } catch (err) {
    logger.error({ err }, 'addClientLogin error:');
    res.status(500).json({ message: 'Failed to add the additional login' });
  }
};

// DELETE /api/portal/users/:uid/logins/:loginUid
export const removeClientLogin = async (req, res) => {
  try {
    const { uid: primaryUid, loginUid } = req.params;
    const snap = await db.collection(COLLECTION).doc(loginUid).get();
    if (!snap.exists) return res.status(404).json({ message: 'Login not found' });

    // Only remove a login that actually belongs to THIS client — never a primary
    // account, and never someone else's login.
    if (snap.data().primaryClientUid !== primaryUid) {
      return res.status(400).json({ message: 'That login does not belong to this client.' });
    }

    await deleteUser(loginUid);
    res.json({ message: 'Additional login removed' });
  } catch (err) {
    logger.error({ err }, 'removeClientLogin error:');
    res.status(500).json({ message: 'Failed to remove the additional login' });
  }
};
