import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { saveRecordedValues } from '../../api/tasks';
import { useToast } from '../common/toastContext';
import type { RecordField } from '../../api/workflowDefinitions';

/**
 * Story 48.9 (LT #398, 12 Dec) — the values staff record on the current task
 * (filing dates, PR / acknowledgement numbers), from the service's workflow.
 * Staff-only: the client never receives them. A required value must be saved
 * before the task can be completed (the server refuses too).
 */
export default function StepRecordedValues({ taskId, stepNumber, fields, values, canEdit }: {
  taskId: string;
  stepNumber: number;
  fields: RecordField[];
  values: Record<string, string>;
  canEdit: boolean;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, values[f.key] ?? ''])));
  const changed = fields.some((f) => (draft[f.key] ?? '') !== (values[f.key] ?? ''));

  const save = useMutation({
    mutationFn: () => saveRecordedValues(taskId, stepNumber, Object.fromEntries(
      fields.filter((f) => (draft[f.key] ?? '') !== (values[f.key] ?? '')).map((f) => [f.key, draft[f.key]?.trim() || null]),
    )),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task', taskId] });
      queryClient.invalidateQueries({ queryKey: ['task-events', taskId] });
      toast.success('Saved.');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not save.'),
  });

  return (
    <div className="mt-3 rounded-lg border border-hairline p-3" data-testid="step-recorded-values">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Values to record</p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <label key={f.key} className="block text-sm">
            <span className="font-medium text-ink-soft">{f.label}{f.required ? ' *' : ''}</span>
            <input
              type={f.type === 'date' ? 'date' : 'text'} aria-label={f.label} value={draft[f.key] ?? ''} disabled={!canEdit}
              maxLength={100} onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
              className="input-field mt-1 w-full min-h-11"
            />
          </label>
        ))}
      </div>
      {canEdit && (
        <button
          type="button" onClick={() => save.mutate()} disabled={!changed || save.isPending}
          className="btn-secondary mt-3 inline-flex min-h-11 items-center gap-2"
        >
          {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Save values
        </button>
      )}
    </div>
  );
}
