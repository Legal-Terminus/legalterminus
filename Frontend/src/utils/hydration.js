/**
 * #474: is this page load hydrating prerendered HTML?
 *
 * scripts/prerender.mjs stamps `data-prerendered="<route>"` on #root. When that
 * route is the one being opened, main.jsx hydrates the HTML instead of building
 * the page again, and the FIRST render must produce exactly that HTML.
 *
 * Use `isHydrating()` for an initial state that the prerender captured after an
 * effect ran (a timer, a measurement, localStorage): start from the captured
 * value while hydrating, and from the old default otherwise. It stays true for
 * the first page (its lazy sections hydrate one by one as their chunks arrive)
 * and turns false at the first navigation, so later pages behave as before.
 *
 * A route served the fallback shell (login, cart, the 404 page, any URL whose
 * own file does not exist) does not match, and is rendered from scratch.
 */
const trim = (p) => (p.length > 1 ? p.replace(/\/+$/, "") : p);

const root = typeof document !== "undefined" ? document.getElementById("root") : null;
const stamped = root?.getAttribute("data-prerendered");

export const PRERENDERED =
  stamped != null && root.hasChildNodes() && trim(stamped) === trim(window.location.pathname);

let hydrating = PRERENDERED;

export const isHydrating = () => hydrating;

export const endHydration = () => {
  hydrating = false;
};

/**
 * True inside scripts/prerender.mjs (it sets this user agent). Things that
 * change by themselves on a timer (a rotating review, the contact button that
 * opens and closes) stay in their first state there, so the snapshot holds the
 * same markup as a visitor's first render and hydrates without a mismatch.
 */
export const IS_PRERENDER =
  typeof navigator !== "undefined" && /LegalTerminusPrerender/.test(navigator.userAgent);
