import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { mapDbError, type ActionResult } from '@/lib/errors';

export const NOTIFICATION_PAGE_SIZE = 20;
export type NotificationItem = { id: string; type: string; payload: unknown; read_at: string | null; created_at: string };

// notifications RLS is strictly own-rows (no staff override); user_id is still filtered explicitly (defence in depth).
export async function listMyNotifications(userId: string, opts: { page: number; unreadOnly: boolean }) {
  const supabase = await createClient();
  const from = (opts.page - 1) * NOTIFICATION_PAGE_SIZE;
  let q = supabase.from('notifications').select('id,type,payload,read_at,created_at', { count: 'exact' }).eq('user_id', userId);
  if (opts.unreadOnly) q = q.is('read_at', null);
  const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, from + NOTIFICATION_PAGE_SIZE - 1);
  if (error) throw new Error(mapDbError(error));
  const total = count ?? 0;
  return { items: (data ?? []) as NotificationItem[], total, pages: Math.max(1, Math.ceil(total / NOTIFICATION_PAGE_SIZE)) };
}

export async function getUnreadCount(): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('my_unread_notification_count');
  if (error) throw new Error(mapDbError(error));
  return Number(data ?? 0);
}

export async function markRead(userId: string, id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId).is('read_at', null);
  return error ? { ok: false, error: mapDbError(error) } : { ok: true, data: undefined };
}

export async function markAllRead(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('mark_all_notifications_read');
  return error ? { ok: false, error: mapDbError(error) } : { ok: true, data: undefined };
}
