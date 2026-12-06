import { useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { getNotifications, getUnreadCount, markRead, markAllRead } from '../api/notifications';
import type { Notification } from '../types/notification';

// #431: the bell is on every page, so it polls only the unread COUNT (1 read on the
// server), every 2 minutes. The list (the newest 50) is fetched when the dropdown
// or the Notifications page is open. When the count moves, only notifications
// newer than the newest one held are read (`since`) and merged; a full read
// happens at most every 5 minutes, which also picks up reads done on another device.
const UNREAD_KEY = ['notifications', 'unread-count'] as const;
const LIST_KEY = ['notifications', 'list'] as const;
const LIST_LIMIT = 50;
const FULL_READ_MS = 5 * 60_000;
let lastFullRead = 0; // shared by every hook instance (bell dropdown and page)

async function loadList(qc: QueryClient): Promise<Notification[]> {
  const cached = qc.getQueryData<Notification[]>(LIST_KEY);
  const newest = cached?.[0]?.createdAt;
  if (!cached || !newest || Date.now() - lastFullRead >= FULL_READ_MS) {
    lastFullRead = Date.now();
    return getNotifications();
  }
  const fresh = await getNotifications(newest);
  const seen = new Set(cached.map((n) => n.id));
  const added = fresh.filter((n) => !seen.has(n.id));
  return added.length ? [...added, ...cached].slice(0, LIST_LIMIT) : cached;
}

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
    queryFn: () => loadList(qc),
    staleTime: 30_000,
  });

  // The read flag changes on items already held, which a `since` read would not
  // return, so it is set in the cache here; only the count is asked again.
  const setRead = (pred: (n: Notification) => boolean) => {
    qc.setQueryData<Notification[]>(LIST_KEY, (list) => list?.map((n) => (pred(n) ? { ...n, read: true } : n)));
    void qc.invalidateQueries({ queryKey: UNREAD_KEY });
  };
  const markReadMutation = useMutation({ mutationFn: markRead, onSuccess: (_r, id) => setRead((n) => n.id === id) });
  const markAllReadMutation = useMutation({ mutationFn: markAllRead, onSuccess: () => setRead(() => true) });

  return { ...query, unreadCount, markRead: markReadMutation.mutate, markAllRead: markAllReadMutation.mutate };
}
