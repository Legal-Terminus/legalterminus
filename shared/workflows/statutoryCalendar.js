/**
 * Story 35.3 — the statutory calendar (Epic 35).
 *
 * Story 35.1 lets a step say "due on `gstr1`". This is where that key becomes a
 * date. The table is per workspace: the platform seeds sensible defaults, and a
 * firm edits OVERRIDES only — so a platform re-seed can never clobber a firm's
 * edit, and a firm's edit never has to be re-applied after one.
 *
 * ── Why a firm must be able to edit it ──
 *
 * CBDT and GSTN extend due dates several times a year, usually at short notice.
 * If the calendar were platform-only, every extension would need a deploy and
 * every firm would work to a wrong date until it landed. One edit here moves
 * every affected deadline.
 *
 * ── Three layers, in precedence order ──
 *
 *   1. a year-specific OVERRIDE   ("GSTR-1 for Sep 2026 was extended to the 13th")
 *   2. a workspace OVERRIDE       (this firm always works to a different rule)
 *   3. the platform DEFAULT
 *
 * An extension is the common case and is dated, so it must not silently become
 * this firm's permanent rule — which is why layer 1 is separate from layer 2.
 */

/** How a statutory date is expressed. */
export const RULE_KINDS = ['day_of_month', 'fixed_date', 'anchor_offset', 'month_end_after'];

/**
 * Platform defaults. Deliberately a small, uncontroversial set: these are the
 * dates a firm would recognise without argument, and a workspace can add its
 * own. Getting a date wrong here is worse than omitting it, because a firm
 * would trust it.
 */
export const DEFAULT_CALENDAR = {
  gstr1: { label: 'GSTR-1 (monthly)', kind: 'day_of_month', day: 11 },
  gstr3b: { label: 'GSTR-3B (monthly)', kind: 'day_of_month', day: 20 },
  // #219: quarterly filers. Resolved against the quarter's LAST month, so Q2
  // (Jul–Sep) gives 13 and 24 October. The dates the firm gave on the issue.
  gstr1_qtr: { label: 'GSTR-1 (quarterly)', kind: 'day_of_month', day: 13 },
  gstr3b_qtr: { label: 'GSTR-3B (quarterly)', kind: 'day_of_month', day: 24 },
  // LT #399: TDS deducted in a month is paid by the 7th of the next month,
  // except March's, which is due 30 April (`dayFor`: period month → day).
  tds_payment: { label: 'TDS payment', kind: 'day_of_month', day: 7, dayFor: { '03': 30 } },
  pf_payment: { label: 'PF contribution', kind: 'day_of_month', day: 15 },
  esi_payment: { label: 'ESI contribution', kind: 'day_of_month', day: 15 },
  // LT #398: quarterly TDS returns (24Q / 26Q) are due on the LAST day of the
  // month after the quarter — 31 Jul, 31 Oct, 31 Jan — except Q4 (Jan–Mar),
  // due 31 May. Resolved against the quarter's last month, like gstr1_qtr.
  tds_return_q: { label: 'TDS return (quarterly)', kind: 'month_end_after', monthsAfter: 1, monthsAfterFor: { '03': 2 } },
  // Anchored to the AGM rather than the calendar: the date only exists once a
  // company has held its meeting.
  roc_aoc4: { label: 'ROC AOC-4 (30 days after AGM)', kind: 'anchor_offset', offsetDays: 30 },
  roc_mgt7: { label: 'ROC MGT-7 (60 days after AGM)', kind: 'anchor_offset', offsetDays: 60 },
};

export const DEFAULT_KEYS = Object.keys(DEFAULT_CALENDAR);

/** Validate one entry. Returns an error string, or null. */
export function validateCalendarEntry(entry) {
  if (!entry || typeof entry !== 'object') return 'A calendar entry must be an object.';
  if (!RULE_KINDS.includes(entry.kind)) {
    return `Unknown rule kind '${entry.kind}' (expected ${RULE_KINDS.join(', ')}).`;
  }
  if (entry.kind === 'day_of_month') {
    // 1–28 only: a rule of "the 30th" is undefined in February, and silently
    // clamping it would make a deadline wrong two months in twelve.
    if (!Number.isInteger(entry.day) || entry.day < 1 || entry.day > 28) {
      return 'day must be a whole number between 1 and 28 (a later day is undefined in February).';
    }
    // LT #399: a per-month exception (`dayFor`: the PERIOD's month 01–12 → a day
    // of the following month). Here a day up to 31 is allowed because the target
    // month is fixed, but only when that month has the day — so the date can
    // never be silently clamped (March → 30 April is fine, 31 April is refused).
    if (entry.dayFor != null) {
      const extra = entry.dayFor;
      if (typeof extra !== 'object' || Array.isArray(extra)) return 'dayFor maps a month (01–12) to a day.';
      for (const [m, d] of Object.entries(extra)) {
        if (!/^(0[1-9]|1[0-2])$/.test(m)) return 'dayFor maps a month (01–12) to a day.';
        // Days in the month after period month m (leap years ignored: February allows 28).
        const target = (Number(m) % 12) + 1;
        const max = target === 2 ? 28 : [4, 6, 9, 11].includes(target) ? 30 : 31;
        if (!Number.isInteger(d) || d < 1 || d > max) {
          return `dayFor: the day for month ${m} must be a whole number from 1 to ${max} (the days of the following month).`;
        }
      }
    }
  }
  if (entry.kind === 'fixed_date' && !/^\d{4}-\d{2}-\d{2}$/.test(String(entry.date ?? ''))) {
    return 'date must be YYYY-MM-DD.';
  }
  if (entry.kind === 'anchor_offset' && !Number.isInteger(entry.offsetDays)) {
    return 'offsetDays must be a whole number of days.';
  }
  if (entry.kind === 'month_end_after') {
    const ok = (n) => Number.isInteger(n) && n >= 0 && n <= 12;
    if (!ok(entry.monthsAfter)) return 'monthsAfter must be a whole number of months from 0 to 12.';
    const extra = entry.monthsAfterFor ?? {};
    if (typeof extra !== 'object' || Object.entries(extra).some(([m, n]) => !/^(0[1-9]|1[0-2])$/.test(m) || !ok(n))) {
      return 'monthsAfterFor maps a month (01–12) to a whole number of months from 0 to 12.';
    }
  }
  return null;
}

/**
 * Merge the three layers for one key.
 *
 * `periodKey` scopes a year-specific override — "2026-09" for a monthly filing,
 * "2026" for an annual one. An override for a period that is not the one being
 * resolved is ignored, which is what keeps a one-off extension one-off.
 */
export function resolveEntry(key, { defaults = DEFAULT_CALENDAR, overrides = {}, periodKey = null } = {}) {
  const base = defaults[key] ?? null;
  const ws = overrides[key] ?? null;

  // Layer 1: a dated extension for exactly this period.
  const periodOverride = periodKey && ws?.periods && ws.periods[periodKey]
    ? ws.periods[periodKey]
    : null;

  const merged = { ...(base ?? {}), ...(ws?.entry ?? {}), ...(periodOverride ?? {}) };
  if (!merged.kind) return null;
  return {
    ...merged,
    key,
    // Where the answer came from, so the settings screen can show "overridden"
    // and offer a revert rather than leaving a firm guessing.
    source: periodOverride ? 'period' : ws?.entry ? 'workspace' : 'platform',
  };
}

/**
 * The date this key resolves to for a given month.
 *
 * @param {string} key
 * @param {object} ctx.month      'YYYY-MM' — the period being filed for
 * @param {object} ctx.anchorDate ISO date, for anchor_offset rules
 */
export function resolveStatutoryDate(key, ctx = {}) {
  const entry = resolveEntry(key, ctx);
  if (!entry || validateCalendarEntry(entry)) return null;

  switch (entry.kind) {
    case 'fixed_date':
      return entry.date;

    case 'day_of_month': {
      const month = String(ctx.month ?? '').match(/^(\d{4})-(\d{2})$/);
      if (!month) return null;
      // The filing month is the month AFTER the period, which is how monthly
      // returns actually work: September's GSTR-1 is due in October.
      const [, y, m] = month;
      const day = entry.dayFor?.[m] ?? entry.day;
      const due = new Date(Date.UTC(Number(y), Number(m), day));
      return due.toISOString().slice(0, 10);
    }

    case 'month_end_after': {
      // The LAST day of the month `monthsAfter` months after the period's last
      // month (a month may say otherwise, `monthsAfterFor`: March → May for TDS).
      const month = String(ctx.month ?? '').match(/^(\d{4})-(\d{2})$/);
      if (!month) return null;
      const [, y, m] = month;
      const after = entry.monthsAfterFor?.[m] ?? entry.monthsAfter;
      // Day 0 of the month after the target = the target month's last day.
      const due = new Date(Date.UTC(Number(y), Number(m) + after, 0));
      return due.toISOString().slice(0, 10);
    }

    case 'anchor_offset': {
      const anchor = String(ctx.anchorDate ?? '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor)) return null;
      const t = Date.parse(`${anchor}T00:00:00.000Z`);
      return new Date(t + entry.offsetDays * 86_400_000).toISOString().slice(0, 10);
    }

    default:
      return null;
  }
}

/** Every key a workspace can reference — defaults plus its own additions. */
export function calendarKeys({ defaults = DEFAULT_CALENDAR, overrides = {} } = {}) {
  return [...new Set([...Object.keys(defaults), ...Object.keys(overrides)])].sort();
}

/** The settings-screen view: what it resolves to, and whether a firm changed it. */
export function presentCalendar({ defaults = DEFAULT_CALENDAR, overrides = {}, month = null } = {}) {
  return calendarKeys({ defaults, overrides }).map((key) => {
    const entry = resolveEntry(key, { defaults, overrides, periodKey: month });
    return {
      key,
      label: entry?.label ?? key,
      kind: entry?.kind ?? null,
      day: entry?.day ?? null,
      dayFor: entry?.dayFor ?? null,
      date: entry?.date ?? null,
      offsetDays: entry?.offsetDays ?? null,
      monthsAfter: entry?.monthsAfter ?? null,
      monthsAfterFor: entry?.monthsAfterFor ?? null,
      source: entry?.source ?? 'platform',
      resolved: month ? resolveStatutoryDate(key, { defaults, overrides, month, periodKey: month }) : null,
    };
  });
}
