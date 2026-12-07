import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summariseCspReport, withoutQuery } from '../routes/cspReport.routes.js';

// LT #423: CSP violation reports are logged, never with a page's query string.

test('report-uri format: one violation, URLs cut to origin + path', () => {
  const out = summariseCspReport({ 'csp-report': {
    'document-uri': 'https://legalterminus.com/portal/sign-in?oobCode=SECRET#x',
    'blocked-uri': 'https://evil.example/a.js?x=1',
    'effective-directive': 'script-src-elem',
    disposition: 'report',
    'line-number': 12,
    extra: 'dropped',
  } });
  assert.deepEqual(out, [{
    directive: 'script-src-elem', blocked: 'https://evil.example/a.js',
    page: 'https://legalterminus.com/portal/sign-in', source: null, line: '12', disposition: 'report',
  }]);
  assert.ok(!JSON.stringify(out).includes('SECRET'));
});

test('Reporting API format: only csp-violation entries', () => {
  const out = summariseCspReport([
    { type: 'csp-violation', body: { documentURL: 'https://legalterminus.com/?q=1', blockedURL: 'inline', effectiveDirective: 'style-src-attr' } },
    { type: 'deprecation', body: { documentURL: 'https://legalterminus.com/' } },
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].page, 'https://legalterminus.com/');
  assert.equal(out[0].blocked, 'inline');
});

test('anything else is ignored', () => {
  assert.deepEqual(summariseCspReport(undefined), []);
  assert.deepEqual(summariseCspReport({ hello: 'world' }), []);
  assert.deepEqual(summariseCspReport('text'), []);
});

test('withoutQuery keeps keywords and hides data: payloads', () => {
  assert.equal(withoutQuery('eval'), 'eval');
  assert.equal(withoutQuery('data:image/png;base64,AAAA'), 'data');
  assert.equal(withoutQuery(null), null);
});
