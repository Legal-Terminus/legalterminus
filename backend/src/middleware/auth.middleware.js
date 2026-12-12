import { getAuth } from "firebase-admin/auth";
import { getDb } from "../config/firebase.js";
import { logger } from "../config/logger.js";
import { isReadOnlyRole } from '../config/roles.js';
import { accountRefusedMessage, isAllowedAccountEmail, isTestEnvironment } from '../config/testEnvironment.js';

/**
 * Short-lived cache for the Firestore role fallback (uid → { role, expires }).
 * The custom claim is the primary source; this only covers the window where a
 * freshly-set claim hasn't propagated to the token yet. Caching avoids a
 * per-request Firestore read for those users. TTL is intentionally short so a
 * role change takes effect quickly.
 */
const ROLE_CACHE_TTL_MS = 60 * 1000;
const roleCache = new Map();

// #166: the cache holds the whole resolved identity, not just the role — a cache
// HIT must still carry primaryClientUid or additional client logins would lose
// their link to the owning client for the next 60s and 403 intermittently.
const getCachedIdentity = (uid) => {
  const hit = roleCache.get(uid);
  if (hit && hit.expires > Date.now()) return hit.identity;
  roleCache.delete(uid);
  return undefined;
};

const setCachedIdentity = (uid, identity) => {
  roleCache.set(uid, { identity, expires: Date.now() + ROLE_CACHE_TTL_MS });
};

/**
 * Drop the cached identity for `uid`. Call after any membership write that
 * changes what verifyToken would read (delete, role change) — otherwise the
 * cache keeps serving the old identity for up to ROLE_CACHE_TTL_MS, and a
 * deleted user stays signed in for that minute. Per-instance: another Cloud Run
 * replica can still serve its own cached entry until the TTL expires.
 */
export const invalidateIdentity = (uid) => {
  if (uid) roleCache.delete(uid);
};

/**
 * Middleware: verify Firebase ID token from Authorization: Bearer <token> header.
 * Attaches decoded token claims to req.user (includes uid, email, role).
 *
 * Role resolution: prefer the custom claim on the verified token; if it's absent
 * (common in this project because role is the source-of-truth in Firestore
 * /users/{uid} for dev, and the claim may not yet be set on a fresh login),
 * fall back to reading the role from the user's Firestore doc. Both sources are
 * server-side/authoritative — the client cannot influence either, so this stays
 * secure while keeping role enforcement consistent app-wide.
 *
 * Call initializeFirebase() before using this middleware.
 */
export const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, error: "Unauthorized: missing token" });
  }

  const token = authHeader.split("Bearer ")[1];
  try {
    const decoded = await getAuth().verifyIdToken(token);
    req.user = decoded; // { uid, email, role?, ... }

    // E24-S00: QA and production share sign-in accounts. On QA a real account
    // must not get past here (it would be registered against the test database
    // and its live role overwritten); in production a test account must not
    // (it may carry an admin claim). See config/testEnvironment.js.
    if (!isAllowedAccountEmail(decoded.email)) {
      return res.status(403).json({
        success: false, error: accountRefusedMessage(),
        code: isTestEnvironment() ? 'TEST_ENVIRONMENT' : 'TEST_ACCOUNT',
      });
    }

    // Firestore is the AUTHORITATIVE role source — NOT the token claim. A cached
    // ID token carries the role from when it was minted (valid up to ~1h), so a
    // role up/down-grade wouldn't take effect until the token refreshed. Reading
    // the current role from Firestore (cached 60s) makes role changes propagate
    // within the TTL for everyone, with no token-refresh/revocation dance.
    // Falls back to the token claim only if the Firestore read fails.
    if (decoded.uid) {
      const cached = getCachedIdentity(decoded.uid);
      if (cached) {
        if (cached.role) req.user.role = cached.role;
        req.user.primaryClientUid = cached.primaryClientUid ?? null;
      } else {
        try {
          const doc = await getDb().collection("users").doc(decoded.uid).get();
          // NFR3: a token that carries a ROLE claim was issued to a provisioned
          // account. If that account's record is gone, the user was deleted —
          // refuse the token instead of falling back to the claim, which let a
          // deleted admin keep admin access until the token expired (~1h).
          // A brand-new sign-in has no role claim and no record yet (/register
          // creates it), so it still passes. A failed READ still falls back.
          if (!doc.exists && decoded.role) {
            return res.status(401).json({
              success: false,
              error: 'Your session has ended. Please sign in again.',
              code: 'TOKEN_REVOKED',
            });
          }
          const data = doc.exists ? doc.data() : undefined;
          const role = data?.role;
          // #166: an additional client login points at the account that owns the
          // matters. Only honoured for clients — it must never let some other
          // role borrow a client's scope.
          const primaryClientUid =
            role === 'client' && data?.primaryClientUid ? data.primaryClientUid : null;
          req.user.primaryClientUid = primaryClientUid;
          if (role) {
            req.user.role = role;
            setCachedIdentity(decoded.uid, { role, primaryClientUid });
          }
          // else: keep whatever role the token claim had (fallback)
        } catch (e) {
          logger.warn({ err: e }, `[verifyToken] Could not read Firestore role for ${decoded.uid}; using token claim:`);
        }
      }
    }

    next();
  } catch {
    return res.status(401).json({ success: false, error: "Unauthorized: invalid or expired token" });
  }
};

/**
 * Middleware factory: require a specific role or array of roles.
 * Usage: requireRole("admin") or requireRole(["admin","manager"])
 * Must be used AFTER verifyToken.
 */
export const requireRole = (...allowedRoles) => {
  const roles = allowedRoles.flat();
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: "Unauthorized" });
    }
    const userRole = req.user.role;
    if (!userRole || !roles.includes(userRole)) {
      return res.status(403).json({ success: false, error: "Forbidden: insufficient role" });
    }
    next();
  };
};

/**
 * #168 — global read-only enforcement.
 *
 * A `professional` may only ever READ. Rather than adding a guard to every
 * mutating route (and relying on nobody forgetting one), this blocks any
 * non-idempotent method outright for roles listed in READ_ONLY_ROLES. New routes
 * are therefore safe by default: a professional is blocked unless the method is
 * a read.
 *
 * Mounted once, after verifyToken, on the whole /api surface.
 */
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * LT #393 — a professional who is a matter's CLIENT (a matter raised in their
 * name, #179) acts as that matter's client on it: they see it and take the
 * client's actions (documents, chat, client steps, payments). Mounted on the
 * matter routes BEFORE denyReadOnlyRoles. Only for `/:taskId…` paths whose
 * matter has `clientUid` = the caller; every other request — and every other
 * matter — keeps the professional's view-only access.
 */
const TASK_ID_PATH = /^\/([A-Za-z0-9]{12,40})(?:\/|$)/;
export const professionalAsMatterClient = async (req, res, next) => {
  try {
    if (req.user?.role !== 'professional') return next();
    const m = TASK_ID_PATH.exec(req.path);
    if (!m) return next();
    const snap = await getDb().collection('tasks').doc(m[1]).get();
    if (snap.exists && snap.data().clientUid && snap.data().clientUid === req.user.uid) {
      req.user = { ...req.user, role: 'client', actingAsClient: true };
    }
    return next();
  } catch (err) {
    logger.warn({ err: err?.message }, 'professionalAsMatterClient: lookup failed — view-only applies');
    return next();
  }
};

export const denyReadOnlyRoles = (req, res, next) => {
  if (req.user && isReadOnlyRole(req.user.role) && !READ_METHODS.has(req.method)) {
    return res.status(403).json({
      success: false,
      error: 'Forbidden: your access to this matter is view-only.',
    });
  }
  next();
};
