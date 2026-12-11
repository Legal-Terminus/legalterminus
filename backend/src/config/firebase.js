// firebase-admin 14 removed the legacy `admin.*` namespace (#422): every API
// comes from its modular entry point.
import { initializeApp, getApps, getApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { logger } from "./logger.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, "../../.env.qa") });
dotenv.config({ path: path.join(__dirname, "../../.env") });

/**
 * Initialize Firebase Admin SDK
 * Uses FIREBASE_* environment variables from .env.qa
 */
const initializeFirebase = () => {
  if (getApps().length === 0) {
    const serviceAccount = {
      type: "service_account",
      project_id: process.env.FIREBASE_PROJECT_ID,
      private_key_id: process.env.FIREBASE_PRIVATE_KEY_ID,
      private_key: process.env.FIREBASE_PRIVATE_KEY
        ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n")
        : undefined,
      client_email: process.env.FIREBASE_CLIENT_EMAIL,
      client_id: process.env.FIREBASE_CLIENT_ID,
      auth_uri: "https://accounts.google.com/o/oauth2/auth",
      token_uri: "https://oauth2.googleapis.com/token",
      auth_provider_x509_cert_url:
        "https://www.googleapis.com/oauth2/v1/certs",
      client_x509_cert_url: process.env.FIREBASE_CLIENT_CERT_URL,
    };

    initializeApp({
      credential: cert(serviceAccount),
      projectId: process.env.FIREBASE_PROJECT_ID,
      // Storage bucket for document uploads (E-05). Prefer the explicit env value;
      // this project uses the newer *.firebasestorage.app naming, so fall back to
      // that (NOT the legacy *.appspot.com) when the env var is absent.
      storageBucket:
        process.env.FIREBASE_STORAGE_BUCKET ||
        (process.env.FIREBASE_PROJECT_ID ? `${process.env.FIREBASE_PROJECT_ID}.firebasestorage.app` : undefined),
    });

    logger.info("✅ Firebase Admin SDK initialized");
  }
};

/**
 * Get Firestore database instance (memoized — created once).
 */
let _firestore;
export const getDb = () => {
  if (!_firestore) {
    initializeFirebase();
    // E24-S00: a deployment may use a NAMED database (the QA environment lives in
    // the production project with its own database). getFirestore(app) without an
    // id returns the default one, so a named database must pass its id.
    const databaseId = (process.env.FIRESTORE_DATABASE_ID || "").trim();
    _firestore = databaseId ? getFirestore(getApp(), databaseId) : getFirestore(getApp());
    if (databaseId) logger.info({ databaseId }, "Using a named Firestore database");
  }
  return _firestore;
};

// Lazy Firestore handle: behaves like a Firestore instance for existing callers
// (`db.collection(...)`), but initialization is deferred until first use instead
// of running as an import-time side-effect. This avoids crashing at import if env
// vars aren't loaded yet, and keeps the module importable in tests. Bound methods
// are cached so repeated `db.collection(...)` access doesn't re-bind each time.
const _boundCache = new Map();
export const db = new Proxy(
  {},
  {
    get(_target, prop) {
      const instance = getDb();
      const value = instance[prop];
      if (typeof value !== "function") return value;
      if (!_boundCache.has(prop)) _boundCache.set(prop, value.bind(instance));
      return _boundCache.get(prop);
    },
  }
);

/**
 * Get Firebase Auth instance
 */
export const getAuth = () => {
  initializeFirebase();
  return getAdminAuth(getApp());
};

/**
 * Get the default Cloud Storage bucket (E-05 documents). Memoized like Firestore.
 */
let _bucket;
export const getBucket = () => {
  if (!_bucket) {
    initializeFirebase();
    _bucket = getStorage(getApp()).bucket();
  }
  return _bucket;
};

export default initializeFirebase;
