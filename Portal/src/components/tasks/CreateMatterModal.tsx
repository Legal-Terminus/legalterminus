import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { X, Search, Plus, AlertCircle, Loader2 } from 'lucide-react';
import { assignServiceToClient } from '../../api/tasks';
import { getPickableUsers, displayName } from '../../api/users';
import { getServiceCatalog, getRecurringServices } from '../../api/services';
import { getWorkflowDefinitions } from '../../api/workflowDefinitions';
import { PAYMENT_MODES } from '../../lib/paymentModes';
import { parseCcEmails, validateCcEmails } from '../../lib/ccEmails';
import { useToast } from '../common/toastContext';
import { indiaDate, periodOptions } from '@shared/workflows/gstReturns.js';

/**
 * Create Matter (E11-S01) — a modal launched from the Matters page. Pick a client
 * and a workflow-backed service → POST /api/tasks (the same endpoint the client
 * profile's "Assign Service" uses, incl. the E03-S04 approval gate). Chosen as a
 * modal (vs. a dedicated route) for mobile-friendliness.
 */
export default function CreateMatterModal({ onClose, initialClientUid }: {
  onClose: () => void;
  /** E-19: pre-select the client when opened from their Client 360 screen. */
  initialClientUid?: string;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [clientSearch, setClientSearch] = useState('');
  const [clientUid, setClientUid] = useState(initialClientUid ?? '');
  const [serviceKey, setServiceKey] = useState('');
  // #51: payment status chosen at creation; part/full reveal amount fields.
  const [paymentStatus, setPaymentStatus] = useState<'not_paid' | 'part_paid' | 'fully_paid'>('not_paid');
  const [totalCost, setTotalCost] = useState('');
  const [amountReceived, setAmountReceived] = useState('');
  const [paymentMode, setPaymentMode] = useState('');
  const [paymentDescription, setPaymentDescription] = useState(''); // #147
  const [professionalUid, setProfessionalUid] = useState(''); // #85
  const [recurrence, setRecurrence] = useState<'' | 'monthly' | 'quarterly'>(''); // #167
  // LT #385: GST return services only — start from an earlier month / quarter.
  const [gstStartPeriod, setGstStartPeriod] = useState('');
  const toast = useToast();
  // #104: the matter's organisation follows the chosen client's profile until
  // staff type in the box (a client may have several orgs); from then on it is
  // whatever they typed. `organisation` (below) is that derived value — there
  // is no second copy to keep in step.
  const [typedOrganisation, setOrganisation] = useState('');
  const [orgEdited, setOrgEdited] = useState(false);
  const [ccEmails, setCcEmails] = useState(''); // #149
  const [error, setError] = useState('');
  const showAmounts = paymentStatus !== 'not_paid';
  const amountDue = Math.max(0, (Number(totalCost) || 0) - (Number(amountReceived) || 0));

  // Clients for the picker.
  const { data: users = [], isLoading: usersLoading } = useQuery({
    queryKey: ['portalUsers', 'picker'],
    // #431: picker fields from a server-side cache, not every full user document.
    queryFn: getPickableUsers,
    staleTime: 5 * 60_000,
  });
  // #179: a matter can be raised under a PROFESSIONAL's name as well as a
  // client's — some work is managed for the professional rather than an end
  // client. Both appear in this picker; professionals carry a badge in the list
  // and in the selected-state so the two are never confused.
  const clients = useMemo(
    () => users
      .filter((u) => u.role === 'client' || u.role === 'professional')
      // Clients first (the common case), then professionals, each A-Z.
      .sort((a, b) => (a.role === b.role
        ? displayName(a).localeCompare(displayName(b))
        : a.role === 'client' ? -1 : 1)),
    [users],
  );
  const selectedClient = clients.find((c) => c.uid === clientUid);
  const organisation = orgEdited ? typedOrganisation : (selectedClient?.organisation ?? '');
  // #85/#168: the matter's Professional — a staff member OR a `professional`
  // account. Picking a `professional` account also grants that person view-only
  // portal access to THIS matter (and no other). Never a client.
  const staff = useMemo(
    () => users.filter((u) => u.role !== 'client').sort((a, b) => displayName(a).localeCompare(displayName(b))),
    [users],
  );
  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      displayName(c).toLowerCase().includes(q) || (c.email ?? '').toLowerCase().includes(q));
  }, [clients, clientSearch]);

  // Workflow-backed, active services only (services ∩ workflow definitions).
  const { data: catalog } = useQuery({
    queryKey: ['service-catalog'],
    queryFn: getServiceCatalog,
    staleTime: 5 * 60 * 1000,
  });
  const { data: defs } = useQuery({
    queryKey: ['workflow-definitions'],
    queryFn: getWorkflowDefinitions,
    staleTime: 5 * 60 * 1000,
  });
  const services = useMemo(() => {
    if (!catalog) return [];
    const workflowKeys = new Set((defs ?? []).flatMap((d) => d.serviceKeys));
    return Object.values(catalog.services)
      .filter((s) => s.active && workflowKeys.has(s.key))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [catalog, defs]);

  // LT #385 / #386 / #398–#402: the services that repeat per period — GST
  // returns (the services its sheet links) and any service set to repeat.
  const { data: recurringServices = [] } = useQuery({
    queryKey: ['recurring-services'],
    queryFn: getRecurringServices,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const recurringService = serviceKey ? recurringServices.find((r) => r.serviceKeys.includes(serviceKey)) ?? null : null;
  const isGstService = !!recurringService;
  const isGst = recurringService?.id === 'gst';
  // Monthly or quarterly, by the server's rule: a service with a fixed frequency
  // keeps it; else the "Repeats" picked, (GST) a quarterly service, the client's
  // setting, else monthly.
  const gstFrequency: 'monthly' | 'quarterly' = (recurringService && recurringService.frequency !== 'client' ? recurringService.frequency : null)
    || recurrence
    || (isGst && /quarter/i.test(`${serviceKey} ${services.find((s) => s.key === serviceKey)?.displayName ?? ''}`) ? 'quarterly' : null)
    || ((isGst ? selectedClient?.gstReturnFrequency : selectedClient?.recurring?.[recurringService?.id ?? '']?.frequency) === 'quarterly' ? 'quarterly' : 'monthly');
  const kindLabel = isGst ? 'GST return' : (recurringService?.label ?? '');
  const [today] = useState(() => indiaDate());
  const periodChoices = useMemo(
    () => (isGstService ? periodOptions(gstFrequency, today) as { key: string; title: string; label: string }[] : []),
    [isGstService, gstFrequency, today],
  );
  // A choice made for one frequency is dropped when it no longer applies.
  const startPeriod = periodChoices.some((p) => p.key === gstStartPeriod) ? gstStartPeriod : '';

  const create = useMutation({
    mutationFn: () => {
      const svc = services.find((s) => s.key === serviceKey)!;
      return assignServiceToClient({
        clientUid, serviceKey: svc.key, serviceName: svc.displayName,
        organisation: organisation.trim(),
        ...(parseCcEmails(ccEmails).length ? { ccEmails: parseCcEmails(ccEmails) } : {}), // #149
        paymentStatus,
        ...(professionalUid ? { professionalUid } : {}),
        ...(recurrence ? { recurrence } : {}), // #167
        // LT #385: the first choice is the period being filed now — the usual single matter.
        ...(isGstService && startPeriod && startPeriod !== periodChoices[0]?.key ? { gstStartPeriod: startPeriod } : {}),
        ...(showAmounts ? {
          totalCost: Number(totalCost) || undefined,
          amountReceived: Number(amountReceived) || 0,
          paymentMode: paymentMode || undefined,
          paymentDescription: paymentDescription.trim() || undefined, // #147
        } : {}),
      });
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      // LT #385: several matters at once — say how many, and any period left out.
      if (created?.created && created.created.length) {
        const n = created.created.length;
        toast.success(`${n} ${kindLabel} matter${n === 1 ? '' : 's'} created: ${created.created[0].period} to ${created.created[n - 1].period}.`
          + (created.skipped?.length ? ` Already existed: ${created.skipped.join(', ')}.` : ''));
        if (created.message) toast.error(created.message);
      }
      onClose();
      // #211: open what was just created. The dialog used to close and leave the
      // user on the list, hunting for the new row — when the very next thing
      // anyone does is work on it (approve it, record the fee, assign it). A
      // push, so Back returns to the page the dialog was opened from.
      if (created?.id) navigate(`/tasks/${created.id}`);
    },
    onError: (err: Error) => setError(err.message || 'Failed to create matter.'),
  });

  function handleSubmit() {
    setError('');
    if (!clientUid) { setError('Please select a client.'); return; }
    if (!organisation.trim()) { setError('Please enter the organisation name for this matter.'); return; }
    if (!serviceKey) { setError('Please select a service.'); return; }
    // #149: catch a mistyped CC address before the request round-trips.
    const ccError = validateCcEmails(parseCcEmails(ccEmails));
    if (ccError) { setError(ccError); return; }
    if (showAmounts && !(Number(amountReceived) >= 0 && amountReceived !== '')) {
      setError('Enter the amount received.'); return;
    }
    // #117: "Full payment" must actually be full — block it while a balance is due.
    if (paymentStatus === 'fully_paid' && Number(totalCost) > 0
        && (Number(amountReceived) || 0) < Number(totalCost)) {
      setError('Payment Status cannot be set to "Full Payment" because an outstanding balance exists. '
        + 'Please either receive the full amount or change the Payment Status to "Part Payment".');
      return;
    }
    create.mutate();
  }



  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="card w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-b-none sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-hairline sticky top-0 bg-surface">
          <h2 className="text-base font-semibold text-ink">Create Matter</h2>
          <button onClick={onClose} className="text-ink-faint hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {error && (
            <div className="flex items-start gap-2.5 p-3 bg-red-50 border border-red-100 rounded-xl">
              <AlertCircle className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          {/* Client picker */}
          <div>
            <label className="block text-sm font-medium text-ink-soft mb-1.5">
              Client <span className="text-ink-faint font-normal">or Professional</span>
            </label>
            {selectedClient ? (
              <div className="flex items-center justify-between gap-2 input-field">
                <span className="truncate text-sm">
                  {displayName(selectedClient)}
                  {/* #179: keep the badge after selection — otherwise the form
                      gives no hint that this matter is under a professional. */}
                  {selectedClient.role === 'professional' && (
                    <span className="ml-2 badge bg-violet-50 text-violet-700">Professional</span>
                  )}
                </span>
                <button
                  className="text-xs text-brand-600 hover:underline shrink-0"
                  onClick={() => { setClientUid(''); setClientSearch(''); }}
                >
                  Change
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-faint" />
                  <input
                    type="text"
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    placeholder="Search clients or professionals by name or email…"
                    className="input-field pl-9 w-full"
                    autoFocus
                  />
                </div>
                <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-hairline divide-y divide-hairline">
                  {usersLoading ? (
                    <p className="text-sm text-ink-faint p-3">Loading…</p>
                  ) : filteredClients.length === 0 ? (
                    <p className="text-sm text-ink-faint p-3">No matching client or professional.</p>
                  ) : (
                    filteredClients.slice(0, 50).map((c) => (
                      <button
                        key={c.uid}
                        onClick={() => setClientUid(c.uid)}
                        className="w-full text-left px-3 py-2 hover:bg-surface-card transition-colors"
                      >
                        <p className="text-sm text-ink truncate">
                          {displayName(c)}
                          {/* #179: a professional in the client picker is the
                              exception, so it is labelled — an unlabelled name
                              here would read as a client. */}
                          {c.role === 'professional' && (
                            <span className="ml-2 badge bg-violet-50 text-violet-700">Professional</span>
                          )}
                        </p>
                        {c.email && <p className="text-xs text-ink-faint truncate">{c.email}</p>}
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </div>

          {/* #104: organisation for THIS matter (required). Prefilled from the
              client's profile, editable — a client can have several orgs. */}
          <div>
            <label className="block text-sm font-medium text-ink-soft mb-1.5">
              Organisation <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={organisation}
              onChange={(e) => { setOrganisation(e.target.value); setOrgEdited(true); }}
              placeholder="e.g. ABC Technologies Private Limited"
              className="input-field w-full"
              aria-label="Organisation name"
            />
            <p className="text-xs text-ink-faint mt-1">Used in this matter's email subjects. Prefilled from the client — edit if this matter is for a different organisation.</p>
          </div>

          {/* #149: additional recipients for this matter. The client's own address
              stays the To; these are CC'd on every automated email. */}
          <div>
            <label className="block text-sm font-medium text-ink-soft mb-1.5">
              Additional client email addresses
            </label>
            <input
              type="text"
              value={ccEmails}
              onChange={(e) => setCcEmails(e.target.value)}
              placeholder="accounts@abc.com, cfo@abc.com"
              className="input-field w-full"
              aria-label="Additional client email addresses"
            />
            <p className="text-xs text-ink-faint mt-1">
              Comma-separated. The client&apos;s own address is the main recipient; these are
              copied (CC) on every email for this matter. Editable later.
            </p>
          </div>

          {/* Service picker */}
          <div>
            <label htmlFor="create-matter-service" className="block text-sm font-medium text-ink-soft mb-1.5">Service</label>
            {services.length === 0 ? (
              <p className="text-sm text-ink-muted">No services with a configured workflow are available yet.</p>
            ) : (
              <select
                id="create-matter-service"
                value={serviceKey}
                onChange={(e) => setServiceKey(e.target.value)}
                className="input-field w-full"
              >
                <option value="">Select a service…</option>
                {services.map((s) => (
                  <option key={s.key} value={s.key}>{s.displayName}</option>
                ))}
              </select>
            )}
          </div>

          {/* Professional (#85) — also grants a `professional` account view-only
              access to this matter (#168). */}
          <div>
            <label className="block text-sm font-medium text-ink-soft mb-1.5">
              Professional <span className="text-ink-faint font-normal">(optional)</span>
            </label>
            <select
              aria-label="Professional"
              value={professionalUid}
              onChange={(e) => setProfessionalUid(e.target.value)}
              className="input-field w-full"
            >
              <option value="">— None —</option>
              {staff.map((u) => (
                <option key={u.uid} value={u.uid}>{displayName(u)}</option>
              ))}
            </select>
          </div>

          {/* #167: recurring services (e.g. GST returns). Nothing is created
              automatically — this schedules a REMINDER to duplicate the matter. */}
          <div>
            <label className="block text-sm font-medium text-ink-soft mb-1.5">
              Repeats <span className="text-ink-faint font-normal">(optional)</span>
            </label>
            <select
              aria-label="Repeats"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as '' | 'monthly' | 'quarterly')}
              className="input-field w-full"
            >
              <option value="">Does not repeat</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
            </select>
            {recurrence && !isGstService && (
              <p className="mt-1 text-xs text-ink-faint">
                You&apos;ll be reminded when the next one is due and can create it in one click. Stops after a year.
              </p>
            )}
            {recurrence && isGstService && (
              <p className="mt-1 text-xs text-ink-faint">
                From next {gstFrequency === 'quarterly' ? 'quarter' : 'month'}, this client&apos;s {kindLabel} matter is created automatically on the 1st,
                and the client is emailed for the data. Stop it any time from the matter.
              </p>
            )}
          </div>

          {/* LT #385: GST returns for earlier periods — one matter per period up to now. */}
          {isGstService && periodChoices.length > 0 && (
            <div>
              <label htmlFor="gst-start-period" className="block text-sm font-medium text-ink-soft mb-1.5">
                Starting {gstFrequency === 'quarterly' ? 'quarter' : 'month'}
              </label>
              <select
                id="gst-start-period"
                value={startPeriod || periodChoices[0].key}
                onChange={(e) => setGstStartPeriod(e.target.value)}
                className="input-field w-full"
              >
                {periodChoices.map((p, i) => (
                  <option key={p.key} value={p.key}>{p.label}{i === 0 ? ' (current)' : ''}</option>
                ))}
              </select>
              {startPeriod && startPeriod !== periodChoices[0].key && (
                <p className="mt-1 text-xs text-ink-faint" data-testid="gst-period-count">
                  {(() => {
                    const n = periodChoices.findIndex((p) => p.key === startPeriod) + 1;
                    return `${n} matters will be created, one for each ${gstFrequency === 'quarterly' ? 'quarter' : 'month'} from `
                      + `${periodChoices[n - 1].title} to ${periodChoices[0].title}. Periods the client already has a matter for are skipped. `
                      + 'Only the first needs approval; the payment above applies to the first.';
                  })()}
                </p>
              )}
            </div>
          )}

          {/* Payment (#51) */}
          <div>
            <label className="block text-sm font-medium text-ink-soft mb-1.5">Payment status</label>
            <select
              aria-label="Payment status"
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as typeof paymentStatus)}
              className="input-field w-full"
            >
              <option value="not_paid">No Payment</option>
              <option value="part_paid">Part Payment</option>
              <option value="fully_paid">Full Payment</option>
            </select>

            {showAmounts && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="text-sm">
                  <span className="block text-ink-muted mb-1">Total Cost of Work</span>
                  <input type="number" min={0} value={totalCost} onChange={(e) => setTotalCost(e.target.value)} className="input-field w-full" placeholder="0" />
                </label>
                <label className="text-sm">
                  <span className="block text-ink-muted mb-1">Amount Received</span>
                  <input type="number" min={0} value={amountReceived} onChange={(e) => setAmountReceived(e.target.value)} className="input-field w-full" placeholder="0" />
                </label>
                {/* #145: a dropdown (not free text), matching the Payments tab
                    editor — both render the shared PAYMENT_MODES list. */}
                <label className="text-sm">
                  <span className="block text-ink-muted mb-1">Mode of Payment</span>
                  <select
                    aria-label="Mode of Payment"
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="input-field w-full"
                  >
                    <option value="">Select mode…</option>
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  <span className="block text-ink-muted mb-1">Amount Due</span>
                  <input type="text" readOnly value={amountDue} className="input-field w-full bg-surface-card text-ink-muted" />
                </label>
                {/* #147: optional free-text note for how the payment arrived —
                    useful when one payment is split across several modes
                    (e.g. "₹1,000 via UPI and ₹500 in Cash"). */}
                <label className="text-sm col-span-2">
                  <span className="block text-ink-muted mb-1">
                    Payment Description <span className="text-ink-faint font-normal">(optional)</span>
                  </span>
                  <textarea
                    aria-label="Payment Description"
                    value={paymentDescription}
                    onChange={(e) => setPaymentDescription(e.target.value)}
                    rows={3}
                    maxLength={1000}
                    className="input-field w-full resize-y"
                    placeholder="e.g. Received ₹1,000 via UPI and ₹500 in Cash."
                  />
                </label>
              </div>
            )}

            {paymentStatus === 'not_paid' && (
              <div className="mt-3 flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-100 rounded-xl">
                <AlertCircle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                <p className="text-sm text-amber-700">
                  With <strong>No Payment</strong>, the matter is sent to the <strong>Admin Approval</strong> box —
                  it is created only after an admin approves/overrides.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 p-5 border-t border-hairline sticky bottom-0 bg-surface">
          <button onClick={onClose} className="btn-ghost">Cancel</button>
          <button
            onClick={handleSubmit}
            disabled={create.isPending || !clientUid || !serviceKey}
            className="btn-primary inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {create.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {create.isPending ? 'Creating…' : 'Create Matter'}
          </button>
        </div>
      </div>
    </div>
  );
}
