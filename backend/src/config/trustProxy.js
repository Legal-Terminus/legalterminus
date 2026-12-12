/**
 * Which hops in X-Forwarded-For Express may trust when deriving `req.ip`.
 *
 * `req.ip` keys every rate limiter, so getting it wrong is a security bug in
 * either direction: too few trusted hops and every user shares one bucket; too
 * many and a client spoofs the header to dodge the limit.
 *
 * Weekly maintenance 2026-12-06 (incident I-1): `trust proxy` was never set, so
 * `req.ip` was Cloud Run's front end for EVERY user — the global limiter and the
 * strict auth/payment/contact limiter were each one bucket shared by unrelated
 * people (98 requests refused with 429 for three staff users on 2026-11-30).
 * The Portal and website reach the API through a Firebase Hosting rewrite, where
 * the chain is `[client, <Google proxy>]`; a direct Cloud Run call has `[client]`.
 * Ported from Ambyflow (SEC NV-4, security audit 2026-10-04).
 *
 * A blanket `trust proxy = 2` would fix Hosting and break the direct path: the
 * Cloud Run URL is publicly reachable, and a direct caller could prepend any
 * address to X-Forwarded-For and have it believed.
 *
 * So trust is decided per hop:
 *   • hop 0, the socket peer, is always Cloud Run's own front end — trusted;
 *   • any further hop is trusted ONLY if it is a Google front-end address, which
 *     is what Firebase Hosting's proxies are. A direct caller cannot make its own
 *     address look like one, so nothing it prepends is ever believed.
 *
 * If Google adds a proxy range that is not listed here, that hop is simply not
 * trusted and `req.ip` falls back to the proxy address — the old behaviour, a
 * shared bucket, never a spoofable one. Fail-safe.
 */

/** Google front-end / proxy netblocks (IPv4 CIDR). */
const GOOGLE_V4 = [
  '64.233.160.0/19',
  '66.102.0.0/20',
  '66.249.64.0/19',
  '72.14.192.0/18',
  '74.125.0.0/16',
  '108.177.0.0/17',
  '142.250.0.0/15',
  '172.217.0.0/16',
  '172.253.0.0/16',
  '173.194.0.0/16',
  '192.178.0.0/15',
  '209.85.128.0/17',
  '216.58.192.0/19',
  '216.239.32.0/19',
].map((cidr) => {
  const [base, bits] = cidr.split('/');
  const mask = bits === '0' ? 0 : (0xffffffff << (32 - Number(bits))) >>> 0;
  return { base: ipv4ToInt(base) & mask, mask };
});

/** Google's IPv6 allocations, as lowercase hextet prefixes. */
const GOOGLE_V6_PREFIXES = ['2001:4860:', '2404:6800:', '2607:f8b0:', '2800:3f0:', '2a00:1450:', '2c0f:fb50:'];

function ipv4ToInt(ip) {
  const parts = String(ip).split('.');
  if (parts.length !== 4) return NaN;
  let n = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return NaN;
    const octet = Number(part);
    if (octet > 255) return NaN;
    n = (n * 256) + octet;
  }
  return n >>> 0;
}

export function isGoogleProxyAddress(addr) {
  if (typeof addr !== 'string' || !addr) return false;
  let ip = addr.trim().toLowerCase();
  // IPv4-mapped IPv6 (`::ffff:66.249.82.1`) is how a dual-stack socket reports IPv4.
  if (ip.startsWith('::ffff:') && ip.includes('.')) ip = ip.slice(7);
  if (ip.includes(':')) return GOOGLE_V6_PREFIXES.some((prefix) => ip.startsWith(prefix));
  const n = ipv4ToInt(ip);
  if (Number.isNaN(n)) return false;
  return GOOGLE_V4.some(({ base, mask }) => ((n & mask) >>> 0) === (base >>> 0));
}

/**
 * Express `trust proxy` function: `(address, hopIndex) => boolean`. Express walks
 * from the socket peer (hop 0) outwards and stops at the first untrusted
 * address, which becomes `req.ip`.
 */
export const trustProxy = (addr, hop) => hop === 0 || isGoogleProxyAddress(addr);
