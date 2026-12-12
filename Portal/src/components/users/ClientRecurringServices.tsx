import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { getRecurringServices } from '../../api/services';
import { setClientRecurring, type PortalUser } from '../../api/users';
import { useToast } from '../common/toastContext';

/**
 * LT #398–#402 — the client's recurring services other than GST (GST keeps its
 * own field above). One row per service the firm has set to repeat: off, or
 * monthly / quarterly (a service with a fixed frequency is just on or off).
 * Each change is saved at once and starts from the next 1st.
 */
export default function ClientRecurringServices({ client }: { client: Pick<PortalUser, 'recurring'> & { uid: string } }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: services = [] } = useQuery({ queryKey: ['recurring-services'], queryFn: getRecurringServices, staleTime: 60 * 1000 });
  const others = services.filter((s) => s.id !== 'gst');
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(
    Object.entries(client.recurring ?? {}).map(([k, v]) => [k, v?.active === false ? '' : (v?.frequency ?? '')]),
  ));
  const change = useMutation({
    mutationFn: ({ key, value }: { key: string; value: string }) =>
      setClientRecurring(client.uid, key, value ? (value as 'monthly' | 'quarterly') : null),
    onSuccess: (r, { key, value }) => {
      setValues((v) => ({ ...v, [key]: r.schedule?.frequency ?? '' }));
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      const label = others.find((s) => s.id === key)?.label ?? key;
      toast.success(value ? `${label}: a matter will be opened each period from the next 1st.` : `${label}: no more matters will be opened automatically.`);
    },
    onError: (e: Error) => toast.error(e.message || 'Could not change the schedule.'),
  });
  if (!others.length) return null;

  return (
    <div className="sm:col-span-2" data-testid="client-recurring-services">
      <p className="input-label">Other recurring services</p>
      <ul className="space-y-2">
        {others.map((s) => {
          const value = values[s.id] ?? '';
          const busy = change.isPending && change.variables?.key === s.id;
          return (
            <li key={s.id} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <label htmlFor={`recurring-${s.id}`} className="text-sm text-ink">{s.label}</label>
              <span className="inline-flex items-center gap-2">
                {busy && <Loader2 className="w-4 h-4 animate-spin text-ink-faint" />}
                <select
                  id={`recurring-${s.id}`} value={value} disabled={busy}
                  onChange={(e) => change.mutate({ key: s.id, value: e.target.value })}
                  className="input-field min-h-11 sm:w-56"
                >
                  <option value="">Not filed by us</option>
                  {s.frequency === 'client' ? (
                    <>
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                    </>
                  ) : (
                    <option value={s.frequency}>{s.frequency === 'quarterly' ? 'Quarterly' : 'Monthly'}</option>
                  )}
                </select>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-gray-400 mt-1">A matter is opened on the 1st after each month or quarter, and the client is emailed for the data.</p>
    </div>
  );
}
