import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Repeat } from 'lucide-react';
import { setGstAutoCreation } from '../../api/tasks';
import { useConfirm } from '../common/confirmContext';
import { useToast } from '../common/toastContext';

/**
 * LT #386 — on a GST return matter (admin / manager): whether the client's
 * future GST return matters are created automatically, with Stop / Resume.
 * The setting is the client's (one schedule per client); matters already
 * created are never touched.
 */
export default function GstAutoCreation({ taskId, value, frequency }: {
  taskId: string;
  value: 'monthly' | 'quarterly' | null;
  frequency: 'monthly' | 'quarterly';
}) {
  const confirm = useConfirm();
  const toast = useToast();
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (on: boolean) => setGstAutoCreation(taskId, on),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ['task', taskId] });
      queryClient.invalidateQueries({ queryKey: ['task-events', taskId] });
      toast.success(r.gstAutoCreation
        ? `Future ${r.gstAutoCreation} GST return matters will be created automatically.`
        : 'Automatic creation stopped. Existing matters are unchanged.');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not change automatic creation.'),
  });

  const stop = async () => {
    const ok = await confirm({
      title: 'Stop automatic creation?',
      message: 'No more GST return matters will be created automatically for this client. Matters already created, and their records, stay as they are. You can resume it from any of the client\'s GST return matters.',
      confirmLabel: 'Stop auto-creation',
    });
    if (ok) change.mutate(false);
  };

  return (
    <span className="inline-flex items-center gap-1.5 text-xs" data-testid="gst-auto-creation">
      <span className={`${value ? 'badge-gray' : 'badge-amber'} inline-flex items-center gap-1`}>
        <Repeat className="w-3 h-3" />
        {value ? `Auto-creation: ${value === 'quarterly' ? 'Quarterly' : 'Monthly'}` : 'Auto-creation stopped'}
      </span>
      <button
        type="button"
        onClick={() => (value ? stop() : change.mutate(true))}
        disabled={change.isPending}
        className="inline-flex items-center gap-1 min-h-11 px-2 font-medium text-brand-700 hover:underline disabled:opacity-50"
      >
        {change.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
        {value ? 'Stop auto-creation' : `Resume (${frequency === 'quarterly' ? 'quarterly' : 'monthly'})`}
      </button>
    </span>
  );
}
