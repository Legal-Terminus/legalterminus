/**
 * LT #398–#402 — the period fill-ins of a recurring service's emails (not GST,
 * whose own fill-ins are unchanged). Pure: derived only from the period object
 * `duePeriod` builds ({ frequency, key, month, title, label }).
 *
 *   quarterName    '1st QUARTER' … '4th QUARTER' (quarterly; '' monthly)
 *   periodRange    'APR 2026 TO JUN 2026' (quarterly) / 'NOVEMBER 2026' (monthly)
 *   financialYear  '2026-27' — the Indian FY (April–March) the period falls in
 *   monthName      'November 2026' (monthly; '' quarterly)
 */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n) => String(n).padStart(2, '0');
const ORDINAL = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th' };

export function recurringPeriodVars(period) {
  const empty = { quarterName: '', periodRange: '', financialYear: '', monthName: '' };
  const m = String(period?.month ?? '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return empty;
  const year = Number(m[1]);
  const month = Number(m[2]); // the period's LAST month
  const fyStart = month >= 4 ? year : year - 1;
  const financialYear = `${fyStart}-${pad((fyStart + 1) % 100)}`;
  const short = (mo, y) => `${MONTHS[mo - 1].slice(0, 3).toUpperCase()} ${y}`;

  if (period.frequency === 'quarterly') {
    // FY quarter of the last month: Jun → 1, Sep → 2, Dec → 3, Mar → 4.
    const q = month >= 4 ? Math.floor((month - 4) / 3) + 1 : 4;
    const firstMonth = month - 2; // a quarter never crosses a calendar year (Apr–Jun … Jan–Mar)
    return {
      quarterName: `${ORDINAL[q]} QUARTER`,
      periodRange: `${short(firstMonth, year)} TO ${short(month, year)}`,
      financialYear,
      monthName: '',
    };
  }
  const name = `${MONTHS[month - 1]} ${year}`;
  return { quarterName: '', periodRange: name.toUpperCase(), financialYear, monthName: name };
}
