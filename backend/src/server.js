import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

import pinoHttp from "pino-http";

import { FirestoreStore } from "./middleware/firestoreRateLimitStore.js";
import { logger } from "./config/logger.js";
import { trustProxy } from "./config/trustProxy.js";
import { versionInfo } from "./config/version.js";

import blogRoutes from "./routes/blog.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import employeeRoutes from "./routes/employee.routes.js";
import videoTestimonialRoutes from "./routes/videotestimonial.routes.js";
import testimonialRoutes from "./routes/testimonialRoute.js";
import authRoutes from "./routes/auth.routes.js";
import publicAccountRoutes from "./routes/publicAccount.routes.js";
import cspReportRoutes from "./routes/cspReport.routes.js";
import pricingRoutes, { publicPricingRouter } from "./routes/pricing.routes.js";
import ordersRoutes from "./routes/orders.routes.js";
import couponsRoutes from "./routes/coupons.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import contactRoutes from "./routes/contact.routes.js";
import tasksRoutes from "./routes/tasks.routes.js";
import { recurringSweepTrigger, runRecurringSweep } from "./controllers/tasks.controller.js";
import { gstReturnSweepTrigger, runGstReturnSweep } from "./services/gstReturns.service.js";
import { recurringReminderTrigger, runRecurringReminderSweep } from "./services/recurringReminders.service.js";
import { timingSafeEqual } from "crypto";
import { isTestEnvironment } from "./config/testEnvironment.js";
import { verifyToken } from "./middleware/auth.middleware.js";
import { isSchedulerCall } from "./services/schedulerAuth.service.js";
import reportsRoutes from "./routes/reports.routes.js";
import leadsRoutes from "./routes/leads.routes.js";
import marketingRoutes from "./routes/marketing.routes.js";
import worksheetsRoutes from "./routes/worksheets.routes.js";
import { worksheetReminderTrigger } from "./services/worksheetReminders.service.js";
import portalUsersRoutes from "./routes/portalUsers.routes.js";
import serviceConfigRoutes from "./routes/serviceConfig.routes.js";
import notificationsRoutes from "./routes/notifications.routes.js";
import workflowDefinitionsRoutes from "./routes/workflowDefinitions.routes.js";
import healthRoutes from "./routes/health.routes.js";
import settingsRoutes from "./routes/settings.routes.js";
import searchRoutes from "./routes/search.routes.js";
import clientsRoutes from "./routes/clients.routes.js";
import clientDatabaseRoutes from "./routes/clientDatabase.routes.js";
import mattersBoardRoutes from "./routes/mattersBoard.routes.js";
import publicApiRoutes from "./routes/publicApi.routes.js";
import apiTokensRoutes from "./routes/apiTokens.routes.js";
import webhooksRoutes from "./routes/webhooks.routes.js";
import initializeFirebase from "./config/firebase.js";
import { buildAllowedOrigins } from "./config/corsOrigins.js";
import { readMeter } from "./middleware/readMeter.middleware.js";

// Load environment variables
dotenv.config({ path: ".env" });
dotenv.config({ path: ".env.qa" });

const app = express();

/* ================= PROXY ================= */
// `req.ip` keys every rate limiter. Which X-Forwarded-For hops may be trusted is
// decided per hop in config/trustProxy.js (unit-tested in trustProxy.test.js):
// the socket peer always, any further hop only if it is a Google proxy — which
// is what Firebase Hosting puts in front of Cloud Run. A fixed hop count cannot
// be right for both the Hosting path (two hops) and the direct Cloud Run path.
app.set("trust proxy", trustProxy);

/* ================= FIX __dirname (ES MODULE) ================= */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/* ================= CORS ================= */
// config/corsOrigins.js: anchored patterns, this project's hosts only.
const allowedOrigins = buildAllowedOrigins();

/* ================= REQUEST LOGGING ================= */
// Structured per-request logs with an auto-generated request id (req.id),
// available as req.log inside handlers for correlated logging.
app.use(pinoHttp({ logger }));

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

/* ================= SECURITY HEADERS ================= */
// helmet sets sensible secure defaults (HSTS, X-Content-Type-Options, etc.).
// crossOriginResourcePolicy is relaxed so /uploads images can be embedded
// cross-origin by the marketing site.
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

/* ================= MIDDLEWARE ================= */
// Cap JSON body size to mitigate large-payload DoS.
app.use(express.json({
  limit: "1mb",
  // The payment webhook is authenticated by a signature over the EXACT bytes
  // the gateway sent; re-serialising the parsed body would not reproduce them.
  // Kept for that one route only.
  verify: (req, _res, buf) => {
    if (req.originalUrl?.startsWith("/api/orders/webhook")) req.rawBody = buf;
  },
}));

/* ================= RATE LIMITING ================= */
// Lenient global cap across all API routes — catches broad abuse without
// affecting normal interactive use.
// The full Playwright suite drives ~260 tests through this API from ONE IP in a
// single window and legitimately exceeds 1000 requests, so every run poisoned its
// own tail with 429s ("workflow-definitions did not return a list"). Raise the
// ceiling for E2E only — production keeps the real limit. Mirrors the
// EMAIL_DISABLED kill-switch used by emailService.
const isE2E = String(process.env.EMAIL_DISABLED ?? "").toLowerCase() === "true"
  || process.env.NODE_ENV === "test";

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isE2E ? 100_000 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  // Firebase Hosting also sends the RFC 7239 `Forwarded` header; req.ip is
  // derived from X-Forwarded-For on purpose (see config/trustProxy.js).
  validate: { forwardedHeader: false },
  message: { success: false, error: "Too many requests, please try again later." },
});
app.use("/api", globalLimiter);
app.use("/api", readMeter); // #431: per-request read estimate at debug level

// Strict limiter for abuse-prone / unauthenticated-entry endpoints
// (contact form, payment initiation, auth register).
// - Backed by Firestore so the limit is SHARED across instances and survives
//   deploys (the default memory store is per-instance).
// - Keyed by the authenticated uid when present, else the client IP — so users
//   behind a shared NAT aren't throttled as one, and an attacker can't dodge by
//   rotating IPs once authenticated.
const sensitiveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isE2E ? 100_000 : 20, // see isE2E above — real limit in production
  standardHeaders: true,
  legacyHeaders: false,
  // Firebase Hosting also sends the RFC 7239 `Forwarded` header; req.ip is
  // derived from X-Forwarded-For on purpose (see config/trustProxy.js).
  validate: { forwardedHeader: false },
  store: new FirestoreStore(),
  keyGenerator: (req) => req.user?.uid || ipKeyGenerator(req.ip),
  message: { success: false, error: "Too many attempts, please try again later." },
});

/* ================= 🔥 STATIC FILE SERVING ================= */
app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

/* ================= ROUTES ================= */
app.use("/api/admin/blog", blogRoutes);
app.use("/api/admin/category", categoryRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/video-testimonials", videoTestimonialRoutes);
app.use("/api/testimonials", testimonialRoutes);
// E21-S02/S03: the PUBLIC API. Mounted before the session routes and guarded by
// its own credential type — /api/v1 accepts ONLY API keys, never an ID token.
// Note it is deliberately NOT under the global /api session limiter chain.
app.use("/api/v1", publicApiRoutes);
// E21-S04: outbound webhook subscriptions (admin only).
app.use("/api/settings/webhooks", webhooksRoutes);
// E21-S01: API key management (admin only, session-authenticated).
app.use("/api/settings/api-tokens", apiTokensRoutes);
// E22-S01: the matters board (pipeline view), staff only.
app.use("/api/matters", mattersBoardRoutes);
// E-19: Client 360 — per-client monitoring (admin/manager only).
app.use("/api/clients", clientsRoutes);
app.use("/api/client-database", clientDatabaseRoutes); // LT #205
// E22-S02: global search. Every role searches; the controller scopes results.
app.use("/api/search", searchRoutes);
app.use("/api/auth", sensitiveLimiter, authRoutes);
// #203: forgot-password and sign-in-link requests — unauthenticated by
// necessity, uniform 202 answers; see routes/publicAccount.routes.js.
app.use("/api/public/account", publicAccountRoutes);
// LT #423: browsers' Content-Security-Policy violation reports (report-only
// mode). Public by necessity, logs only; see routes/cspReport.routes.js.
app.use("/api/public/csp-report", cspReportRoutes);
// E24-S01: the price catalogue. The public route is a read of prices already
// printed on the website; changing them is admin-only.
app.use("/api/public/pricing", publicPricingRouter);
app.use("/api/pricing", pricingRoutes);
// E24-S02: website orders and their payment. See routes/orders.routes.js for
// which two routes are public and why.
app.use("/api/orders", ordersRoutes);
// #256: coupon codes and the coupon report — admin and manager only.
app.use("/api/coupons", couponsRoutes);
app.use("/api/payment", sensitiveLimiter, paymentRoutes);
app.use("/api/contact", sensitiveLimiter, contactRoutes);
// #167: any API traffic may trigger the recurring-matter sweep in the
// background (throttled per instance, lock-serialised across instances). On
// Cloud Run traffic is exactly what wakes the service, so the trigger and the
// platform lifecycle line up — an in-process cron would never fire at scale-zero.
app.use("/api", recurringSweepTrigger);
// #217: KYC reminders run the same due-on-read way (own lock, own throttle).
app.use("/api", worksheetReminderTrigger);
// #219: GST return matters + emails, the same way (own lock, own throttle).
app.use("/api", gstReturnSweepTrigger);
// LT #403: reminders for recurring matters whose data has not come (own lock, hourly).
app.use("/api", recurringReminderTrigger);

/** #219: constant-time comparison for the scheduler secret. */
const secretMatches = (given, expected) => {
  if (!expected || typeof given !== "string") return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

// #219: run the GST sweep now — Cloud Scheduler or an admin. The scheduler
// proves itself with a Google-signed token for its own service account
// (schedulerAuth.service.js); x-cron-secret is still honoured if one is set.
app.post("/api/internal/run-gst-returns", async (req, res) => {
  const bySecret = secretMatches(req.headers["x-cron-secret"], process.env.CRON_SECRET);
  if (!bySecret && !(await isSchedulerCall(req))) {
    await new Promise((resolve) => verifyToken(req, res, resolve));
    if (res.headersSent) return;
    if (req.user?.role !== "admin") {
      return res.status(403).json({ success: false, error: "Forbidden" });
    }
  }
  try {
    // TEST ENVIRONMENTS ONLY (QA, the local test stack): run as if it were
    // `asOf` (YYYY-MM-DD, India) for one client, so a test can open a period
    // without waiting for the 1st. Ignored on the live site.
    const testRun = isTestEnvironment() && req.body?.asOf && /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.asOf));
    res.json(await runGstReturnSweep(testRun
      ? { force: true, now: new Date(`${req.body.asOf}T06:30:00.000Z`), onlyClientUid: String(req.body.clientUid ?? '') || null }
      : { force: true }));
  } catch (err) {
    logger.error({ err }, "run-gst-returns failed:");
    res.status(500).json({ success: false, error: "Sweep failed" });
  }
});

// LT #403: send due reminders now — Cloud Scheduler or an admin, like the GST sweep.
app.post("/api/internal/run-recurring-reminders", async (req, res) => {
  const bySecret = secretMatches(req.headers["x-cron-secret"], process.env.CRON_SECRET);
  if (!bySecret && !(await isSchedulerCall(req))) {
    await new Promise((resolve) => verifyToken(req, res, resolve));
    if (res.headersSent) return;
    if (req.user?.role !== "admin") {
      return res.status(403).json({ success: false, error: "Forbidden" });
    }
  }
  try {
    // TEST ENVIRONMENTS ONLY: run as if it were `asOf` (YYYY-MM-DD, India) for one client.
    const testRun = isTestEnvironment() && req.body?.asOf && /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.asOf));
    res.json(await runRecurringReminderSweep(testRun
      ? { force: true, now: new Date(`${req.body.asOf}T06:30:00.000Z`), onlyClientUid: String(req.body.clientUid ?? '') || null }
      : { force: true }));
  } catch (err) {
    logger.error({ err }, "run-recurring-reminders failed:");
    res.status(500).json({ success: false, error: "Reminder run failed" });
  }
});

// #167: explicit trigger for Cloud Scheduler (x-cron-secret) or an admin "Run
// now". Mounted OUTSIDE the routers because a Scheduler call carries no Firebase
// token — verifyToken would 401 it before the secret could be checked.
app.post("/api/internal/run-recurring", async (req, res) => {
  const secret = process.env.CRON_SECRET;
  const bySecret = secret && req.headers["x-cron-secret"] === secret;
  if (!bySecret) {
    // Fall back to an authenticated admin (the "Run now" path).
    await new Promise((resolve) => verifyToken(req, res, resolve));
    if (res.headersSent) return;                       // verifyToken already 401'd
    if (req.user?.role !== "admin") {
      return res.status(403).json({ success: false, error: "Forbidden" });
    }
  }
  try {
    const result = await runRecurringSweep({ force: true, actorUid: req.user?.uid ?? null });
    res.json(result);
  } catch (err) {
    logger.error({ err }, "run-recurring failed:");
    res.status(500).json({ success: false, error: "Sweep failed" });
  }
});

app.use("/api/tasks", tasksRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/leads", leadsRoutes);
app.use("/api/marketing", marketingRoutes); // #196/#197 Reporting module
app.use("/api/worksheets", worksheetsRoutes); // #210 Trademark Reports, #217 Worksheets
app.use("/api/portal/users", portalUsersRoutes);
app.use("/api/service-config", serviceConfigRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/workflow-definitions", workflowDefinitionsRoutes);
app.use("/api/health", healthRoutes);
app.use("/api/settings", settingsRoutes);

/* ================= HEALTH CHECK ================= */
// Also reports WHICH BUILD this is. "Is the fix deployed?" was unanswerable
// without it: a reported bug turned out to be already fixed on main, with no
// way to tell whether the running deploy carried it. No secrets here.
app.get("/health", (req, res) => res.json({ status: "ok", ...versionInfo() }));

/* ================= 404 HANDLER ================= */
app.use((req, res) => {
  res.status(404).json({ success: false, error: "Not found" });
});

/* ================= GLOBAL ERROR HANDLER ================= */
// Centralised handler — logs the real error server-side and returns a generic
// message so internal details / stack traces never leak to clients.
// (4-arg signature is required for Express to treat this as an error handler.)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  (req.log || logger).error({ err }, "Unhandled error");
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    success: false,
    error: status === 500 ? "Internal server error" : err.message || "Request failed",
  });
});

/* ================= START SERVER ================= */
const PORT = process.env.PORT || 5000;

const startServer = () => {
  // Initialize Firebase
  initializeFirebase();

  app.listen(PORT, () => {
    logger.info({ port: PORT }, `Server running on http://localhost:${PORT}`);
  });
};

startServer();
