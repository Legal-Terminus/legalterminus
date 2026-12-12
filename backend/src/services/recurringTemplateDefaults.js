/**
 * LT #398 / #400 / #401 / #402 — the firm's own wording, shipped as the default
 * text of a recurring service's emails. Keyed by the service KEY the service has
 * on production; a service not listed here gets the generic text
 * (recurringFamilies.service.js, `defaultRecurringTemplates`). A service's own
 * `recurring.templates` on the catalog wins over both, and the firm edits any
 * of them under Settings → Email templates.
 *
 * Only text lives here: which service repeats, how often and when is still the
 * service's `recurring` setting.
 */
const SIGN_OFF = '\n\n— The Legal Terminus Team';

// #398 (subject "TY" → "FY", owner-approved).
const TDS_RETURN_REQUEST = {
  subject: '{{companyName}}_E-TDS RETURN FOR {{quarterName}} ({{periodRange}}) for the FY {{financialYear}}',
  body:
    'Dear Sir/Madam,\n\n'
    + 'In order to file E-TDS Return for {{quarterName}} ({{periodRange}}), we request you to please provide the following data at the earliest.\n\n'
    + '- TDS Challan Copies of Salary & Non Salary for {{quarterName}} ({{periodRange}})\n'
    + '- Deductees Details of Salary & Non Salary for {{quarterName}} ({{periodRange}})\n\n'
    + 'We would like to inform you that the last date of filing E-TDS return for the {{quarterName}} is {{dueDate}} and accordingly we request you to kindly provide the above details at the earliest so as to avoid last minute rush.\n\n'
    + 'Further, in order to trace the data smoothly, we request you to kindly communicate through trailing email only and provide data by clicking on the reply-all button.'
    + SIGN_OFF,
};

// #400, used for #401 and #402 too (owner decision: GST-style subject, #400's body).
const EPF_ESI = {
  request: {
    subject: '{{companyName}} - {{serviceName}} - {{periodTitle}}',
    body:
      'Dear Sir/Madam,\n\n'
      + 'In order to file EPF & ESI return for the month of {{monthName}}, we request that you kindly provide employee salary details for the respective month.\n\n'
      + 'Kindly share the details at the earliest to ensure timely filing and avoid any late fees or penalties.\n\n'
      + 'In case already shared, please ignore this email.'
      + SIGN_OFF,
  },
  reminder: {
    subject: 'Reminder: {{companyName}} - {{serviceName}} - {{periodTitle}}',
    body:
      'Dear Sir/Madam,\n\n'
      + 'This is a gentle reminder regarding the pending EPF & ESI return data for the month of {{monthName}}.\n\n'
      + 'We have not yet received the employee salary details for the respective month. Request you to kindly share the same immediately to avoid late fees, penalties, or delay in filing.\n\n'
      + 'In case already shared, please ignore this reminder.'
      + SIGN_OFF,
  },
};

/** serviceKey → { request?, reminder? } (each { subject, body }). TDS Payment (#399) gave no wording: generic. */
export const RECURRING_TEMPLATE_DEFAULTS = Object.freeze({
  'tds-return-filing': { request: TDS_RETURN_REQUEST },
  'e2e-svc-1791042769236': EPF_ESI, // EPF Return Filing (#400)
  'e2e-svc-1791035489519': EPF_ESI, // ESI Return Filing (#401)
  'e2e-svc-1790956429909': EPF_ESI, // EPF & ESI Return Filing (#402)
});
