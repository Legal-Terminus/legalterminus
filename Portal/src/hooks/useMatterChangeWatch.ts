import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getTaskVersion, type TaskVersion } from '../api/tasks';

/** How often the matter page asks the server whether anything changed. */
export const MATTER_VERSION_POLL_MS = 30_000;
/** Safety net: the full reloads still run this often even if no change is seen. */
export const MATTER_FULL_RELOAD_MS = 5 * 60_000;

/**
 * #431: the matter page used to reload the matter and its history every 10 s,
 * documents every 20 s and the chat every 10 s, whether or not anything changed.
 * It now asks GET /api/tasks/:id/version (about 5 reads) every 30 s and reloads
 * only the part whose fingerprint moved. Someone else's change shows within 30 s;
 * the viewer's own changes still show at once (their mutations invalidate).
 */
export function useMatterChangeWatch(taskId: string | undefined) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['task-version', taskId],
    queryFn: () => getTaskVersion(taskId!),
    enabled: !!taskId,
    refetchInterval: MATTER_VERSION_POLL_MS,
    staleTime: 0,
  });

  const prev = useRef<{ taskId?: string; v: TaskVersion } | null>(null);
  useEffect(() => {
    if (!data || !taskId) return;
    const before = prev.current?.taskId === taskId ? prev.current.v : null;
    prev.current = { taskId, v: data };
    if (!before) return; // first answer: nothing to compare with
    const reload = (key: unknown[]) => void qc.invalidateQueries({ queryKey: key });
    if (before.matter !== data.matter) {
      reload(['task', taskId]);
      // A step change can also finalise or reveal documents.
      reload(['task-documents', taskId]);
      reload(['documents', taskId]);
    }
    if (before.events !== data.events) reload(['task-events', taskId]);
    if (before.documents !== data.documents) {
      reload(['task-documents', taskId]);
      reload(['documents', taskId]);
    }
    if (before.messages !== data.messages) reload(['messages', taskId]);
  }, [data, taskId, qc]);
}
