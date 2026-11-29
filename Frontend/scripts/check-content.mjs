/**
 * Checks the blog's content files, so a post is never half-published and never
 * silently lost (2026-11-30, docs/website-content.md).
 *
 *   node scripts/check-content.mjs                 # is the content consistent?
 *   node scripts/check-content.mjs --base <ref>    # ...and was anything removed since <ref>?
 *
 * Removal is refused unless ALLOW_CONTENT_REMOVAL=1 (the PR label `remove-content`
 * sets it in CI). This is what catches a developer's merge that resolves a conflict
 * in blogData.js / blogContent.js with an old copy and drops the firm's posts.
 * Pictures over 500 KB are refused when --base shows them added or changed, and
 * only warned about otherwise (older posts have a few).
 * Exit 1 on any problem, with one line per problem.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(ROOT, '..');
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_IMAGE_BYTES = 500 * 1024;

const load = (f) => import(pathToFileURL(path.join(ROOT, 'src/data', f)).href);
const { posts, CATEGORIES } = await load('blogData.js');
const { blogContent, postContent } = await load('blogContent.js');
const text = { ...postContent, ...blogContent };

const problems = [];
const seenSlug = new Set();
const seenId = new Set();
const oversized = []; // refused only when added or changed since --base

for (const p of posts) {
  const at = `post "${p.slug ?? p.title}"`;
  for (const k of ['id', 'slug', 'title', 'excerpt', 'date', 'category', 'image']) {
    if (p[k] === undefined || p[k] === '') problems.push(`${at}: "${k}" is missing`);
  }
  if (seenSlug.has(p.slug)) problems.push(`${at}: the same slug is used twice`);
  if (seenId.has(p.id)) problems.push(`${at}: id ${p.id} is used twice`);
  seenSlug.add(p.slug);
  seenId.add(p.id);
  if (p.slug && !SLUG.test(p.slug)) problems.push(`${at}: slug must be lowercase words joined by "-"`);
  if (p.date && Number.isNaN(Date.parse(p.date))) problems.push(`${at}: date "${p.date}" is not a date (write it like "November 30, 2026")`);
  if (p.category && (!CATEGORIES.includes(p.category) || p.category === 'All')) problems.push(`${at}: category "${p.category}" is not one of CATEGORIES`);
  if (!text[p.slug]?.trim()) problems.push(`${at}: has no text in blogContent.js`);
  if (p.image?.startsWith('/')) {
    const f = path.join(ROOT, 'public', p.image);
    if (!existsSync(f)) problems.push(`${at}: picture ${p.image} is not in Frontend/public`);
    else if (statSync(f).size > MAX_IMAGE_BYTES) oversized.push({ at, image: p.image });
  }
}
for (const slug of Object.keys(blogContent)) {
  if (!seenSlug.has(slug)) problems.push(`blogContent.js: "${slug}" has text but no entry in blogData.js`);
}
for (const [slug, html] of Object.entries(text)) {
  if (/<script|<iframe|<style|\son\w+=/i.test(html)) problems.push(`post "${slug}": its text contains a script, iframe, style or event handler`);
}

// Removal since --base.
const i = process.argv.indexOf('--base');
if (i > 0) {
  const base = process.argv[i + 1];
  const git = (...a) => execFileSync('git', a, { cwd: REPO, encoding: 'utf8' });
  const old = git('show', `${base}:Frontend/src/data/blogData.js`);
  const oldSlugs = [...old.matchAll(/slug:\s*["']([^"']+)["']/g)].map((m) => m[1]);
  const removedPosts = oldSlugs.filter((s) => !seenSlug.has(s));
  const removedImages = git('diff', '--name-only', '--diff-filter=D', base, '--', 'Frontend/public/blog-images/')
    .split('\n').filter(Boolean);
  const touched = new Set(git('diff', '--name-only', '--diff-filter=AM', base, '--', 'Frontend/public/blog-images/')
    .split('\n').filter(Boolean).map((f) => '/' + f.replace(/^Frontend\/public\//, '')));
  for (const o of oversized.filter((o) => touched.has(o.image))) problems.push(`${o.at}: picture ${o.image} is over 500 KB`);
  oversized.length = 0;
  const removed = [...removedPosts.map((s) => `post "${s}"`), ...removedImages.map((f) => `picture ${f}`)];
  if (removed.length && process.env.ALLOW_CONTENT_REMOVAL !== '1') {
    for (const r of removed) problems.push(`${r} was removed since ${base}. If that is intended, add the label "remove-content" to the pull request`);
  } else if (removed.length) {
    console.log(`ℹ️ removal allowed: ${removed.join(', ')}`);
  }
}

for (const o of oversized) console.warn(`⚠️ ${o.at}: picture ${o.image} is over 500 KB`);

if (problems.length) {
  for (const p of problems) console.error(`❌ ${p}`);
  process.exit(1);
}
console.log(`✅ content ok: ${posts.length} posts`);
