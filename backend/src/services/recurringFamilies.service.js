/**
 * Recurring services (LT #398–#403) — the "families" of matters that repeat
 * per period. A family says, for ONE recurring service: which service keys it
 * covers, how often it repeats, how a client opts in, how its period's matter is
 * named, which email asks for the data (and which reminds), which statutory due
 * dates the email quotes, how each period is claimed once, and which task takes
 * the filing date.
 *
 * GST is the first family and is built ONLY from what GST already used
 * (gstReturns.js constants, the GST sheet's linked services, the client's
 * `gstReturnFrequency`, the `gstReturnRuns/{client}__{period}` ids, the GSTR-1 /
 * GSTR-3B task-title rules). Its behaviour is checked unchanged by
 * scripts/gst-golden (run before and after; the files must be identical).
 *
 * Every other family comes from a service's `recurring` setting on the catalog
 * (`serviceCategories/{category}.services[key].recurring`):
 *   { frequency: 'monthly' | 'quarterly' | 'client',
 *     dueKeys: ['tds_return_q'],      // statutory calendar keys the email quotes
 *     filingSteps: [{ step: 41, label: 'Challan' }, …],  // tasks that take a filing date (#400, 8 Dec)
 *     (older settings: filingStep: 5 — read as one tag labelled "Filing")
 *     reminderDay: 5 | null,          // remind on this day if data is still pending
 *     reminderAfterDays: 5 | null,    // …or this many days after the matter opens (LT #403, 12 Dec)
 *     templates?: { request?: {subject, body}, reminder?: {subject, body} } }
 * A client opts in per service: `users/{uid}.recurring[serviceKey] =
 * { frequency, setAt }` plus `recurringServiceKeys` (array, to query by).
 */
import { getDb } from '../config/firebase.js';
import { logger } from '../config/logger.js';
import { GST_FREQUENCIES, GST_TEMPLATE_KEYS, companyNameOf } from '../../../shared/workflows/gstReturns.js';
import {
  filingSteps as gstFilingSteps, frequencyOf as gstFrequencyRule, gstSubjectFallback, isGstReturnMatter,
} from './gstReturnSheet.service.js';
import { isApprovedGstMatter, setClientGstFrequency } from './gstSchedule.service.js';
import { RECURRING_TEMPLATE_DEFAULTS } from './recurringTemplateDefaults.js';

export const GST_FAMILY = 'gst';
export const RUNS = 'gstReturnRuns';
export const FREQUENCIES = GST_FREQUENCIES; // ['monthly', 'quarterly']
const TTL_MS = 60 * 1000;

/**
 * The template keys of a catalog family. A service whose frequency is chosen
 * per client (`client`) has one of each per frequency (LT #398: "two
 * templates", monthly and quarterly): pass the frequency. A fixed-frequency
 * service keeps one of each (no frequency → the plain key).
 */
const keyFor = (serviceKey, kind, frequency) => `recurring__${serviceKey}__${kind}${FREQUENCIES.includes(frequency) ? `_${frequency}` : ''}`;
export const requestTemplateKey = (serviceKey, frequency = null) => keyFor(serviceKey, 'request', frequency);
export const reminderTemplateKey = (serviceKey, frequency = null) => keyFor(serviceKey, 'reminder', frequency);

/* ── The catalog's recurring services ─────────────────────────────────── */

let catalogCache = null; // { at, services: [{ key, displayName, recurring }] }

/** Every catalog service with a `recurring` setting (active or not), cached for a minute. */
export async function recurringCatalogServices(now = Date.now()) {
  if (catalogCache && now - catalogCache.at < TTL_MS) return catalogCache.services;
  const services = [];
  try {
    const snap = await getDb().collection('serviceCategories').get();
    for (const doc of snap.docs) {
      for (const [key, svc] of Object.entries(doc.data()?.services ?? {})) {
        if (svc?.recurring && typeof svc.recurring === 'object') {
          services.push({ key, displayName: svc.displayName || key, active: svc.active !== false, categoryId: doc.id, recurring: svc.recurring });
        }
      }
    }
  } catch (err) {
    logger.warn({ err: err?.message }, 'recurring services: could not read the catalog — only GST repeats');
  }
  services.sort((a, b) => a.key.localeCompare(b.key));
  catalogCache = { at: now, services };
  return services;
}

/** Called when a service's recurring setting is saved. */
export function invalidateRecurringServices() {
  catalogCache = null;
}

/* ── Families ─────────────────────────────────────────────────────────── */
//
// A family is data plus the few rules that differ between services. Every
// caller (sweep, back periods, approval, stop / resume, tags, filing dates,
// the matters list) goes through these and never asks "is it GST?".

const NOT_APPROVED_STATUSES = ['pending_admin_approval', 'rejected'];

/** A whole number of days, 1–28, else null (the reminder settings). */
const dayOrNull = (n) => (Number.isInteger(n) && n >= 1 && n <= 28 ? n : null);

/**
 * LT #403 (12 Dec) — a reminder goes on a day of the month (`reminderDay`) or a
 * number of days after the matter opens (`reminderAfterDays`); never both (the
 * schema refuses it, and days-after wins on an older doc). Pure.
 */
export function reminderRule(r) {
  const after = dayOrNull(r?.reminderAfterDays);
  return { reminderDay: after ? null : dayOrNull(r?.reminderDay), reminderAfterDays: after };
}

/** GST, as #219 / #279 / #292 / #294 / #383 / #385 / #386 defined it. `linked` = the GST sheet's linked services. */
export function gstFamily(linked, settings = {}) {
  return {
    id: GST_FAMILY,
    label: 'GST Return',
    // Shown in messages that name the kind of matter.
    kindLabel: 'GST return',
    serviceKeys: linked,
    frequency: 'client',
    // LT #403: set on the GST service's Repeats card (only the reminder day is).
    ...reminderRule(settings),
    dueKeys: [],
    filingTags: [],
    // A matter of this family: opened by the GST sweep (its period names no
    // other family) or of a service linked to the GST sheet.
    isMatter: (task) => isGstReturnMatter(task, linked),
    // #219 / #279: the matter's own frequency, else the client's GST setting.
    frequencyOf: (task, client) => gstFrequencyRule(task, client),
    // #294: the GSTR-1 and GSTR-3B filing tasks, found by their titles.
    filingSteps: (steps) => gstFilingSteps(steps),
    // #294: tasks completed before entered dates went live keep the date they showed.
    legacyFilingDates: true,
    periodFields: () => ({}),
    runId: (clientUid, period) => `${clientUid}__${period.key}`,
    runFields: () => ({}),
    matterName: (period) => `GST Return - ${period.title}`,
    // The quarterly service once the firm has created it, else the monthly one.
    serviceKeyFor: async (frequency) => (await import('./gstReturns.service.js')).serviceKeyFor(frequency),
    templateKey: (frequency) => GST_TEMPLATE_KEYS[frequency],
    reminderTemplateKey: () => 'gst_return_reminder',
    emailVars: async (client, period) => (await import('./gstReturns.service.js')).emailVars(client, period),
    // #219: the subject if the template renders none: "<Company> - GST Return - <period>".
    subjectFallback: (first) => gstSubjectFallback(first),
    subscriptionOf: (client) => {
      const f = client?.gstReturnFrequency;
      return FREQUENCIES.includes(f) ? { frequency: f, setAt: client.gstReturnFrequencySetAt ?? null } : null;
    },
    // LT #386: what the matter page shows as "created automatically" (the client's setting as stored).
    autoCreationOf: (client) => client?.gstReturnFrequency ?? null,
    setSubscription: (clientUid, frequency, db) => setClientGstFrequency(clientUid, frequency, db),
    subscribersQuery: (db) => db.collection('users').where('gstReturnFrequency', 'in', FREQUENCIES),
    // #383: any approved GST return matter of the client counts.
    isApprovedMatter: (task) => isApprovedGstMatter(task, linked),
    // LT #386: matters from before Dec 2026 may carry a "Repeats" of their own.
    clearsOldRepeats: true,
    notices: {
      openedTitle: 'GST return matter opened',
      openedApproved: 'is active (approved: this client\'s GST matters are already approved)',
      failedTitle: 'GST return matter could not be opened',
      autoOn: (frequency) => `Automatic creation of ${frequency} GST return matters switched on for this client.`,
      autoOff: 'Automatic creation of future GST return matters stopped for this client. Existing matters are unchanged.',
      notThisKind: 'This is not a GST return matter.',
      notFilingTask: 'Only the GSTR-1 and GSTR-3B filing tasks have a filing date.',
    },
  };
}

export const MAX_FILING_TAGS = 6;

/**
 * LT #400 (8 Dec) — the filing-date tags of a service's `recurring` setting:
 * [{ step, label }], at most one per task, in the order saved. An older setting
 * with one `filingStep` reads as one tag labelled "Filing". Pure.
 */
export function filingTagsOf(r) {
  const list = Array.isArray(r?.filingSteps) ? r.filingSteps
    : Number.isInteger(r?.filingStep) && r.filingStep > 0 ? [{ step: r.filingStep, label: 'Filing' }] : [];
  const seen = new Set();
  const out = [];
  for (const t of list) {
    const step = Number(t?.step);
    if (!Number.isInteger(step) || step < 1 || seen.has(step)) continue;
    seen.add(step);
    out.push({ step, label: String(t?.label ?? '').trim().slice(0, 40) || 'Filing' });
    if (out.length === MAX_FILING_TAGS) break;
  }
  return out;
}

/** A family from a catalog service's `recurring` setting (LT #398–#402). */
export function catalogFamily(svc) {
  const r = svc.recurring ?? {};
  const key = svc.key;
  const name = svc.displayName || key;
  const frequency = ['monthly', 'quarterly', 'client'].includes(r.frequency) ? r.frequency : 'monthly';
  const filingTags = filingTagsOf(r);
  const family = {
    id: key,
    label: name,
    kindLabel: name,
    serviceKeys: [key],
    frequency,
    ...reminderRule(r),
    dueKeys: Array.isArray(r.dueKeys) ? r.dueKeys.filter((k) => typeof k === 'string').slice(0, 4) : [],
    filingTags,
    templates: r.templates ?? null,
    active: svc.active,
    isMatter: (task) => (task?.filingPeriod?.title ? task.filingPeriod.family === key : task?.serviceKey === key),
    frequencyOf: (task, client) => {
      const f = task?.filingPeriod?.frequency ?? task?.gstFrequency;
      if (FREQUENCIES.includes(f)) return f;
      if (frequency !== 'client') return frequency;
      if (FREQUENCIES.includes(task?.recurrence)) return task.recurrence;
      return family.subscriptionOf(client)?.frequency ?? 'monthly';
    },
    // #400 (8 Dec): one or more tasks, each with its own filing date and label.
    filingSteps: (steps) => filingTags
      .map((t) => ({ field: `filing_date_${t.step}`, form: t.label, step: (steps ?? []).find((s) => s.stepNumber === t.step) }))
      .filter((x) => x.step),
    legacyFilingDates: false,
    periodFields: () => ({ family: key }),
    runId: (clientUid, period) => `${clientUid}__${key}__${period.key}`,
    runFields: () => ({ family: key }),
    matterName: (period) => `${name} - ${period.title}`,
    serviceKeyFor: async () => key,
    // LT #398: per frequency when the client chooses it; one each otherwise.
    templateKey: (f) => requestTemplateKey(key, frequency === 'client' ? (FREQUENCIES.includes(f) ? f : 'monthly') : null),
    reminderTemplateKey: (f) => reminderTemplateKey(key, frequency === 'client' ? (FREQUENCIES.includes(f) ? f : 'monthly') : null),
    emailVars: async (client, period) => (await import('./gstReturns.service.js')).familyEmailVars(family, client, period),
    subjectFallback: (first) => (first ? `${companyNameOf(first.client)} - ${name} - ${first.period.title}` : null),
    subscriptionOf: (client) => {
      const sub = client?.recurring?.[key];
      if (!sub || sub.active === false) return null;
      const f = frequency === 'client' ? sub.frequency : frequency;
      return FREQUENCIES.includes(f) ? { frequency: f, setAt: sub.setAt ?? null } : null;
    },
    autoCreationOf: (client) => family.subscriptionOf(client)?.frequency ?? null,
    setSubscription: (clientUid, next, db) => setCatalogSubscription(family, clientUid, next, db),
    subscribersQuery: (db) => db.collection('users').where('recurringServiceKeys', 'array-contains', key),
    isApprovedMatter: (task) => !!task && !task.deletedAt && family.isMatter(task) && !NOT_APPROVED_STATUSES.includes(task.status),
    clearsOldRepeats: true,
    notices: {
      openedTitle: `${name} matter opened`,
      openedApproved: `is active (approved: this client's ${name} matters are already approved)`,
      failedTitle: `${name} matter could not be opened`,
      autoOn: (f) => `Automatic creation of ${f} ${name} matters switched on for this client.`,
      autoOff: `Automatic creation of future ${name} matters stopped for this client. Existing matters are unchanged.`,
      notThisKind: `This is not a ${name} matter.`,
      notFilingTask: 'Only the filing task of this matter has a filing date.',
    },
  };
  return family;
}

/**
 * All families: GST first, then each catalog recurring service that is not
 * already a GST service. `gstLinked` is passed in by callers that have it.
 */
export async function recurringFamilies({ gstLinked } = {}) {
  const linked = gstLinked ?? await (await import('./gstMatterTags.service.js')).gstReturnServiceKeys();
  const catalog = await recurringCatalogServices();
  // GST's own settings (only the reminder day) sit on its services' catalog entries.
  const gstSettings = catalog.find((s) => linked.includes(s.key) && (s.recurring?.reminderDay || s.recurring?.reminderAfterDays))?.recurring ?? {};
  const gst = gstFamily(linked, gstSettings);
  const others = catalog
    .filter((s) => !linked.includes(s.key) && s.recurring?.frequency)
    .map(catalogFamily);
  return [gst, ...others];
}

/** The family a service key belongs to, or null. */
export async function familyForServiceKey(serviceKey, families) {
  const all = families ?? await recurringFamilies();
  return all.find((f) => f.serviceKeys.includes(serviceKey)) ?? null;
}

/** The family of a matter (each family decides whether a matter is its own), or null. */
export function familyOfTask(task, families) {
  if (!task) return null;
  return families.find((f) => f.isMatter(task)) ?? null;
}

/** Is this a recurring matter of any family? */
export const isRecurringTask = (task, families) => !!familyOfTask(task, families);

/* ── A client's subscription to a family ──────────────────────────────── */

/** The client's setting for a family: { frequency, setAt } or null (off). */
export const subscriptionOf = (client, family) => (client && family ? family.subscriptionOf(client) : null);

/** Switch a client's subscription on (`frequency`) or off (null). Returns true when it changed. */
export const setSubscription = (clientUid, family, frequency, db = getDb()) => family.setSubscription(clientUid, frequency, db);

/**
 * A catalog service's subscription: `recurring[key] = { frequency, setAt, active }`
 * and `recurringServiceKeys`. Switching on (or changing) restarts it from today,
 * so nothing back-dated opens.
 */
async function setCatalogSubscription(family, clientUid, frequency, db = getDb()) {
  const ref = db.collection('users').doc(clientUid);
  const snap = await ref.get();
  if (!snap.exists) return false;
  const data = snap.data();
  const fixed = family.frequency === 'client' ? null : family.frequency;
  const next = frequency == null ? null : (fixed ?? (FREQUENCIES.includes(frequency) ? frequency : null));
  const current = family.subscriptionOf(data)?.frequency ?? null;
  if (current === next) return false;
  const now = new Date().toISOString();
  const keys = new Set(Array.isArray(data.recurringServiceKeys) ? data.recurringServiceKeys : []);
  if (next) keys.add(family.id); else keys.delete(family.id);
  await ref.set({
    recurring: { [family.id]: next ? { frequency: next, setAt: now, active: true } : { frequency: null, setAt: null, active: false } },
    recurringServiceKeys: [...keys].sort(),
    updatedAt: now,
  }, { merge: true });
  return true;
}

/** The clients subscribed to a family (callers keep active clients only). */
export async function subscribedClients(family, db = getDb()) {
  const snap = await family.subscribersQuery(db).get();
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
}

/* ── Approval (#383: per service, per client) ─────────────────────────── */

/** Does this client already have an approved matter of this family? */
export async function clientHasApprovedFamilyMatter(clientUid, family, db = getDb()) {
  if (!clientUid) return false;
  const snap = await db.collection('tasks').where('clientUid', '==', clientUid).get();
  return snap.docs.some((d) => family.isApprovedMatter(d.data()));
}

/* ── Each recurring service's two emails ──────────────────────────────── */

// LT #398–#402: the period as the firm writes it (gstReturns.service.js, familyEmailVars).
export const RECURRING_PLACEHOLDERS = [
  'companyName', 'clientName', 'serviceName', 'periodTitle', 'period',
  'quarterName', 'periodRange', 'financialYear', 'monthName', 'dueDate', 'portalUrl',
];

/** The built-in text of a recurring service's data-request and reminder emails (the firm edits them in Settings). */
export function defaultRecurringTemplates() {
  return {
    request: {
      subject: '{{companyName}} - {{serviceName}} - {{periodTitle}}',
      body:
        'Dear Sir/Madam,\n\n'
        + 'In order to complete {{serviceName}} for {{period}}, we request you to please provide the required data at the earliest.\n\n'
        + 'The last date for this is {{dueDate}}. Kindly share the details at the earliest so as to avoid last minute rush, late fees or penalties.\n\n'
        + 'Further, in order to trace the data smoothly, we request you to kindly communicate through this email only and provide the data by clicking on the reply-all button.\n\n'
        + 'In case already shared, please ignore this email.',
    },
    reminder: {
      subject: 'Reminder: {{companyName}} - {{serviceName}} - {{periodTitle}}',
      body:
        'Dear Sir/Madam,\n\n'
        + 'This is a gentle reminder regarding the pending data for {{serviceName}} for {{period}}.\n\n'
        + 'We have not yet received the details for this period. Request you to kindly share the same immediately to avoid late fees, penalties, or delay in filing.\n\n'
        + 'In case already shared, please ignore this reminder.',
    },
  };
}

/**
 * The default text of one of a service's emails (`kind` = 'request' |
 * 'reminder'): the service's own `recurring.templates`, else the firm's wording
 * shipped for its key (recurringTemplateDefaults.js), else the generic text.
 */
export function recurringTemplateDefault(svc, kind) {
  const own = svc?.recurring?.templates?.[kind];
  const shipped = RECURRING_TEMPLATE_DEFAULTS[svc?.key]?.[kind];
  const base = defaultRecurringTemplates()[kind];
  return {
    subject: own?.subject || shipped?.subject || base.subject,
    body: own?.body || shipped?.body || base.body,
  };
}

const FREQ_LABEL = { monthly: 'Monthly', quarterly: 'Quarterly' };

/** When a service's reminder goes, in words (template descriptions). */
export function reminderWhen(r) {
  const { reminderDay, reminderAfterDays } = reminderRule(r);
  if (reminderAfterDays) return `${reminderAfterDays} day${reminderAfterDays === 1 ? '' : 's'} after the matter opens`;
  return `on day ${reminderDay ?? '—'}`;
}

/**
 * The template definitions of every recurring service other than GST, keyed
 * `recurring__<serviceKey>__request` / `__reminder` — or, for a service whose
 * frequency the client chooses, one of each per frequency
 * (`__request_monthly`, `__request_quarterly`, `__reminder_monthly`,
 * `__reminder_quarterly`; LT #398).
 */
export async function recurringTemplateDefs() {
  const out = {};
  for (const svc of await recurringCatalogServices()) {
    if (!svc.recurring?.frequency) continue; // GST's entries carry only its reminder day
    const name = svc.displayName || svc.key;
    const extraDue = (svc.recurring?.dueKeys ?? []).map((k) => `${k}DueDate`);
    const placeholders = [...RECURRING_PLACEHOLDERS, ...extraDue];
    const variants = svc.recurring.frequency === 'client' ? FREQUENCIES : [null];
    for (const f of variants) {
      const suffix = f ? `, ${FREQ_LABEL[f].toLowerCase()}` : '';
      const who = f ? `${FREQ_LABEL[f].toLowerCase()} ` : '';
      out[requestTemplateKey(svc.key, f)] = {
        label: `Client — ${name} (asks for the data${suffix})`,
        audience: 'client', service: svc.key, ...(f ? { frequency: f, legacyKey: requestTemplateKey(svc.key) } : {}),
        description: `Sent when a ${name} matter is opened for a period${f ? ` to clients filing ${FREQ_LABEL[f].toLowerCase()}` : ''}, asking the client for that period's data.`,
        placeholders,
        ...recurringTemplateDefault(svc, 'request'),
      };
      out[reminderTemplateKey(svc.key, f)] = {
        label: `Client — ${name} (reminder${suffix})`,
        audience: 'client', service: svc.key, ...(f ? { frequency: f, legacyKey: reminderTemplateKey(svc.key) } : {}),
        description: `Sent once ${reminderWhen(svc.recurring)} when a ${who}${name} matter is still waiting for the client's data.`,
        placeholders,
        ...recurringTemplateDefault(svc, 'reminder'),
      };
    }
  }
  return out;
}
