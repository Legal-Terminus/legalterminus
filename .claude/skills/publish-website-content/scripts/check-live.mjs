// Opens a page of the website in a real browser and checks that some text is on it.
// The site is a single-page app, so a plain HTTP fetch returns the same shell for
// every address; only a browser shows what a visitor sees.
//
//   node .claude/skills/publish-website-content/scripts/check-live.mjs <url> "<text>" [<screenshot.png>]
//
// Exit 0 = the text is on the page. Exit 1 = it is not (after 30 s). Exit 2 = usage.
// Uses Frontend's Playwright: run `npm ci` and `npx playwright install chromium` in
// Frontend/ once.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [url, text, shot] = process.argv.slice(2);
if (!url || !text) {
  console.error('usage: check-live.mjs <url> "<text>" [<screenshot.png>]');
  process.exit(2);
}

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const require = createRequire(path.join(repo, 'Frontend', 'package.json'));
const { chromium } = require('@playwright/test');

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  // Cache-busting query: the site is served no-cache, but a CDN edge may lag a few seconds.
  const target = url + (url.includes('?') ? '&' : '?') + 'check=' + Date.now();
  await page.goto(target, { waitUntil: 'networkidle', timeout: 60_000 });
  // The visible text of the whole page, whitespace-normalised; a locator's first
  // match can be a hidden menu item.
  await page.waitForFunction(
    (t) => document.body.innerText.replace(/\s+/g, ' ').toLowerCase().includes(t),
    text.replace(/\s+/g, ' ').toLowerCase(),
    { timeout: 30_000 },
  );
  if (shot) await page.screenshot({ path: shot, fullPage: false });
  console.log(`✅ found on ${url}: "${text}"`);
} catch (err) {
  console.error(`❌ not found on ${url}: "${text}" (${err.message.split('\n')[0]})`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
