import { useLocation } from "react-router-dom";
import { SEO_META, SITE_URL, DEFAULT_TITLE, DEFAULT_DESCRIPTION } from "../../data/seoMeta";
import { getPostBySlug } from "../../data/blogData";

/**
 * #175 — per-page <head> metadata. HEAD-ONLY by design: renders no visible DOM,
 * so page content and design are untouched (a hard constraint on this work).
 *
 * React 19 hoists <title>/<meta>/<link> rendered anywhere into document.head,
 * so this needs no helmet library. Mounted ONCE in App.jsx beside the router
 * chrome; it re-renders on navigation via useLocation.
 *
 * Unknown paths (blog posts etc.) fall back to the site-wide defaults — never
 * a missing title. A blog post (/blog/<slug>) takes its title, excerpt and
 * picture from blogData.js (2026-11-30), so each post the firm publishes has its
 * own search title and link preview.
 */
export default function SeoHead() {
  const { pathname } = useLocation();
  // Match with and without a trailing slash so /about/ and /about read the same.
  const key = pathname !== "/" && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  const post = key.startsWith("/blog/") ? getPostBySlug(key.slice("/blog/".length)) : null;
  const meta = SEO_META[key] ?? (post && {
    title: `${post.title} | Legal Terminus`,
    description: post.excerpt,
    image: post.image,
  });

  const title = meta?.title ?? DEFAULT_TITLE;
  const description = meta?.description ?? DEFAULT_DESCRIPTION;
  // A duplicate route points its canonical at the PREFERRED url rather than at
  // itself: /policies/privacy and /privacy-policy render identical pages, and
  // two self-referencing canonicals tell Google both are authoritative — it then
  // picks one arbitrarily and the ranking can split.
  const canonicalPath = meta?.canonicalPath ?? key;
  const canonical = `${SITE_URL}${canonicalPath === "/" ? "/" : canonicalPath}`;

  return (
    <>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={canonical} />
      {meta?.noindex && <meta name="robots" content="noindex,nofollow" />}
      {/* Open Graph / Twitter — used by link previews. NOTE: only crawlers that
          execute JS see these until the site is prerendered (documented risk). */}
      <meta property="og:type" content={post ? "article" : "website"} />
      <meta property="og:site_name" content="Legal Terminus" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={canonical} />
      {meta?.image && <meta property="og:image" content={`${SITE_URL}${meta.image}`} />}
      <meta name="twitter:card" content={meta?.image ? "summary_large_image" : "summary"} />
    </>
  );
}
