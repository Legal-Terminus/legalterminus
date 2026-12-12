/**
 * #435: one chunk per blog post.
 *
 * The firm keeps writing every post into src/data/blogContent.js (docs/website-content.md),
 * but that file is 1.2 MB, and importing it put every post in the BlogPost chunk: opening
 * one post downloaded all of them, and any edit re-downloaded the lot.
 *
 * This plugin turns the file into virtual modules at build time:
 *   import loaders from 'virtual:blog-posts'   // { [slug]: () => Promise<{ default: html }> }
 * Each loader imports its own module, so Rollup emits one small, content-hashed chunk
 * per post. Editing one post changes only that post's chunk.
 *
 * Text precedence matches scripts/check-content.mjs: blogContent wins over the legacy
 * postContent.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const INDEX_ID = 'virtual:blog-posts';
const POST_PREFIX = 'virtual:blog-post/';
const RESOLVED = '\0';

/** A blog slug that can be written into generated code as it is. */
const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * A JavaScript string literal for generated code: JSON, with the characters
 * that could end a string or a script tag escaped (<, U+2028, U+2029).
 */
const literal = (value) => JSON.stringify(String(value))
  .replace(/</g, '\\u003C')
  .replace(/\u2028/g, '\\u2028')
  .replace(/\u2029/g, '\\u2029');

export default function blogPosts({ root }) {
  const file = path.join(root, 'src/data/blogContent.js');
  let cache = null; // { mtimeKey, text }

  async function loadText() {
    // Import a fresh copy whenever the file changes (dev server edits).
    const src = await readFile(file, 'utf8');
    const key = src.length + ':' + src.slice(0, 64) + src.slice(-64);
    if (cache?.key === key) return cache.text;
    const url = pathToFileURL(file).href + '?v=' + Date.now();
    const { blogContent = {}, postContent = {} } = await import(url);
    cache = { key, text: { ...postContent, ...blogContent } };
    return cache.text;
  }

  return {
    name: 'lt-blog-posts',
    resolveId(id) {
      if (id === INDEX_ID || id.startsWith(POST_PREFIX)) return RESOLVED + id;
      return null;
    },
    async load(id) {
      if (!id.startsWith(RESOLVED)) return null;
      const bare = id.slice(RESOLVED.length);
      if (bare !== INDEX_ID && !bare.startsWith(POST_PREFIX)) return null;
      this.addWatchFile(file);
      const text = await loadText();
      if (bare === INDEX_ID) {
        // Only plain slugs reach the generated code (letters, digits, hyphens).
        const entries = Object.keys(text).filter((slug) => SAFE_SLUG.test(slug)).map(
          (slug) => `  ${literal(slug)}: () => import(${literal(POST_PREFIX + slug)}),`,
        );
        return `export default {\n${entries.join('\n')}\n};\n`;
      }
      const slug = bare.slice(POST_PREFIX.length);
      if (!SAFE_SLUG.test(slug) || !Object.hasOwn(text, slug)) return `export default "";\n`;
      return `export default ${literal(text[slug] ?? '')};\n`;
    },
    handleHotUpdate(ctx) {
      if (ctx.file !== file) return;
      cache = null;
      const mods = [...ctx.server.moduleGraph.idToModuleMap.entries()]
        .filter(([id]) => id.startsWith(RESOLVED + 'virtual:blog-post'))
        .map(([, m]) => m);
      for (const m of mods) ctx.server.moduleGraph.invalidateModule(m);
      return mods;
    },
  };
}
