import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, Repeat, Trash2 } from 'lucide-react';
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
/** A filing-date row being edited: the task (as the select's value) and its name. */
type TagDraft = { step: string; label: string };
const MAX_TAGS = 6;

/** The saved tags; an older single `filingStep` reads as one tag named "Filing". */
function savedTags(r: ServiceRecurring | null): TagDraft[] {
  if (r?.filingSteps?.length) return r.filingSteps.map((t) => ({ step: String(t.step), label: t.label }));
  return r?.filingStep ? [{ step: String(r.filingStep), label: 'Filing' }] : [];
}

type ReminderMode = '' | 'day' | 'after';

/**
 * LT #403 (12 Dec) — when the client is reminded: on a day of the month the
 * matter opens, or a number of days after it opens. Either way, only while the
 * client's data has not come.
 */
function ReminderField({ mode, n, invalid, disabled, onMode, onN }: {
  mode: ReminderMode; n: string; invalid: boolean; disabled: boolean;
  onMode: (m: ReminderMode) => void; onN: (v: string) => void;
}) {
  return (
    <fieldset className="block text-sm sm:col-span-2" data-testid="repeats-reminder">
      <legend className="font-medium text-ink-soft">Remind the client</legend>
      <div className="mt-1 flex flex-col gap-2 sm:flex-row">
        <select aria-label="Remind the client" value={mode} disabled={disabled} onChange={(e) => onMode(e.target.value as ReminderMode)} className="input-field w-full min-h-11 sm:w-72">
          <option value="">No reminder</option>
          <option value="after">Days after the matter opens</option>
          <option value="day">On a day of the month</option>
        </select>
        {mode && (
          <input
            aria-label={mode === 'after' ? 'Days after the matter opens' : 'Remind the client on day'} inputMode="numeric" value={n} disabled={disabled}
            onChange={(e) => onN(e.target.value.replace(/[^0-9]/g, '').slice(0, 2))}
            placeholder={mode === 'after' ? 'Days' : 'Day'} className="input-field w-full min-h-11 sm:w-28"
          />
        )}
      </div>
      <span className={`mt-1 block text-xs ${invalid ? 'text-red-600' : 'text-ink-faint'}`}>
        {invalid ? 'Enter a number from 1 to 28.'
          : mode === 'after' ? 'Counted from the day the matter opens (opened on the 1st + 5 days = the 6th), if the client\'s data has still not come.'
            : mode === 'day' ? 'Of the month the matter opens, if the client\'s data has still not come.'
              : 'The client is not reminded.'}
      </span>
    </fieldset>
  );
}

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
  // LT #400 (8 Dec): one or more tasks that take a filing date, each with its own name.
  const [tags, setTags] = useState<TagDraft[]>(() => savedTags(saved));
  const [dueKey, setDueKey] = useState<string>(saved?.dueKeys?.[0] ?? '');
  // LT #403 (12 Dec): a day of the month, or days after the matter opens.
  const [reminderMode, setReminderMode] = useState<ReminderMode>(saved?.reminderAfterDays ? 'after' : saved?.reminderDay ? 'day' : '');
  const [reminderN, setReminderN] = useState<string>(String(saved?.reminderAfterDays ?? saved?.reminderDay ?? ''));
  // The parent remounts this card (its `key`) when the saved setting changes.

  const reminderNumber = reminderMode && reminderN ? Number(reminderN) : null;
  const dayInvalid = !!reminderMode && (reminderNumber == null || !Number.isInteger(reminderNumber) || reminderNumber < 1 || reminderNumber > 28);
  const reminder = {
    reminderDay: reminderMode === 'day' ? reminderNumber : null,
    reminderAfterDays: reminderMode === 'after' ? reminderNumber : null,
  };
  const reminderField = (
    <ReminderField
      mode={reminderMode} n={reminderN} invalid={dayInvalid} disabled={!canEdit}
      onMode={setReminderMode} onN={setReminderN}
    />
  );

  const save = useMutation({
    mutationFn: () => saveServiceRecurring(service.categoryId, service.key, isGst ? { frequency: null, ...reminder } : frequency ? {
      frequency,
      filingSteps: tags.filter((t) => t.step).map((t) => ({ step: Number(t.step), label: t.label.trim() || 'Filing' })),
      ...reminder,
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
    ? `GST returns: by each client's GST setting${saved?.reminderAfterDays ? `, reminder ${saved.reminderAfterDays} days after opening` : saved?.reminderDay ? `, reminder on day ${saved.reminderDay}` : ''}`
    : saved?.frequency ? `Repeats ${saved.frequency === 'client' ? 'monthly or quarterly (per client)' : saved.frequency}` : 'Does not repeat';

  return (
    <CollapsibleSection id="svc-repeats" title={<span className="inline-flex items-center gap-2"><Repeat className="w-4 h-4" /> Repeats</span>} hint={summary} defaultOpen={!!saved || isGst}>
      {isGst ? (
        <div className="space-y-4">
          <p className="text-sm text-ink-soft" data-testid="repeats-gst">
            A GST return matter is opened on the 1st after each month or quarter for every client whose GST return filing is set to
            Monthly or Quarterly (client profile), and the client is emailed for the data.
          </p>
          {reminderField}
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
                <fieldset className="sm:col-span-2 space-y-2" data-testid="repeats-filing-dates">
                  <legend className="text-sm font-medium text-ink-soft">Filing dates</legend>
                  <p className="text-xs text-ink-faint">
                    Each task listed cannot be completed until its date is entered. The name is shown on the matter, e.g. &quot;Challan filed on&quot;.
                  </p>
                  {tags.length === 0 && <p className="text-sm text-ink-muted">No filing date.</p>}
                  {tags.map((t, i) => {
                    const usedElsewhere = new Set(tags.filter((_, j) => j !== i).map((x) => x.step));
                    return (
                      <div key={i} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <select
                          aria-label={`Filing date ${i + 1} task`} value={t.step} disabled={!canEdit}
                          onChange={(e) => setTags(tags.map((x, j) => (j === i ? { ...x, step: e.target.value } : x)))}
                          className="input-field w-full min-h-11 sm:flex-1"
                        >
                          <option value="">Choose a task</option>
                          {workSteps.filter((st) => !usedElsewhere.has(String(st.stepNumber))).map((st) => (
                            <option key={st.stepNumber} value={st.stepNumber}>{st.title}</option>
                          ))}
                        </select>
                        <input
                          aria-label={`Filing date ${i + 1} name`} value={t.label} disabled={!canEdit} maxLength={40}
                          onChange={(e) => setTags(tags.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                          placeholder="Name, e.g. Challan" className="input-field w-full min-h-11 sm:w-48"
                        />
                        {canEdit && (
                          <button
                            type="button" aria-label={`Remove filing date ${i + 1}`} title="Remove"
                            onClick={() => setTags(tags.filter((_, j) => j !== i))}
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-faint hover:bg-surface-soft hover:text-ink"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {canEdit && tags.length < Math.min(MAX_TAGS, workSteps.length) && (
                    <button type="button" onClick={() => setTags([...tags, { step: '', label: '' }])} className="btn-secondary inline-flex min-h-11 items-center gap-2">
                      <Plus className="w-4 h-4" aria-hidden="true" /> Add a filing date
                    </button>
                  )}
                </fieldset>
                <label className="block text-sm">
                  <span className="font-medium text-ink-soft">Due date</span>
                  <select aria-label="Due date" value={dueKey} disabled={!canEdit} onChange={(e) => setDueKey(e.target.value)} className="input-field mt-1 w-full min-h-11">
                    <option value="">None</option>
                    {(calendar?.rows ?? []).map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                    {dueKey && !(calendar?.rows ?? []).some((r) => r.key === dueKey) && <option value={dueKey}>{dueKey}</option>}
                  </select>
                  <span className="mt-1 block text-xs text-ink-faint">Quoted in the email as the last date, from the statutory calendar.</span>
                </label>
                {reminderField}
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
