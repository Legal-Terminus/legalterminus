import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Repeat } from 'lucide-react';
import CollapsibleSection from '../common/CollapsibleSection';
import { useToast } from '../common/toastContext';
import { useAuthStore } from '../../store/authStore';
import {
  getRecurringServices, saveServiceRecurring, type CatalogService, type ServiceRecurring,
} from '../../api/services';
import { getStatutoryCalendar } from '../../api/settings';
import type { WorkflowStepDef } from '../../api/workflowDefinitions';
import { isSyntheticFinalStep } from '@shared/workflows/definitionSchema.js';

type Frequency = ServiceRecurring['frequency'] | '';

/**
 * LT #398–#403 — "Repeats": make a service open one matter per period for the
 * clients who opt in (on the 1st after each month or quarter ends), email them
 * for the data, and remind them if it has not come. Five settings, nothing
 * else; the two emails are edited under Settings → Email templates. GST return
 * services repeat by each client's GST setting and are shown, not edited, here.
 */
export default function RepeatsCard({ service, steps }: { service: CatalogService; steps: WorkflowStepDef[] }) {
  const role = useAuthStore((s) => s.role);
  const canEdit = role === 'admin';
  const toast = useToast();
  const queryClient = useQueryClient();

  const { data: recurring = [] } = useQuery({
    queryKey: ['recurring-services'],
    queryFn: getRecurringServices,
    staleTime: 60 * 1000,
  });
  const isGst = recurring.some((r) => r.id === 'gst' && r.serviceKeys.includes(service.key));

  const { data: calendar } = useQuery({
    queryKey: ['statutory-calendar'],
    queryFn: () => getStatutoryCalendar(),
    enabled: canEdit && !isGst,
    staleTime: 5 * 60 * 1000,
  });

  const saved = service.recurring ?? null;
  const [frequency, setFrequency] = useState<Frequency>(saved?.frequency ?? '');
  const [filingStep, setFilingStep] = useState<string>(saved?.filingStep ? String(saved.filingStep) : '');
  const [dueKey, setDueKey] = useState<string>(saved?.dueKeys?.[0] ?? '');
  const [reminderDay, setReminderDay] = useState<string>(saved?.reminderDay ? String(saved.reminderDay) : '');
  // The parent remounts this card (its `key`) when the saved setting changes.

  const dayNumber = reminderDay ? Number(reminderDay) : null;
  const dayInvalid = dayNumber != null && (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 28);

  const save = useMutation({
    mutationFn: () => saveServiceRecurring(service.categoryId, service.key, isGst ? { frequency: null, reminderDay: dayNumber } : frequency ? {
      frequency,
      filingStep: filingStep ? Number(filingStep) : null,
      reminderDay: dayNumber,
      dueKeys: dueKey ? [dueKey] : [],
    } : { frequency: null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['service-catalog'] });
      queryClient.invalidateQueries({ queryKey: ['recurring-services'] });
      toast.success(isGst ? 'Saved.' : frequency ? 'Saved. Clients you switch on will get a matter each period.' : 'This service no longer repeats.');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not save.'),
  });

  // LT #400: a service's authored last task ("Filing of TDS Return") is often a
  // `final` step and takes the filing date like any other; only the generated
  // "Completed" / "Done" marker, which nobody works, is left out.
  const workSteps = steps.filter((s) => !isSyntheticFinalStep(s));
  const summary = isGst
    ? `GST returns: by each client's GST setting${saved?.reminderDay ? `, reminder on day ${saved.reminderDay}` : ''}`
    : saved?.frequency ? `Repeats ${saved.frequency === 'client' ? 'monthly or quarterly (per client)' : saved.frequency}` : 'Does not repeat';

  return (
    <CollapsibleSection id="svc-repeats" title={<span className="inline-flex items-center gap-2"><Repeat className="w-4 h-4" /> Repeats</span>} hint={summary} defaultOpen={!!saved || isGst}>
      {isGst ? (
        <div className="space-y-4">
          <p className="text-sm text-ink-soft" data-testid="repeats-gst">
            A GST return matter is opened on the 1st after each month or quarter for every client whose GST return filing is set to
            Monthly or Quarterly (client profile), and the client is emailed for the data.
          </p>
          <label className="block text-sm sm:max-w-xs">
            <span className="font-medium text-ink-soft">Remind the client on day</span>
            <input
              aria-label="Remind the client on day" inputMode="numeric" value={reminderDay} disabled={!canEdit}
              onChange={(e) => setReminderDay(e.target.value.replace(/[^0-9]/g, '').slice(0, 2))}
              placeholder="No reminder" className="input-field mt-1 w-full min-h-11"
            />
            <span className={`mt-1 block text-xs ${dayInvalid ? 'text-red-600' : 'text-ink-faint'}`}>
              {dayInvalid ? 'Enter a day from 1 to 28.' : 'Of the month the matter opens, if the client\'s data has still not come. Leave empty for no reminder.'}
            </span>
          </label>
          <p className="text-sm">
            <Link to="/settings/email-templates" className="font-medium text-brand-700 hover:underline">Edit the emails</Link>
            <span className="text-ink-faint"> — the GST data request and the reminder.</span>
          </p>
          {canEdit && (
            <button type="button" onClick={() => save.mutate()} disabled={save.isPending || dayInvalid} className="btn-primary inline-flex min-h-11 items-center gap-2">
              {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-ink-soft">
            For each client you switch on, a matter of this service is opened on the 1st after each month or quarter ends, and the client is
            emailed for that period&apos;s data. Switch a client on from their profile, or with &quot;Repeats&quot; when creating their matter.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium text-ink-soft">Repeats</span>
              <select aria-label="Repeats" value={frequency} disabled={!canEdit} onChange={(e) => setFrequency(e.target.value as Frequency)} className="input-field mt-1 w-full min-h-11">
                <option value="">Does not repeat</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="client">Monthly or quarterly (chosen per client)</option>
              </select>
            </label>
            {frequency && (
              <>
                <label className="block text-sm">
                  <span className="font-medium text-ink-soft">Filing date recorded at</span>
                  <select aria-label="Filing date recorded at" value={filingStep} disabled={!canEdit} onChange={(e) => setFilingStep(e.target.value)} className="input-field mt-1 w-full min-h-11">
                    <option value="">No filing date</option>
                    {workSteps.map((s) => <option key={s.stepNumber} value={s.stepNumber}>{s.title}</option>)}
                  </select>
                  <span className="mt-1 block text-xs text-ink-faint">This task cannot be completed until its filing date is entered.</span>
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-ink-soft">Due date</span>
                  <select aria-label="Due date" value={dueKey} disabled={!canEdit} onChange={(e) => setDueKey(e.target.value)} className="input-field mt-1 w-full min-h-11">
                    <option value="">None</option>
                    {(calendar?.rows ?? []).map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                    {dueKey && !(calendar?.rows ?? []).some((r) => r.key === dueKey) && <option value={dueKey}>{dueKey}</option>}
                  </select>
                  <span className="mt-1 block text-xs text-ink-faint">Quoted in the email as the last date, from the statutory calendar.</span>
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-ink-soft">Remind the client on day</span>
                  <input
                    aria-label="Remind the client on day" inputMode="numeric" value={reminderDay} disabled={!canEdit}
                    onChange={(e) => setReminderDay(e.target.value.replace(/[^0-9]/g, '').slice(0, 2))}
                    placeholder="No reminder" className="input-field mt-1 w-full min-h-11"
                  />
                  <span className={`mt-1 block text-xs ${dayInvalid ? 'text-red-600' : 'text-ink-faint'}`}>
                    {dayInvalid ? 'Enter a day from 1 to 28.' : 'Of the month the matter opens, if the client\'s data has still not come. Leave empty for no reminder.'}
                  </span>
                </label>
              </>
            )}
          </div>
          {frequency && (
            <p className="text-sm">
              <Link to="/settings/email-templates" className="font-medium text-brand-700 hover:underline">Edit the emails</Link>
              <span className="text-ink-faint"> — the data request and the reminder for this service.</span>
            </p>
          )}
          {canEdit && (
            <button type="button" onClick={() => save.mutate()} disabled={save.isPending || dayInvalid} className="btn-primary inline-flex min-h-11 items-center gap-2">
              {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save
            </button>
          )}
        </div>
      )}
    </CollapsibleSection>
  );
}
