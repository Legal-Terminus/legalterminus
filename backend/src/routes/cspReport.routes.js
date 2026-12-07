import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { logger } from '../config/logger.js';

/**
 * POST /api/public/csp-report — LT #423. Browsers send Content-Security-Policy
 * violation reports here while the policy runs in REPORT-ONLY mode
 * (firebase.json), so the firm can see for a week what an enforced policy
 * would block before switching it on.
 *
 * Unauthenticated by necessity: the browser sends the report itself, with no
 * sign-in. It writes NOTHING but one log line, so it is not a data mutation:
 *   - per-IP rate limit; excess reports are dropped with the same 204,
 *   - 16 KB body cap, only the two report content types,
 *   - a Zod schema keeps only the fields below, each cut to 300 characters,
 *   - URLs are reduced to origin + path: a page's query string can carry a
 *     sign-in or password-reset token, which must never reach the logs.
 * Always answers 204, whatever was sent.
 */

const router = Router();

const isE2E = String(process.env.EMAIL_DISABLED ?? '').toLowerCase() === 'true'
  || process.env.NODE_ENV === 'test';

/** 60 reports per IP per 15 minutes — one page can raise several; a flood is dropped. */
const reportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isE2E ? 10_000 : 60,
  standardHeaders: false,
  legacyHeaders: false,
  validate: { forwardedHeader: false },
  handler: (_req, res) => res.status(204).end(),
});

const parseReports = express.json({
  type: ['application/csp-report', 'application/reports+json', 'application/json'],
  limit: '16kb',
});

const text = z.union([z.string(), z.number()]).transform((v) => String(v).slice(0, 300)).optional();

/** `report-uri` format: { "csp-report": { "document-uri": … } }. */
const legacySchema = z.object({
  'csp-report': z.object({
    'document-uri': text,
    'blocked-uri': text,
    'effective-directive': text,
    'violated-directive': text,
    disposition: text,
    'source-file': text,
    'line-number': text,
  }).strip(),
}).strip();

/** Reporting API (`report-to`) format: [{ type: 'csp-violation', body: { documentURL, … } }]. */
const reportingSchema = z.array(z.object({
  type: text,
  body: z.object({
    documentURL: text,
    blockedURL: text,
    effectiveDirective: text,
    disposition: text,
    sourceFile: text,
    lineNumber: text,
  }).strip().optional(),
}).strip()).max(20);

/** 'https://x.com/a/b?token=…#y' → 'https://x.com/a/b'; keywords ('inline', 'eval', 'data') as they are. */
export function withoutQuery(uri) {
  if (!uri) return null;
  try {
    const u = new URL(uri);
    if (u.protocol === 'data:' || u.protocol === 'blob:') return u.protocol.slice(0, -1);
    return `${u.origin}${u.pathname}`.slice(0, 200);
  } catch {
    return String(uri).split(/[?#]/)[0].slice(0, 200);
  }
}

/** The violations in a report body (either format), safe to log. [] when it is neither. */
export function summariseCspReport(body) {
  const legacy = legacySchema.safeParse(body);
  if (legacy.success) {
    const r = legacy.data['csp-report'];
    return [{
      directive: r['effective-directive'] ?? r['violated-directive'] ?? null,
      blocked: withoutQuery(r['blocked-uri']),
      page: withoutQuery(r['document-uri']),
      source: withoutQuery(r['source-file']),
      line: r['line-number'] ?? null,
      disposition: r.disposition ?? null,
    }];
  }
  const modern = reportingSchema.safeParse(body);
  if (modern.success) {
    return modern.data.filter((r) => r.type === 'csp-violation' && r.body).map(({ body: b }) => ({
      directive: b.effectiveDirective ?? null,
      blocked: withoutQuery(b.blockedURL),
      page: withoutQuery(b.documentURL),
      source: withoutQuery(b.sourceFile),
      line: b.lineNumber ?? null,
      disposition: b.disposition ?? null,
    }));
  }
  return [];
}

router.post('/', reportLimiter, parseReports, (req, res) => {
  for (const v of summariseCspReport(req.body)) {
    // Cloud Logging: jsonPayload.csp:* — see docs/agents/security.md (CSP).
    logger.info({ csp: v }, 'LT #423 CSP violation (report-only)');
  }
  res.status(204).end();
});

// A malformed or oversized body is still answered 204: nothing to tell the browser.
// eslint-disable-next-line no-unused-vars
router.use((_err, _req, res, _next) => res.status(204).end());

export default router;
