/**
 * Recurring services — what a recurring matter shows and checks, for EVERY
 * family (GST included, LT #398–#403): its period tag, monthly or quarterly,
 * the subject its emails carry, its filing task(s) and their filing dates, and
 * whether the client's next matters are created automatically. The rules that
 * differ between services live on the family (recurringFamilies.service.js).
 *
 * The fields keep the names the Portal reads (`gstFilingPeriodLabel`,
 * `gstFrequency`, `gstEmailSubject`, `gstFilings`, `gstFilingDateBounds`,
 * `gstAutoCreation`, and `gstFilingForm` / `filedOn` on a filing task).
 */
import { getDb } from '../config/firebase.js';
import { logger } from '../config/logger.js';
import { familyOfTask, recurringFamilies } from './recurringFamilies.service.js';
import { renderTemplate } from './emailTemplates.service.js';
import { companyNameOf } from '../../../shared/workflows/gstReturns.js';
import {
  checkFilingDate, filedOnBounds, filedOnDateOf, filingDateMissingFor, isReached, periodObjectOf, withAuthoredOrder,
} from './gstReturnSheet.service.js';

async function readClients(uids) {
  const out = new Map();
  const ids = [...new Set(uids.filter(Boolean))];
  const db = getDb();
  for (let i = 0; i < ids.length; i += 100) {
    const snaps = await db.getAll(...ids.slice(i, i + 100).map((uid) => db.collection('users').doc(uid)));
    for (const s of snaps) if (s.exists) out.set(s.id, s.data());
  }
  return out;
}

/** #294: when entered filing dates began (only families that kept older completion dates need it). */
async function manualFromFor(family, taskId) {
  if (!family.legacyFilingDates) return null;
  const { manualFilingDatesFrom } = await import('./gstMatterTags.service.js');
  // Display only: if it cannot be read, older tasks show no date this once.
  return manualFilingDatesFrom().catch((err) => {
    logger.warn({ err, taskId }, '#294 could not read when manual filing dates began');
    return null;
  });
}

/** The filing tasks a matter has reached (or that have a date): [{ stepNumber, form, date, status }]. */
export function filingsOf(family, steps, manualFrom) {
  const out = [];
  for (const { form, step } of family.filingSteps(steps)) {
    const date = filedOnDateOf(step, { manualFrom });
    if (date || isReached(step)) out.push({ stepNumber: step.stepNumber, form, date, status: step.status ?? null });
  }
  return out;
}

/**
 * One matter (with its steps, INTERNAL names): sets its period tag, frequency,
 * email subject, filings and filing-date range, and marks its filing tasks.
 * `definitionSteps` (the service's authored list) gives the order the tasks are
 * matched in. Call before the client's projection. Never throws.
 */
export async function annotateRecurringMatter(full, families, { definitionSteps = null } = {}) {
  try {
    const family = familyOfTask(full, families);
    if (!family) return full;
    const client = (await readClients([full.clientUid])).get(full.clientUid) ?? null;
    const frequency = family.frequencyOf(full, client);
    const steps = withAuthoredOrder(full.steps ?? [], definitionSteps);
    const filings = filingsOf(family, steps, await manualFromFor(family, full?.id));
    full.gstFilingPeriodLabel = periodObjectOf(full, frequency)?.title ?? null;
    // #219 (16 Nov): monthly or quarterly, and the subject every email of the matter carries.
    full.gstFrequency = frequency;
    full.gstEmailSubject = await emailSubjectOf(full, client, family).catch((err) => {
      logger.warn({ err, taskId: full?.id }, 'could not render the recurring email subject');
      return null;
    });
    // The filings, for the matter's header (the step list hides completed tasks
    // until "Show completed" is pressed): dated ones, and reached ones staff
    // still have to add a date to.
    full.gstFilings = filings;
    // #294: the range a filing date may be saved in (the date picker's min / max).
    full.gstFilingDateBounds = filedOnBounds(full, frequency);
    const byStep = new Map(filings.map((f) => [f.stepNumber, f]));
    if (byStep.size && Array.isArray(full.steps)) {
      full.steps = full.steps.map((s) => {
        const f = byStep.get(s.stepNumber);
        return f ? { ...s, gstFilingForm: f.form, ...(f.date ? { filedOn: f.date } : {}) } : s;
      });
    }
  } catch (err) {
    logger.warn({ err, taskId: full?.id }, 'could not work out the tags of a recurring matter');
  }
  return full;
}

/**
 * The matters list: `gstFilingPeriodLabel` on every recurring matter. No steps
 * are read; one batched client read. Never throws: a list without the tag is
 * better than no list.
 */
export async function attachRecurringPeriods(rows, families) {
  try {
    const mine = rows.map((t) => ({ t, f: familyOfTask(t, families) })).filter((x) => x.f);
    if (!mine.length) return rows;
    const clients = await readClients(mine.filter((x) => !x.t.filingPeriod?.frequency).map((x) => x.t.clientUid));
    for (const { t, f } of mine) {
      t.gstFilingPeriodLabel = periodObjectOf(t, f.frequencyOf(t, clients.get(t.clientUid) ?? null))?.title ?? null;
    }
  } catch (err) {
    logger.warn({ err }, 'could not attach periods to the matters list');
  }
  return rows;
}

/** The frequency of one matter by its family's rule (reads the client). */
export async function recurringFrequencyOf(task, family) {
  const client = (await readClients([task.clientUid])).get(task.clientUid) ?? null;
  return family.frequencyOf(task, client);
}

/**
 * #294: the form ('GSTR-1', 'GSTR-3B', 'Filing') when `stepNumber` is a filing
 * task of a recurring matter with no filing date saved, else null.
 */
export function recurringFilingDateMissing({ task, steps, stepNumber, family }) {
  if (!family) return null;
  return filingDateMissingFor({ task, steps, stepNumber, filing: family.filingSteps(steps) });
}

/** #294: check a filing date staff save on a recurring matter's filing task (see checkFilingDate). */
export function checkRecurringFilingDate({ task, steps, stepNumber, date, frequency, family, manualFrom = null, now }) {
  return checkFilingDate({
    task, steps, stepNumber, date, frequency, manualFrom, now,
    filing: family.filingSteps(steps), notFilingTask: family.notices.notFilingTask,
  });
}

/* ── The matter's first email and the subject all its emails carry (#219) ── */

/**
 * The FIRST email of a recurring matter opened by hand (or copied) is the
 * service's data-request email, exactly as the sweep sends it. Null when the
 * matter has no period or no company to name. Otherwise { templateKey, period,
 * client } — `client` with the matter's organisation first, so the company
 * named is the one the matter is for.
 */
export function firstEmailOf(task, client, family) {
  if (!family) return null;
  const frequency = family.frequencyOf(task, client);
  const period = periodObjectOf(task, frequency);
  if (!period) return null;
  const forName = { ...(client ?? {}), organisation: task.organisation || client?.organisation || '' };
  if (!companyNameOf(forName)) return null;
  return { templateKey: family.templateKey(period.frequency) ?? family.templateKey(frequency), period, client: forName };
}

/** The subject every email of the matter carries: its first email's, rendered from the firm's template. */
export async function emailSubjectOf(task, client, family) {
  const first = firstEmailOf(task, client, family);
  if (!first) return null;
  try {
    const rendered = await renderTemplate(first.templateKey, await family.emailVars(first.client, first.period));
    const subject = rendered?.subject?.trim();
    if (subject) return subject;
  } catch (err) {
    logger.warn({ err, taskId: task?.id }, '#219 could not render the subject — using the built-in format');
  }
  return family.subjectFallback(first);
}

const SUBJECT_TTL_MS = 60 * 1000;
const subjects = new Map(); // taskId → { at, subject }

/**
 * The same, by matter id — for the email service, which knows only the id.
 * Cached per matter for a minute. Never throws: an email without the subject
 * is better than no email.
 */
export async function emailSubjectForMatter(taskId, now = Date.now()) {
  if (!taskId) return null;
  const hit = subjects.get(taskId);
  if (hit && now - hit.at < SUBJECT_TTL_MS) return hit.subject;
  let subject = null;
  try {
    const snap = await getDb().collection('tasks').doc(taskId).get();
    if (snap.exists) {
      const task = { id: snap.id, ...snap.data() };
      const family = familyOfTask(task, await recurringFamilies());
      if (family) {
        const client = task.clientUid ? (await readClients([task.clientUid])).get(task.clientUid) ?? null : null;
        subject = await emailSubjectOf(task, client, family);
      }
    }
  } catch (err) {
    logger.warn({ err, taskId }, '#219 could not work out the subject of a matter email');
    return null; // not cached: the next email tries again
  }
  if (subjects.size > 500) subjects.clear();
  subjects.set(taskId, { at: now, subject });
  return subject;
}
