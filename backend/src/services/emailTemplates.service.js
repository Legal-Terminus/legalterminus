import { getDb } from '../config/firebase.js';

/**
 * Editable email templates (#107/#108/#109). Each template has a `subject` and a
 * `body`, both with `{{placeholder}}` tokens filled at send time. Admins edit
 * them from Settings → Email Templates; unset templates fall back to the built-in
 * DEFAULTS below, so every email always has sensible copy even before anyone edits.
 *
 * Stored as ONE Firestore doc `settings/emailTemplates` → { [key]: {subject, body} }.
 * A short in-memory cache avoids a read on every email; writes bust it.
 */

const SETTINGS_COLLECTION = 'settings';
const TEMPLATES_DOC = 'emailTemplates';
const CACHE_TTL_MS = 60 * 1000;

/**
 * Built-in defaults + the placeholder list each template supports (surfaced in the
 * editor UI). `audience` groups them (client vs internal) in the settings page.
 */
export const TEMPLATE_DEFS = {
  client_welcome: {
    label: 'Client — Welcome email',
    audience: 'client',
    description: 'Sent once when a new client account is created (#107).',
    placeholders: ['clientName', 'portalUrl'],
    subject: 'Welcome to Legal Terminus – Your Client Portal is Ready!',
    body:
      'Hello {{clientName}},\n\n' +
      'Welcome to Legal Terminus! Your client portal account has been created successfully.\n\n' +
      'You can log in any time to view your services, track progress, share documents and message our team.\n\n' +
      'We look forward to working with you.\n\n' +
      '— The Legal Terminus Team',
  },
  matter_created: {
    label: 'Client — Matter created',
    audience: 'client',
    description: 'Sent to the client when a new matter is created for them (#108).',
    placeholders: ['clientName', 'organisation', 'serviceName', 'portalUrl'],
    subject: 'Your Matter Has Been Created Successfully',
    body:
      'Hello {{clientName}},\n\n' +
      'Thank you for choosing Legal Terminus.\n\n' +
      'Your matter for {{serviceName}} has been successfully created and assigned to our team. ' +
      'Our team will begin processing your request shortly.\n\n' +
      'You can track the status of your matter anytime by logging into the Client Portal.\n\n' +
      '— The Legal Terminus Team',
  },
  matter_message: {
    label: 'Client — New chat message',
    audience: 'client',
    description: 'Sent when a message is posted in a matter\'s Chat (#123).',
    placeholders: ['clientName', 'organisation', 'serviceName', 'senderName', 'message'],
    subject: 'New message on your service',
    body:
      'Hello {{clientName}},\n\n' +
      'You have a new message from {{senderName}} regarding {{serviceName}}:\n\n' +
      '{{message}}\n\n' +
      'You can reply from the Chat tab of your matter in the Client Portal.\n\n' +
      '— The Legal Terminus Team',
  },
  // #297: an EDITED chat message is announced like a new one, saying it was
  // edited and carrying the new text.
  matter_message_edited: {
    label: 'Client — Chat message edited',
    audience: 'client',
    description: 'Sent when our team edits a message the client can see in a matter\'s Chat (#297). Contains the updated message.',
    placeholders: ['clientName', 'organisation', 'serviceName', 'senderName', 'message'],
    subject: 'A message on your service was edited',
    body:
      'Hello {{clientName}},\n\n' +
      '{{senderName}} has edited a message about {{serviceName}}. The updated message reads:\n\n' +
      '{{message}}\n\n' +
      'You can see the whole conversation in the Chat tab of your matter in the Client Portal.\n\n' +
      '— The Legal Terminus Team',
  },
  // #111 — MANUAL reminders a staff member sends from a step. Several variants so
  // the team can pick the right tone; all are editable here and support the same
  // placeholders. `reminder_gentle` is the default offered in the picker.
  reminder_gentle: {
    label: 'Client — Reminder (gentle)',
    audience: 'client',
    description: 'Manual reminder sent from a workflow step — first, polite nudge (#111).',
    placeholders: ['clientName', 'organisation', 'serviceName', 'matterId', 'currentStep'],
    subject: 'A gentle reminder about your service',
    body:
      'Hello {{clientName}},\n\n' +
      'This is a friendly reminder regarding your {{serviceName}} matter.\n\n' +
      'We are currently at: {{currentStep}}. To keep things moving, we need your input on this step.\n\n' +
      'You can review and respond from the Client Portal at any time.\n\n' +
      '— The Legal Terminus Team',
  },
  reminder_followup: {
    label: 'Client — Reminder (follow-up)',
    audience: 'client',
    description: 'Manual reminder — a firmer follow-up when the first nudge went unanswered (#111).',
    placeholders: ['clientName', 'organisation', 'serviceName', 'matterId', 'currentStep'],
    subject: 'Following up on your service',
    body:
      'Hello {{clientName}},\n\n' +
      'We haven\'t yet received what we need to progress your {{serviceName}} matter.\n\n' +
      'Pending step: {{currentStep}}.\n\n' +
      'Your matter is on hold until we hear from you. Please respond via the Client Portal, ' +
      'or reply to this email if you need any help.\n\n' +
      '— The Legal Terminus Team',
  },
  reminder_urgent: {
    label: 'Client — Reminder (urgent)',
    audience: 'client',
    description: 'Manual reminder — urgent, for time-critical or repeatedly unanswered steps (#111).',
    placeholders: ['clientName', 'organisation', 'serviceName', 'matterId', 'currentStep'],
    subject: 'Urgent: action needed on your service',
    body:
      'Hello {{clientName}},\n\n' +
      'Your {{serviceName}} matter requires your urgent attention.\n\n' +
      'Outstanding step: {{currentStep}}.\n\n' +
      'Further delay may affect timelines or incur additional filing costs. Please act at your ' +
      'earliest convenience via the Client Portal, or contact us directly.\n\n' +
      '— The Legal Terminus Team',
  },
  approval_needed: {
    label: 'Internal — Matter awaiting approval',
    audience: 'internal',
    description: 'Sent to admins when a manager-created matter needs approval (#109).',
    placeholders: ['clientName', 'organisation', 'serviceName'],
    subject: 'Matter awaiting your approval',
    body: '{{clientName}} · {{serviceName}} was created and needs admin approval.',
  },
  step_assigned: {
    label: 'Internal — Step assigned to you',
    audience: 'internal',
    description: 'Sent to a team member when a step is assigned to them (#109).',
    placeholders: ['clientName', 'serviceName', 'stepName'],
    subject: 'New step assigned to you',
    body: '{{clientName}} · {{serviceName}}: {{stepName}}',
  },
  internal_step_reminder: {
    label: 'Internal — Step reminder (to the assignees)',
    audience: 'internal',
    description: 'Sent to everyone assigned to a step when a colleague presses "Send internal reminder" (#198).',
    placeholders: ['recipientName', 'senderName', 'clientName', 'organisation', 'serviceName', 'stepName', 'note'],
    subject: 'Reminder: {{stepName}} — {{clientName}}',
    body: 'Hi {{recipientName}},\n\n' +
      '{{senderName}} has sent you a reminder about a step assigned to you.\n\n' +
      'Matter: {{clientName}} · {{serviceName}}\n' +
      'Step: {{stepName}}\n\n' +
      '{{note}}\n\n' +
      'Open the matter in the portal to pick it up.',
  },
  matter_mention: {
    label: 'Internal — You were mentioned in a chat',
    audience: 'internal',
    description: 'Sent to a team member @mentioned by email address in a matter\'s Chat (#200).',
    placeholders: ['recipientName', 'senderName', 'clientName', 'organisation', 'serviceName', 'message'],
    subject: '{{senderName}} mentioned you on {{clientName}} · {{serviceName}}',
    body: 'Hi {{recipientName}},\n\n' +
      '{{senderName}} mentioned you in the chat on {{clientName}} · {{serviceName}}:\n\n' +
      '{{message}}\n\n' +
      'Open the matter in the portal to reply.',
  },
  matter_message_team: {
    label: 'Internal — A client sent a message',
    audience: 'internal',
    description: 'Sent to the matter\'s owner and the people on its current step (or the admins, if there are none) when a client posts in the Chat (#200).',
    placeholders: ['recipientName', 'clientName', 'organisation', 'serviceName', 'message'],
    subject: 'New message from {{clientName}} · {{serviceName}}',
    body: 'Hi {{recipientName}},\n\n' +
      '{{clientName}} sent a message on {{serviceName}}:\n\n' +
      '{{message}}\n\n' +
      'Open the matter in the portal to reply.',
  },
  matter_message_team_edited: {
    label: 'Internal — A client edited a message',
    audience: 'internal',
    description: 'Sent to the same people as "A client sent a message" when the client edits one of their Chat messages (#297). Contains the updated message.',
    placeholders: ['recipientName', 'clientName', 'organisation', 'serviceName', 'message'],
    subject: '{{clientName}} edited a message · {{serviceName}}',
    body: 'Hi {{recipientName}},\n\n' +
      '{{clientName}} edited a message on {{serviceName}}. The updated message reads:\n\n' +
      '{{message}}\n\n' +
      'Open the matter in the portal to reply.',
  },
  documents_submitted_team: {
    label: 'Internal — A client uploaded documents',
    audience: 'internal',
    description: 'Sent when a client submits documents: to the matter\'s owner and the people assigned to the step the documents are for (or the admins, if there are none) — one email per person per submit (#358).',
    placeholders: ['recipientName', 'clientName', 'organisation', 'serviceName', 'documentCount', 'documents'],
    subject: '{{clientName}} uploaded documents · {{serviceName}}',
    body: 'Hi {{recipientName}},\n\n' +
      '{{clientName}} uploaded {{documentCount}} document(s) on {{serviceName}}:\n\n' +
      '{{documents}}\n\n' +
      'Open the matter in the portal to review them.',
  },
  // #219: sent with the matter opened automatically for each period. The period,
  // the due dates and the company name are filled in at send time, so they stay
  // automatic however the wording is edited. The subject is sent exactly as
  // written here (no "[Legal Terminus] … (#id)" wrapper), as the firm asked.
  gst_return_monthly: {
    label: 'Client — GST return (monthly)',
    audience: 'client',
    description: 'Sent on the 1st of every month to clients who file GST monthly, with the matter opened for the month just ended (#219).',
    placeholders: ['companyName', 'clientName', 'periodTitle', 'period', 'gstr1DueDate', 'gstr3bDueDate', 'portalUrl'],
    subject: '{{companyName}} - GST Return - {{periodTitle}}',
    body:
      'Dear Sir/Madam,\n\n' +
      'In order to file GST return (GSTR 1 and GSTR 3B) for the month of {{period}}, we request you to please provide the following data at the earliest.\n\n' +
      '- Sale Details for the month of {{period}}\n' +
      '- Purchase details for the month of {{period}}\n' +
      '- Bank statement for the month of {{period}}\n' +
      '- Expenditure details for the month of {{period}}\n\n' +
      'We would like to inform you that the last date of filing GSTR 1 is {{gstr1DueDate}} and GSTR 3B is {{gstr3bDueDate}}. ' +
      'Accordingly, we request you to kindly provide the above details at the earliest so as to avoid last minute rush.\n\n' +
      'Further, please note that in case there is “NIL” transaction or No Sale or Purchase transaction in any month, ' +
      'please do check the bank statements and in case there is any credit transaction in the bank statement, ' +
      'then do inform us about the same.\n\n' +
      '— The Legal Terminus Team',
  },
  gst_return_quarterly: {
    label: 'Client — GST return (quarterly)',
    audience: 'client',
    description: 'Sent on 1 July, 1 October, 1 January and 1 April to clients who file GST quarterly, with the matter opened for the quarter just ended (#219).',
    placeholders: ['companyName', 'clientName', 'periodTitle', 'period', 'gstr1DueDate', 'gstr3bDueDate', 'portalUrl'],
    subject: '{{companyName}} - GST Return - {{periodTitle}}',
    body:
      'Dear Sir/Madam,\n\n' +
      'In order to file GST return (GSTR 1 and GSTR 3B) for the {{period}}, we request you to please provide the following data at the earliest.\n\n' +
      '- Sale Details for the {{period}}\n' +
      '- Purchase details for the {{period}}\n' +
      '- Bank statement for the {{period}}\n' +
      '- Expenditure details for the {{period}}\n\n' +
      'We would like to inform you that the last date of filing GSTR 1 is {{gstr1DueDate}} and GSTR 3B is {{gstr3bDueDate}}. ' +
      'Accordingly, we request you to kindly provide the above details at the earliest so as to avoid last minute rush.\n\n' +
      'Further, please note that in case there is “NIL” transaction or No Sale or Purchase transaction in any month, ' +
      'please do check the bank statements and in case there is any credit transaction in the bank statement, ' +
      'then do inform us about the same.\n\n' +
      '— The Legal Terminus Team',
  },
  // LT #403: the reminder when a GST return matter's data has not come by the
  // reminder day (set on the GST service's Repeats card). Monthly and quarterly.
  gst_return_reminder: {
    label: 'Client — GST return (reminder)',
    audience: 'client',
    description: 'Sent once on the reminder day (e.g. the 5th) of the month a GST return matter opens, when the client\'s data has still not come (#403).',
    placeholders: ['companyName', 'clientName', 'periodTitle', 'period', 'gstr1DueDate', 'gstr3bDueDate', 'portalUrl'],
    subject: 'Reminder: {{companyName}} - GST Return - {{periodTitle}}',
    body:
      'Dear Sir/Madam,\n\n' +
      'This is a gentle reminder regarding the pending data for filing GST return (GSTR 1 and GSTR 3B) for the {{period}}.\n\n' +
      'We have not yet received the sale, purchase, bank statement and expenditure details for the {{period}}. ' +
      'The last date of filing GSTR 1 is {{gstr1DueDate}} and GSTR 3B is {{gstr3bDueDate}}. ' +
      'Request you to kindly share the same immediately to avoid late fees, penalties, or delay in filing.\n\n' +
      'In case already shared, please ignore this reminder.\n\n' +
      '— The Legal Terminus Team',
  },
};

let _cache = null;
let _cacheAt = 0;

/**
 * Every template: the built-in ones above plus, for each recurring service
 * (LT #398–#403), its data-request and reminder emails (recurringFamilies).
 * Never throws: without the catalog, the built-in ones still work.
 */
export async function allTemplateDefs() {
  let extra = {};
  try {
    const { recurringTemplateDefs } = await import('./recurringFamilies.service.js');
    extra = await recurringTemplateDefs();
  } catch { /* the built-in templates only */ }
  return { ...TEMPLATE_DEFS, ...Object.fromEntries(Object.entries(extra).filter(([k]) => !TEMPLATE_DEFS[k])) };
}

/** Called when a recurring service changes (its templates appear or go). */
export function invalidateEmailTemplates() {
  _cache = null;
  _cacheAt = 0;
}

/** Load stored overrides (merged over defaults). Cached briefly. */
export async function getEmailTemplates() {
  const now = Date.now();
  if (_cache && now - _cacheAt < CACHE_TTL_MS) return _cache;
  let stored = {};
  try {
    const snap = await getDb().collection(SETTINGS_COLLECTION).doc(TEMPLATES_DOC).get();
    if (snap.exists) stored = snap.data() || {};
  } catch { /* fall back to defaults */ }
  const merged = {};
  for (const [key, def] of Object.entries(await allTemplateDefs())) {
    // LT #398: a per-frequency recurring template starts from the firm's edit of
    // the single template it replaced (`legacyKey`), if there was one.
    const s = stored[key] || (def.legacyKey && stored[def.legacyKey]) || {};
    merged[key] = {
      subject: (typeof s.subject === 'string' && s.subject.trim()) ? s.subject : def.subject,
      body: (typeof s.body === 'string' && s.body.trim()) ? s.body : def.body,
    };
  }
  _cache = merged;
  _cacheAt = now;
  return merged;
}

/** Persist admin edits (only known keys + subject/body). Busts the cache. */
export async function saveEmailTemplates(input) {
  const clean = {};
  for (const key of Object.keys(await allTemplateDefs())) {
    const t = input?.[key];
    if (!t) continue;
    clean[key] = {
      subject: typeof t.subject === 'string' ? t.subject.slice(0, 300) : '',
      body: typeof t.body === 'string' ? t.body.slice(0, 8000) : '',
    };
  }
  await getDb().collection(SETTINGS_COLLECTION).doc(TEMPLATES_DOC).set(clean, { merge: true });
  _cache = null;
  _cacheAt = 0;
  return getEmailTemplates();
}

/** Replace {{token}} occurrences with vars[token] ('' for missing). */
export function fillTemplate(text, vars = {}) {
  return String(text ?? '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) =>
    vars[k] == null ? '' : String(vars[k]));
}

/**
 * Resolve a template by key and fill both subject + body. Returns null for an
 * unknown key. Never throws.
 */
export async function renderTemplate(key, vars = {}) {
  const defs = TEMPLATE_DEFS[key] ? TEMPLATE_DEFS : await allTemplateDefs();
  if (!defs[key]) return null;
  const all = await getEmailTemplates();
  const t = all[key] || defs[key];
  return { subject: fillTemplate(t.subject, vars), body: fillTemplate(t.body, vars) };
}

/**
 * #111: the manual-reminder template keys, in the order the picker offers them.
 * Kept here so the endpoint and the UI agree on what a valid reminder is.
 */
export const REMINDER_TEMPLATE_KEYS = ['reminder_gentle', 'reminder_followup', 'reminder_urgent'];
export const isReminderTemplate = (key) => REMINDER_TEMPLATE_KEYS.includes(key);

// ─── #310: "Explore more services" block on the completion email ────────────
//
// One common marketing block, the same for every service, appended to the
// email the client receives when their matter completes ("Your service is
// complete"). Admins AND managers edit it from Settings → Email Templates.
//
// Stored apart from the templates, in `settings/completionMarketing`
// → { enabled, heading, body }, because it is not a subject/body template and
// a wider set of roles may edit it. Like the templates, the built-in default
// below is merged on READ, so nothing has to be written to the database for
// the block to appear. Unlike the templates, an empty stored field stays empty
// (it does not fall back to the default): clearing the block is a legitimate
// way to stop sending it, alongside the on/off switch.

const MARKETING_DOC = 'completionMarketing';
export const MARKETING_LIMITS = { heading: 200, body: 4000 };

export const COMPLETION_MARKETING_DEFAULT = Object.freeze({
  enabled: true,
  heading: 'Explore More Services with Us',
  body:
    '- Business Registration: Private Limited, LLP & OPC Registration\n' +
    '- Government Registrations: GST, MSME & Startup India Registration\n' +
    '- Brand Protection: Trademark Registration & Renewal\n' +
    '- Licenses & Certifications: FSSAI, Trade License, IEC & ISO Certification\n' +
    '- Tax & Compliance: GST Return Filing, ITR Filing & Annual Filing\n' +
    '- Employee Compliance: EPF & ESIC Registration\n\n' +
    'One Partner. Multiple Business Solutions.\n' +
    'Let us simplify your business registrations, taxation and compliance requirements.\n\n' +
    'Explore All Our Services:\n' +
    'https://legalterminus.com/',
});

/** Stored fields over the default; a field that was never stored keeps the default. */
export function mergeCompletionMarketing(stored = {}) {
  const s = stored && typeof stored === 'object' ? stored : {};
  const d = COMPLETION_MARKETING_DEFAULT;
  return {
    enabled: typeof s.enabled === 'boolean' ? s.enabled : d.enabled,
    heading: typeof s.heading === 'string' ? s.heading : d.heading,
    body: typeof s.body === 'string' ? s.body : d.body,
  };
}

/**
 * What the completion email should carry: `{ heading, body }`, or null when the
 * block is switched off or has nothing in it — in which case the email is sent
 * exactly as it was before #310.
 */
export function marketingBlockForEmail(settings) {
  if (!settings || settings.enabled !== true) return null;
  const heading = String(settings.heading ?? '').trim();
  const body = String(settings.body ?? '').trim();
  if (!heading && !body) return null;
  return { heading, body };
}

let _mCache = null;
let _mCacheAt = 0;

/** The effective block settings (default merged with any stored edit). Cached briefly. */
export async function getCompletionMarketing() {
  const now = Date.now();
  if (_mCache && now - _mCacheAt < CACHE_TTL_MS) return _mCache;
  let stored = {};
  try {
    const snap = await getDb().collection(SETTINGS_COLLECTION).doc(MARKETING_DOC).get();
    if (snap.exists) stored = snap.data() || {};
  } catch { /* fall back to the default */ }
  _mCache = mergeCompletionMarketing(stored);
  _mCacheAt = now;
  return _mCache;
}

/** Persist an edit (shape already validated by the route's schema). Busts the cache. */
export async function saveCompletionMarketing({ enabled, heading, body }) {
  await getDb().collection(SETTINGS_COLLECTION).doc(MARKETING_DOC).set({
    enabled: enabled === true,
    heading: String(heading ?? '').slice(0, MARKETING_LIMITS.heading),
    body: String(body ?? '').slice(0, MARKETING_LIMITS.body),
  });
  _mCache = null;
  _mCacheAt = 0;
  return getCompletionMarketing();
}

/** The block to append to the completion email right now, or null. Never throws. */
export async function completionMarketingBlock() {
  try { return marketingBlockForEmail(await getCompletionMarketing()); }
  catch { return null; }
}
