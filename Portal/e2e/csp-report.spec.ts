import { test, expect, request } from '@playwright/test';

/**
 * LT #423 — the Content-Security-Policy runs report-only; browsers post their
 * violation reports to this public endpoint, which only logs them. It must
 * accept both report formats without sign-in, answer 204 to anything, and
 * never fail on junk.
 */
const API_BASE = process.env.E2E_API_BASE ?? 'http://localhost:5001';

test('CSP violation reports are accepted without sign-in, in both formats', async () => {
  const ctx = await request.newContext({ baseURL: API_BASE });
  try {
    let res = await ctx.post('/api/public/csp-report', {
      headers: { 'content-type': 'application/csp-report' },
      data: JSON.stringify({ 'csp-report': { 'document-uri': 'https://example.test/portal/?token=x', 'blocked-uri': 'inline', 'effective-directive': 'script-src-elem' } }),
    });
    expect(res.status()).toBe(204);
    res = await ctx.post('/api/public/csp-report', {
      headers: { 'content-type': 'application/reports+json' },
      data: JSON.stringify([{ type: 'csp-violation', body: { documentURL: 'https://example.test/', blockedURL: 'https://cdn.example.test/x.js', effectiveDirective: 'script-src-elem' } }]),
    });
    expect(res.status()).toBe(204);
    res = await ctx.post('/api/public/csp-report', { headers: { 'content-type': 'application/csp-report' }, data: 'not json' });
    expect(res.status()).toBe(204);
  } finally { await ctx.dispose(); }
});
