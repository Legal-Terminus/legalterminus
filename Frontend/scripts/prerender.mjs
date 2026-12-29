/**
 * #175 — build-time prerendering for the marketing site.
 *
 * WHY: the site is a client-rendered SPA, so `view-source` on every route shows
 * an empty `<div id="root">`. Google usually runs the JS eventually; social
 * link-preview bots (WhatsApp, LinkedIn, X, Slack) never do. Without this, the
 * per-page <title>/<meta> added for #175 are invisible to exactly the crawlers
 * that decide how the site is indexed and shared.
 *
 * WHAT: after `vite build`, serve `dist/`, visit every indexable route with
 * headless Chromium, and write the fully-rendered HTML to
 * `dist/<route>/index.html`. Firebase Hosting serves an exact file match BEFORE
 * the SPA rewrite, so crawlers get real HTML and users still get the SPA
 * (#474: React hydrates the snapshot on load; see the markers written below).
 *
 * CONSTRAINT: this changes no page component and no content — it only captures
 * what the app already renders.
 */
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { blogRoutes } from './blog-routes.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = 4183;                 // uncommon port: avoids clashing with dev servers

// Vite 8's preload helper writes ABSOLUTE hrefs into the <link rel="stylesheet">
// and <link rel="modulepreload"> tags it adds for lazy chunks, so a snapshot
// would ship http://localhost:4183/assets/... to production: the stylesheets
// fail to load and the enforced CSP blocks them (lt.40). Vite 7 wrote "/assets/...".
// Every captured page goes through this before it is written.
const PREVIEW_ORIGIN = `http://localhost:${PORT}`;
const stripPreviewOrigin = (html) => html.replaceAll(`${PREVIEW_ORIGIN}/`, '/');
const NAV_TIMEOUT = 45_000;
const CONCURRENCY = 4;             // parallel pages; keeps a full run to ~1-2 min

/** Routes to snapshot: everything in the SEO map except noindex + dynamic ones. */
async function indexableRoutes() {
  const { SEO_META } = await import(pathToFileURL(path.join(ROOT, 'src/data/seoMeta.js')).href);
  const pages = Object.entries(SEO_META)
    .filter(([route, meta]) => !meta.noindex && !route.includes(':'))
    .map(([route]) => route);
  // Blog posts too (2026-11-30), so link previews and crawlers see each post's
  // own title and text, not the empty SPA shell.
  return [...pages, ...(await blogRoutes()).map((b) => b.route)];
}

/** Snapshot one route. Returns { route, ok, reason? }. */
async function snapshot(context, route) {
  const page = await context.newPage();
  try {
    const res = await page.goto(`http://localhost:${PORT}${route}`, {
      waitUntil: 'domcontentloaded',
      timeout: NAV_TIMEOUT,
    });
    if (res && res.status() >= 400) return { route, ok: false, reason: `HTTP ${res.status()}` };

    // Wait for the app to have actually rendered rather than for the network to
    // fall idle: `networkidle` never settles on a page with polling or a slow
    // lazy chunk, which timed out two routes even though they render fine.
    await page.waitForFunction(
      () => document.querySelector('#root')?.innerText?.trim().length > 200,
      { timeout: NAV_TIMEOUT },
    );
    // Below-the-fold sections are React.lazy + Suspense; let them settle. A
    // fixed delay silently undershoots on routes with many lazy sections
    // (observed: /trademark-registration-in-odisha's 13 lazy sections can take
    // >600ms to mount, especially under this loop's own CONCURRENCY, which
    // froze the snapshot with only the hero + first section — no error, no
    // failed request, just an incomplete DOM that still cleared the length
    // guard below). Poll until the rendered text stops growing instead of
    // guessing a fixed duration. Require 3 CONSECUTIVE unchanged readings
    // (not just one) — the page-loader's own text can transiently match the
    // waitForFunction gate above before the hero has actually swapped in, and
    // a single unchanged reading during that lull looks identical to "done".
    let lastLength = -1;
    let stableCount = 0;
    for (let i = 0; i < 20 && stableCount < 3; i++) {
      const length = await page.evaluate(() => document.body.innerText.length);
      stableCount = length === lastLength ? stableCount + 1 : 0;
      lastLength = length;
      await page.waitForTimeout(300);
    }

    // React 19 hoists <title>/<meta>/<link> into <head>, but on a CLIENT-SIDE
    // navigation it appends the new tags without removing the previous page's.
    // The snapshot therefore contained the home page's description/canonical
    // FIRST and the correct one second — and crawlers honour the first. Each
    // route now loads in a fresh page (below), and we defensively strip any
    // duplicate head tag, keeping the LAST occurrence (the current route's).
    await page.evaluate(() => {
      const keepLast = (selector, keyOf) => {
        const seen = new Map();
        for (const el of document.head.querySelectorAll(selector)) seen.set(keyOf(el), el);
        const keep = new Set(seen.values());
        for (const el of document.head.querySelectorAll(selector)) if (!keep.has(el)) el.remove();
      };
      keepLast('meta[name]', (el) => `name:${el.getAttribute('name')}`);
      keepLast('meta[property]', (el) => `prop:${el.getAttribute('property')}`);
      keepLast('link[rel="canonical"]', () => 'canonical');
      // Title needs the opposite rule from the meta tags: React 19 INSERTS its
      // hoisted <title> before the static one from index.html, so "keep last"
      // would preserve the generic fallback. document.title is authoritative —
      // collapse to a single element carrying it.
      const current = document.title;
      const titles = [...document.head.querySelectorAll('title')];
      titles.slice(1).forEach((el) => el.remove());
      if (titles[0]) titles[0].textContent = current;

      // GTM's official snippet self-installs: its inline bootstrap runs synchronously
      // on load and does document.createElement('script') + insertBefore to add its
      // own <script src=gtm.js> — a DOM mutation the network abort below can't stop.
      // Left in place, this injected element would be captured into the static
      // snapshot, and the original inline bootstrap (which stays in the HTML
      // unchanged) would inject a SECOND copy when a real visitor's browser runs it.
      // The original bootstrap has no `src` attribute (it's inline code), so this
      // selector can only ever match the dynamically-injected duplicate.
      // #475: the Google tag (gtag/js) is injected the same way now, by the
      // deferred loader in index.html.
      document.head
        .querySelectorAll('script[src^="https://www.googletagmanager.com/gtm.js"], script[src^="https://www.googletagmanager.com/gtag/js"]')
        .forEach((el) => el.remove());

      // Same self-injection problem, same fix, for the Meta Pixel's fbevents.js.
      document.head
        .querySelectorAll('script[src^="https://connect.facebook.net/"]')
        .forEach((el) => el.remove());
    });

    // #474: Theme C fits the Home hero's two lines (and the blog banner heading)
    // to the screen width at run time (src/theme/typography.js, scope "all"),
    // writing the size into an inline `--lt-fit-size`. The snapshot is taken at
    // 1280px, so a phone first painted the desktop size and then jumped when the
    // script refitted it (CLS 0.26 on Home). The fitted size is proportional to
    // the width available: measure it at two phone widths, and let the snapshot's
    // inline value fall back to that formula on phones. The script still writes
    // the exact value when it runs; desktop keeps the snapshot's own value.
    // A route opened through the SPA fallback starts from the prerendered Home
    // page, whose phone rule would otherwise be carried into this snapshot.
    const fitted = await page.evaluate(() => {
      document.head.querySelectorAll('style[data-lt-fit-phone]').forEach((el) => el.remove());
      return document.querySelectorAll('[data-lt-line="all"]').length;
    });
    if (fitted) {
      // Measured in a separate tab: resizing this one would leave width-dependent
      // state behind in the snapshot, and the markup would no longer hydrate.
      const sizes = async (width) => {
        const probe = await context.newPage();
        try {
          await probe.setViewportSize({ width, height: 900 });
          await probe.goto(`http://localhost:${PORT}${route}`, { waitUntil: 'load', timeout: NAV_TIMEOUT });
          await probe.waitForFunction(() => document.querySelector('[data-lt-line="all"]'), { timeout: NAV_TIMEOUT });
          await probe.waitForTimeout(800);
          return await probe.evaluate(() => [...document.querySelectorAll('[data-lt-line="all"]')].map((el) => ({
            selector: '.' + [...el.classList].join('.'),
            px: parseFloat(el.style.getPropertyValue('--lt-fit-size')),
          })));
        } catch {
          return [];
        } finally {
          await probe.close();
        }
      };
      const narrow = await sizes(360);
      const wide = await sizes(430);
      // No rule where a phone cannot fit the line at all (it wraps there instead).
      await page.evaluate(({ narrow, wide }) => {
        const css = [];
        document.querySelectorAll('[data-lt-line="all"]').forEach((el, i) => {
          const n = narrow[i], w = wide[i];
          const desktop = parseFloat(el.style.getPropertyValue('--lt-fit-size'));
          if (!n || !w || n.selector !== w.selector || n.selector === '.' || !(n.px > 0 && w.px > 0 && desktop > 0)) {
            // No usable measurement (e.g. the line fits at its normal size on a
            // desktop): ship it unfitted, as a fresh render would be, and let the
            // script fit it for the visitor's width.
            el.removeAttribute('data-lt-line');
            el.removeAttribute('data-lt-fit');
            el.style.removeProperty('--lt-fit-size');
            if (!el.getAttribute('style')) el.removeAttribute('style');
            return;
          }
          const perVw = (w.px - n.px) / (430 - 360);          // px per 1px of viewport
          const offset = n.px - perVw * 360;
          el.style.setProperty('--lt-fit-size', `var(--lt-fit-phone, ${desktop}px)`);
          css.push(`html.theme-c #root ${n.selector}[data-lt-line="all"]{--lt-fit-phone:min(calc(${perVw.toFixed(5)} * 100vw + ${offset.toFixed(2)}px), ${desktop}px)}`);
        });
        if (css.length) {
          const style = document.createElement('style');
          style.setAttribute('data-lt-fit-phone', '');
          style.textContent = `@media (max-width: 767px){${css.join('')}}`;
          document.head.appendChild(style);
        }
      }, { narrow, wide });
    }

    // #474: make the snapshot hydratable. The browser now HYDRATES this HTML
    // (main.jsx, hydrateRoot) instead of replacing it, and React can only adopt
    // markup that looks like its own server output. A snapshot of the live DOM
    // lacks two things React's server renderer writes:
    //   - `<!--$-->` … `<!--/$-->` around every <Suspense> boundary. Without them
    //     hydration fails at the first boundary and the page is rebuilt anyway.
    //     With them, a boundary whose chunk has not arrived yet keeps its HTML on
    //     screen and is hydrated when the chunk lands.
    //   - `<!-- -->` between two adjacent text nodes, which the HTML parser would
    //     otherwise merge into one.
    // React's own fiber tree (on #root) says where the boundaries are. Read it
    // here, at build time, and write the markers into the DOM before capture.
    // `data-prerendered` names the route, so a page served this file for some
    // other URL (the SPA fallback) renders from scratch instead.
    const marked = await page.evaluate(() => {
      const container = document.getElementById('root');
      const key = Object.keys(container).find((k) => k.startsWith('__reactContainer$'));
      if (!key) return { ok: false, reason: 'no React root on #root' };
      const HOST = 5, TEXT = 6, PORTAL = 4, HOISTABLE = 26, SUSPENSE = 13;
      const stats = { boundaries: 0, separators: 0, fallbacks: 0 };

      // The children of one DOM parent, in order: its DOM nodes plus the marker
      // comments to place among them.
      const collect = (fiber, out) => {
        for (let f = fiber; f; f = f.sibling) {
          if (f.tag === HOST || f.tag === TEXT) out.push({ fiber: f, node: f.stateNode });
          else if (f.tag === PORTAL || f.tag === HOISTABLE) continue; // rendered elsewhere
          else if (f.tag === SUSPENSE) {
            if (f.memoizedState !== null) stats.fallbacks++; // still showing its fallback
            stats.boundaries++;
            out.push({ comment: '$' });
            collect(f.child, out);
            out.push({ comment: '/$' });
          } else collect(f.child, out);
        }
        return out;
      };

      const place = (parent, firstChild) => {
        let last = null; // last node placed, in DOM order
        let prevText = false;
        for (const t of collect(firstChild, [])) {
          if (t.comment !== undefined) {
            const c = document.createComment(t.comment);
            parent.insertBefore(c, last ? last.nextSibling : parent.firstChild);
            last = c;
            prevText = false;
            continue;
          }
          const isText = t.fiber.tag === TEXT;
          if (isText && prevText) {
            parent.insertBefore(document.createComment(' '), t.node);
            stats.separators++;
          }
          last = t.node;
          prevText = isText;
          if (!isText) place(t.node, t.fiber.child);
        }
      };

      const hostRoot = container[key].stateNode.current; // the committed tree
      place(container, hostRoot.child);
      // A block element inside <p> is invalid HTML: React builds it with DOM
      // calls, but the HTML parser closes the <p> early when reading the file,
      // so the markup can never hydrate. Such a page (three FAQ pages) keeps
      // its HTML for crawlers and is rendered from scratch, as before #474.
      const BLOCK = 'address,article,aside,blockquote,details,div,dl,fieldset,figure,footer,form,h1,h2,h3,h4,h5,h6,header,hr,main,nav,ol,p,pre,section,table,ul';
      stats.invalidNesting = container.querySelectorAll(BLOCK.split(',').map((t) => `p ${t}`).join(',')).length;
      if (!stats.invalidNesting) container.setAttribute('data-prerendered', location.pathname);
      return { ok: true, ...stats };
    });
    if (!marked.ok) return { route, ok: false, reason: marked.reason };
    if (marked.fallbacks) return { route, ok: false, reason: `${marked.fallbacks} Suspense boundary(ies) still loading` };
    if (marked.invalidNesting) console.log(`[prerender] ${route}: block element inside <p>; served for crawlers, not hydrated`);

    const html = stripPreviewOrigin(await page.content());

    // Guard against capturing a blank shell — that would be WORSE than no
    // prerender, because it would serve crawlers an empty page as if it were real.
    const bodyText = await page.locator('body').innerText().catch(() => '');
    if (bodyText.trim().length < 200) return { route, ok: false, reason: 'rendered body looked empty' };
    if (!/<title>/i.test(html)) return { route, ok: false, reason: 'no <title> in output' };

    const outDir = route === '/' ? DIST : path.join(DIST, route);
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, 'index.html'), html, 'utf8');
    return { route, ok: true };
  } catch (err) {
    return { route, ok: false, reason: err.message.split('\n')[0].slice(0, 120) };
  } finally {
    await page.close();
  }
}

async function main() {
  const routes = await indexableRoutes();
  console.log(`[prerender] ${routes.length} routes`);

  // `vite preview` serves dist/ exactly as Firebase will (SPA fallback included).
  const server = await preview({ root: ROOT, preview: { port: PORT, strictPort: true } });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    // Identify as a bot so any analytics/consent scripts can opt out of the snapshot.
    userAgent: 'Mozilla/5.0 (compatible; LegalTerminusPrerender/1.0)',
  });

  // Never let the Google tag, GTM, or the Meta Pixel fire during a snapshot.
  // Prerendering visits every indexable route in a real browser, so without
  // this each build would register a live page_view/container load AND a
  // Meta PageView for every route — all from the local preview server,
  // polluting both properties with traffic no human generated. Aborting the
  // request also keeps gtag's/fbq's injected runtime out of the captured
  // HTML; the inline bootstrap scripts themselves still ship as static
  // markup, because they live in index.html and nothing here removes them.
  // GTM's and the Pixel's bootstraps are different — both are self-injecting,
  // so this abort alone doesn't stop them from adding their own <script>
  // element to the DOM; that's handled separately by the cleanup in
  // page.evaluate() below (see the comment there).
  await context.route(
    /(googletagmanager\.com|google-analytics\.com|analytics\.google\.com|connect\.facebook\.net|facebook\.com\/tr)/,
    (route) => route.abort(),
  );

  const results = [];
  const queue = [...routes];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (queue.length) {
        const route = queue.shift();
        // Retry once: a lone timeout is usually contention between parallel
        // pages, not a genuinely unrenderable route.
        let r = await snapshot(context, route);
        if (!r.ok) r = await snapshot(context, route);
        results.push(r);
        if (!r.ok) console.warn(`[prerender] SKIP ${r.route} — ${r.reason}`);
      }
    }),
  );

  // #175: snapshot the 404 page to dist/404.html. Firebase serves that file for
  // any path no rewrite claims, so crawlers hitting a dead link get a real
  // "Page Not Found" with noindex — instead of the SPA shell, which (being the
  // home page's HTML) made every dead URL look like a duplicate homepage.
  // It must NOT go through index.html: prerendering snapshots the live DOM, so a
  // noindex placed in the shared shell would be inherited by every prerendered
  // page and de-index the whole site.
  {
    const page = await context.newPage();
    try {
      await page.goto(`http://localhost:${PORT}/__not-found__`, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT });
      await page.waitForFunction(() => document.title.includes('Not Found'), { timeout: NAV_TIMEOUT });
      await page.waitForTimeout(400);
      // Same head-dedupe as the routes: React 19 leaves the shell's <title> in
      // place alongside its own, and the stale one would win for crawlers.
      await page.evaluate(() => {
        const keepLast = (sel, keyOf) => {
          const seen = new Map();
          for (const el of document.head.querySelectorAll(sel)) seen.set(keyOf(el), el);
          const keep = new Set(seen.values());
          for (const el of document.head.querySelectorAll(sel)) if (!keep.has(el)) el.remove();
        };
        keepLast('meta[name]', (el) => `name:${el.getAttribute('name')}`);
        keepLast('link[rel="canonical"]', () => 'canonical');
        const current = document.title;
        const titles = [...document.head.querySelectorAll('title')];
        titles.slice(1).forEach((el) => el.remove());
        if (titles[0]) titles[0].textContent = current;

        // Same GTM / Meta Pixel self-injection cleanup as the route snapshot
        // above — see the comment there for why these selectors only ever
        // match the dynamically-injected duplicate.
        document.head
          .querySelectorAll('script[src^="https://www.googletagmanager.com/gtm.js"], script[src^="https://www.googletagmanager.com/gtag/js"]')
          .forEach((el) => el.remove());
        document.head
          .querySelectorAll('script[src^="https://connect.facebook.net/"]')
          .forEach((el) => el.remove());
      });
      await writeFile(path.join(DIST, '404.html'), stripPreviewOrigin(await page.content()), 'utf8');
      console.log('[prerender] 404.html written');
    } catch (err) {
      console.error('[prerender] could not snapshot 404.html:', err.message.split('\n')[0]);
      process.exit(1);
    } finally {
      await page.close();
    }
  }

  await context.close();
  await browser.close();
  await server.httpServer.close();


  const failed = results.filter((r) => !r.ok);
  console.log(`[prerender] ${results.length - failed.length}/${results.length} routes written`);

  // Fail the build on ANY miss: a silently unprerendered page looks fine locally
  // and quietly ships an empty shell to crawlers.
  if (failed.length) {
    console.error(`[prerender] FAILED for ${failed.length} route(s):`);
    for (const f of failed) console.error(`  ${f.route} — ${f.reason}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[prerender] fatal:', err);
  process.exit(1);
});
