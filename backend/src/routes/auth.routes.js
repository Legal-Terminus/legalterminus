import express from "express";
import { buildSignInProfile } from "../services/signInProfile.js";
import { getAuth } from "firebase-admin/auth";
import { verifyToken, requireRole } from "../middleware/auth.middleware.js";
import { getDb } from "../config/firebase.js";
import { VALID_ROLES, canAssignRole, ACCOUNT_DELETION_ROLES } from "../config/roles.js";
import { validate } from "../middleware/validate.middleware.js";
import { deletionRequestSchema } from "../schemas/accountDeletion.schema.js";
import { requestDeletion } from "../services/accountDeletion.service.js";
import { logger } from "../config/logger.js";
import {
  upsertUser,
  getUserByEmail,
  updateUserRole,
  normalizeUserProfile,
} from "../services/userService.js";
import { termsAcceptanceFields } from "../services/termsAcceptance.js";
import { afterClientProfileWrite } from "../services/clientName.service.js";

const router = express.Router();

/**
 * GET /api/auth/firebase-config
 * Returns Firebase configuration for client-side initialization
 * Public endpoint (no authentication required)
 */
router.get("/firebase-config", (req, res) => {
  try {
    const firebaseConfig = {
      apiKey: process.env.VITE_FIREBASE_API_KEY,
      authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: process.env.VITE_FIREBASE_APP_ID,
      measurementId: process.env.VITE_FIREBASE_MEASUREMENT_ID,
    };

    // Validate that all required config values exist
    const requiredFields = [
      "apiKey",
      "authDomain",
      "projectId",
      "storageBucket",
      "messagingSenderId",
      "appId",
    ];

    const missingFields = requiredFields.filter((field) => !firebaseConfig[field]);

    if (missingFields.length > 0) {
      return res.status(500).json({
        success: false,
        error: "Missing Firebase configuration",
        missingFields,
      });
    }

    res.json({
      success: true,
      config: firebaseConfig,
    });
  } catch (error) {
    logger.error({ err: error }, '[FIREBASE_CONFIG_ERROR]');
    res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
});

/**
 * POST /api/auth/register
 * Handles user registration/sync for all scenarios:
 * 1. New self-signup (Google/Email) → Create as 'client'
 * 2. Admin creates user → Preserve admin-assigned role
 * 3. Admin + Google merge → Link accounts, preserve admin role
 * 
 * Auth: Bearer <firebase_id_token>
 * Body: { fullName, mobile, businessName, state, provider: 'google' | 'email', termsAccepted?: true }
 */
router.post("/register", verifyToken, async (req, res) => {
  try {
    const { uid, email, photoURL } = req.user;
    const { fullName, mobile, businessName, state, provider = 'email' } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, error: 'Email required' });
    }

    // Check if user exists with this email (admin-created scenario)
    const existingUser = await getUserByEmail(email);

    // Determine role:
    // - If exists in our system: use their existing role
    // - If new: default to 'client'
    const role = existingUser?.role || 'client';

    // #35: the first agreement to the Terms & Privacy Policy is kept (see
    // termsAcceptance.js). The user's own document, read only when they agreed.
    let terms = {};
    if (req.body?.termsAccepted === true) {
      const own = await getDb().collection('users').doc(uid).get();
      terms = termsAcceptanceFields(req.body, own.exists ? own.data() : null);
    }

    // #277: see buildSignInProfile — sign-in must not overwrite an existing
    // profile's name (with the email address) or its contact details (with blanks).
    const profileData = buildSignInProfile(existingUser, {
      email, fullName, mobile, businessName, state, provider, photoURL, terms,
    });

    // Call unified upsertUser service
    const result = await upsertUser(
      email,
      role,
      profileData,
      {
        sendEmail: false, // Don't send email on login
        authProvider: provider,
        createdBy: 'auth_register',
      }
    );

    res.status(result.isUpdate ? 200 : 201).json({
      success: true,
      user: {
        uid: result.uid,
        email: result.email,
        name: result.name,
        role: result.role,
      },
      created: !result.isUpdate,
      scenario: result.scenario,
      isUpdate: result.isUpdate,
      message: result.message,
    });
  } catch (error) {
    logger.error({ err: error }, '[REGISTER_ERROR]');
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

/**
 * GET /api/auth/me
 * Returns the Firestore profile for the authenticated user.
 * Auth: Bearer <firebase_id_token>
 */
router.get("/me", verifyToken, async (req, res) => {
  try {
    const { uid } = req.user;
    const db = getDb();

    const doc = await db.collection('users').doc(uid).get();
    if (!doc.exists) {
      return res.status(404).json({
        success: false,
        error: "User profile not found. Call POST /api/auth/register first.",
      });
    }

    res.json({ success: true, user: { uid, ...doc.data() } });
  } catch (error) {
    logger.error({ err: error }, '[GET_ME_ERROR]');
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

/**
 * PATCH /api/auth/me
 * Self-service profile update for the authenticated user. Only safe, self-owned
 * profile fields are writable — `role`, `email`, status, etc. are NEVER editable
 * here (role changes go through admin-only paths). uid is taken from the verified
 * token, so a user can only ever update their own document.
 * Auth: Bearer <firebase_id_token>
 * Body: { name?, phone?, address?, businessName?, state?, organisation? }
 */
router.patch("/me", verifyToken, async (req, res) => {
  try {
    const { uid } = req.user;
    const db = getDb();

    const { name, phone, address, businessName, state, organisation } = req.body;
    // Canonicalise name/phone (mirrors fullName/mobile) — same as the admin path.
    const updates = {
      ...normalizeUserProfile({ name, phone }),
      ...(address !== undefined && { address: String(address).slice(0, 500) }),
      ...(businessName !== undefined && { businessName: String(businessName).slice(0, 200) }),
      ...(state !== undefined && { state: String(state).slice(0, 100) }),
      ...(organisation !== undefined && { organisation: String(organisation).slice(0, 200) }),
      updatedAt: new Date().toISOString(),
    };

    await db.collection('users').doc(uid).set(updates, { merge: true });
    const doc = await db.collection('users').doc(uid).get();
    // #277: a client renaming themselves renames their existing matters too.
    if (updates.name !== undefined) await afterClientProfileWrite(db, uid, doc.data());
    res.json({ success: true, user: { uid, ...doc.data() } });
  } catch (error) {
    logger.error({ err: error }, '[PATCH_ME_ERROR]');
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

/**
 * GET /api/auth/me/orders
 * Returns the authenticated user's payment/order history from the
 * users/{uid}/payments subcollection (written by the PayU flow), newest first.
 * Auth: Bearer <firebase_id_token>
 */
router.get("/me/orders", verifyToken, async (req, res) => {
  try {
    const { uid } = req.user;
    const db = getDb();

    const snap = await db.collection('users').doc(uid).collection('payments').get();
    const orders = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        const ta = a.paymentDate?._seconds ? a.paymentDate._seconds * 1000 : new Date(a.paymentDate ?? 0).getTime();
        const tb = b.paymentDate?._seconds ? b.paymentDate._seconds * 1000 : new Date(b.paymentDate ?? 0).getTime();
        return tb - ta;
      });

    res.json({ success: true, orders });
  } catch (error) {
    logger.error({ err: error }, '[GET_ME_ORDERS_ERROR]');
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

/**
 * POST /api/auth/me/deletion-request — E29-S08.
 * The signed-in person asks for THEIR OWN account to be deleted (App Store 5.1.1(v)).
 * The account is the token's (req.user.uid), never a body field. Every role but admin
 * (ACCOUNT_DELETION_ROLES). Under /api/auth, so the strict rate limiter applies.
 * Effect: profile marked, sign-in disabled, admins emailed once; an Admin completes the
 * deletion from Users. 202 every time, including a repeat (idempotent).
 * Body: { reason?: string (≤500) }
 */
router.post(
  "/me/deletion-request",
  verifyToken,
  requireRole(ACCOUNT_DELETION_ROLES),
  validate(deletionRequestSchema),
  async (req, res) => {
    try {
      await requestDeletion({
        db: getDb(),
        auth: getAuth(),
        uid: req.user.uid,
        reason: req.body.reason,
        log: req.log ?? logger,
      });
      res.status(202).json({
        success: true,
        message: "Your deletion request was received. The firm will delete your account within 30 days.",
      });
    } catch (error) {
      (req.log ?? logger).error({ err: error }, "[ACCOUNT_DELETION_REQUEST_ERROR]");
      res.status(500).json({ success: false, error: "Internal server error" });
    }
  },
);

/**
 * PATCH /api/auth/set-role
 * Admin-only: update a user's role and sync the Firebase custom claim.
 * Auth: Bearer <firebase_id_token> with role = admin
 * Body: { targetUid, role }
 */
router.patch("/set-role", verifyToken, requireRole("admin"), async (req, res) => {
  try {
    const { targetUid, role } = req.body;
    if (!targetUid || !VALID_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        error: `role must be one of: ${VALID_ROLES.join(", ")}`,
      });
    }

    // Privilege guard: caller may only assign roles permitted for their own role.
    if (!canAssignRole(req.user.role, role)) {
      return res.status(403).json({
        success: false,
        error: `You are not allowed to assign the role '${role}'.`,
      });
    }

    // Use unified service to update role
    const result = await updateUserRole(targetUid, role);

    res.json({ success: true, ...result });
  } catch (error) {
    logger.error({ err: error }, '[SET_ROLE_ERROR]');
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

/**
 * POST /api/auth/admin/create-user
 * Admin-only: create a user account server-side with a set role.
 * Now uses unified upsertUser service for consistency.
 * Auth: Bearer <firebase_id_token> with role = admin
 * Body: { email, fullName, role, mobile?, designation?, dateOfJoining? }
 */
router.post("/admin/create-user", verifyToken, requireRole("admin"), async (req, res) => {
  try {
    const { email, fullName, role, mobile, designation, dateOfJoining } = req.body;

    if (!email || !fullName || !VALID_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        error: "email, fullName and a valid role are required",
      });
    }

    // Privilege guard: caller may only assign roles permitted for their own role.
    if (!canAssignRole(req.user.role, role)) {
      return res.status(403).json({
        success: false,
        error: `You are not allowed to assign the role '${role}'.`,
      });
    }

    const now = new Date().toISOString();

    // Use unified upsertUser service
    const result = await upsertUser(
      email,
      role,
      {
        name: String(fullName).slice(0, 200),
        fullName: String(fullName).slice(0, 200),
        email,
        mobile: String(mobile || "").replace(/[^0-9+\-() ]/g, "").slice(0, 20),
        designation: String(designation || "").slice(0, 100),
        dateOfJoining: dateOfJoining || now,
      },
      {
        sendEmail: true,
        authProvider: 'email',
        createdBy: req.user.uid,
      }
    );

    res.status(result.isUpdate ? 200 : 201).json({
      success: true,
      user: {
        uid: result.uid,
        email: result.email,
        name: result.name,
        role: result.role,
      },
      isUpdate: result.isUpdate,
      scenario: result.scenario,
      message: result.message,
    });
  } catch (error) {
    logger.error({ err: error }, '[ADMIN_CREATE_USER_ERROR]');
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

export default router;
