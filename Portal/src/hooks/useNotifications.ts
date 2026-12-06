import { useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getNotifications, getUnreadCount, markRead, markAllRead } from '../api/notifications';

// #431: the bell is on every page, so it polls only the unread COUNT (1 read on the
// server), every 2 minutes. The list itself (the newest 50) is fetched when the
// dropdown or the Notifications page is open, and again when the count moves.
const UNREAD_KEY = ['notifications', 'unread-count'] as const;
const LIST_KEY = ['notifications', 'list'] as const;

export function useUnreadCount() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: UNREAD_KEY,
    queryFn: getUnreadCount,
    refetchInterval: 120_000,
    staleTime: 30_000,
  });
  const count = query.data?.count ?? 0;
  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (prev.current !== null && prev.current !== count) {
      void qc.invalidateQueries({ queryKey: LIST_KEY });
    }
    prev.current = count;
  }, [count, qc]);
  return count;
}

export function useNotifications() {
  const qc = useQueryClient();
  const unreadCount = useUnreadCount();

  const query = useQuery({
    queryKey: LIST_KEY,
    queryFn: getNotifications,
    staleTime: 30_000,
  });

  // Invalidate both the list and the count (the shared prefix).
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] });
  const markReadMutation = useMutation({ mutationFn: markRead, onSuccess: refresh });
  const markAllReadMutation = useMutation({ mutationFn: markAllRead, onSuccess: refresh });

  return { ...query, unreadCount, markRead: markReadMutation.mutate, markAllRead: markAllReadMutation.mutate };
}
