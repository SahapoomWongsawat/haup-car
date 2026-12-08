'use server';

import { z } from 'zod';
import { getAccess } from '@/lib/auth/access';
import { mapDbError, type AppErrorCode } from '@/lib/errors';
import { rateLimit } from '@/lib/rate-limit';
import { createClient } from '@/lib/supabase/server';

export type AdminChatRoom = { id: string; customer_id: string; customer_name: string; assigned_staff_id: string | null; assigned_staff_name: string | null; status: 'open' | 'closed'; created_at: string; last_message_at: string; last_message: string | null };
export type AdminChatMessage = { id: string; sender_user_id: string; sender_role: string; sender_name: string; body: string; created_at: string };
export type AdminChatWidgetLoad = { ok: true; data: AdminChatRoom[] } | { ok: false; code: string; error: AppErrorCode };
export type AdminChatRoomLoad = { ok: true; data: { room: AdminChatRoom; messages: AdminChatMessage[] } } | { ok: false; code: string; error: AppErrorCode };
type ActionResult = { ok: true } | { ok: false; error: AppErrorCode };

async function getAuthorizedClient() {
  const access = await getAccess();
  if (!access.user || !access.permissions.includes('chat.manage')) return null;
  return createClient();
}

export async function loadAdminChatWidgetAction(): Promise<AdminChatWidgetLoad> {
  const supabase = await getAuthorizedClient();
  if (!supabase) return { ok: false, code: '42501', error: 'FORBIDDEN' };
  const { data, error } = await supabase.rpc('admin_list_chat_conversations');
  if (error) return { ok: false, code: error.code ?? 'UNKNOWN', error: mapDbError(error) };
  return { ok: true, data: (data ?? []) as AdminChatRoom[] };
}

export async function loadAdminChatRoomAction(roomId: string): Promise<AdminChatRoomLoad> {
  const parsed = z.uuid().safeParse(roomId);
  if (!parsed.success) return { ok: false, code: 'INVALID', error: 'NOT_FOUND' };
  const supabase = await getAuthorizedClient();
  if (!supabase) return { ok: false, code: '42501', error: 'FORBIDDEN' };
  const { data: room, error } = await supabase.rpc('admin_list_chat_conversations');
  if (error) return { ok: false, code: error.code ?? 'UNKNOWN', error: mapDbError(error) };
  const found = ((room ?? []) as AdminChatRoom[]).find((item) => item.id === parsed.data);
  if (!found) return { ok: false, code: '404', error: 'NOT_FOUND' };
  const { data: messages, error: messagesError } = await supabase.from('chat_messages')
    .select('id,sender_user_id,sender_role,sender_name,body,created_at').eq('conversation_id', parsed.data)
    .order('created_at', { ascending: true }).order('id', { ascending: true }).limit(500);
  if (messagesError) return { ok: false, code: messagesError.code ?? 'UNKNOWN', error: mapDbError(messagesError) };
  return { ok: true, data: { room: found, messages: (messages ?? []) as AdminChatMessage[] } };
}

async function adminRoomAction(roomId: string, rpc: 'admin_claim_chat' | 'admin_close_chat' | 'admin_send_chat_message', body?: string): Promise<ActionResult> {
  const id = z.uuid().safeParse(roomId);
  const message = body === undefined ? null : z.string().trim().min(1).max(4000).safeParse(body);
  if (!id.success || (message && !message.success)) return { ok: false, error: 'INVALID_CHAT_MESSAGE' };
  const access = await getAccess();
  if (!access.user || !access.permissions.includes('chat.manage')) return { ok: false, error: 'FORBIDDEN' };
  if (rpc === 'admin_send_chat_message' && !rateLimit(`chat-staff-widget:${access.user.id}`, 60, 5 * 60_000).ok) return { ok: false, error: 'RATE_LIMITED' };
  const supabase = await createClient();
  const args = rpc === 'admin_send_chat_message' ? { p_conversation_id: id.data, p_body: message!.success ? message!.data : '' } : { p_conversation_id: id.data };
  const { error } = await supabase.rpc(rpc, args);
  return error ? { ok: false, error: mapDbError(error) } : { ok: true };
}

export async function claimAdminChatRoomAction(id: string) { return adminRoomAction(id, 'admin_claim_chat'); }
export async function closeAdminChatRoomAction(id: string) { return adminRoomAction(id, 'admin_close_chat'); }
export async function sendAdminChatWidgetMessageAction(id: string, body: string) { return adminRoomAction(id, 'admin_send_chat_message', body); }
