/**
 * Blog post addresses for the sitemap and the prerender, read from the post list
 * (src/data/blogData.js), so a post published by the firm is listed and
 * snapshotted with no developer step (2026-11-30).
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** [{ route: '/blog/<slug>', lastmod: 'YYYY-MM-DD' | null }] */
export async function blogRoutes() {
  const { posts } = await import(pathToFileURL(path.join(ROOT, 'src/data/blogData.js')).href);
  return posts.map((p) => {
    const t = Date.parse(p.date);
    return { route: `/blog/${p.slug}`, lastmod: Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10) };
  });
}
