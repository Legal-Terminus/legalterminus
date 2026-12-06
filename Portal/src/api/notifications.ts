import { apiFetch } from './client';
import type { Notification } from '../types/notification';

export const getNotifications = (since?: string) =>
  apiFetch<Notification[]>(`/api/notifications${since ? `?since=${encodeURIComponent(since)}` : ''}`);
export const markRead = (id: string) =>
  apiFetch<void>(`/api/notifications/${id}/read`, { method: 'PATCH' });
export const markAllRead = () =>
  apiFetch<void>('/api/notifications/read-all', { method: 'PATCH' });
/** #431: what the bell polls: 1 read on the server, however many notifications there are. */
export const getUnreadCount = () => apiFetch<{ count: number }>('/api/notifications/unread-count');
