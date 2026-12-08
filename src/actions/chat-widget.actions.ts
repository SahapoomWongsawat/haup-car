'use server';

import { z } from 'zod';
import { mapDbError, type AppErrorCode } from '@/lib/errors';
import { rateLimit } from '@/lib/rate-limit';
import { createClient } from '@/lib/supabase/server';

export type ChatWidgetMessage = { id: string; sender_user_id: string; sender_role: string; sender_name: string; body: string; created_at: string };
export type ChatWidgetSnapshot = { conversationId: string; customerUserId: string; status: 'open' | 'closed'; assignedStaffId: string | null; messages: ChatWidgetMessage[] };
export type ChatWidgetResult = { ok: true; data: ChatWidgetSnapshot } | { ok: false; error: AppErrorCode; setupRequired?: boolean };
const setupError = (error: { code?: string | null; message?: string | null }) => ['PGRST202','PGRST205','42P01','42703','42883'].includes(error.code ?? '');
const failed = (error: { code?: string | null; message?: string | null }): ChatWidgetResult => ({ ok: false, error: mapDbError(error), setupRequired: setupError(error) });

export async function loadChatWidgetAction(existingConversationId?: string): Promise<ChatWidgetResult> {
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return { ok: false, error: 'NOT_AUTHENTICATED' };
  let conversationId = existingConversationId;
  if (conversationId && !z.uuid().safeParse(conversationId).success) return { ok: false, error: 'NOT_FOUND' };
  if (!conversationId) {
    const { data, error } = await supabase.rpc('customer_start_chat');
    if (error) return failed(error);
    if (!z.uuid().safeParse(data).success) return { ok: false, error: 'UNKNOWN' };
    conversationId = data;
  }
  const { data: conversation, error: conversationError } = await supabase.from('chat_conversations')
    .select('id,status,assigned_staff_id').eq('id', conversationId).maybeSingle();
  if (conversationError) return failed(conversationError);
  if (!conversation) return { ok: false, error: 'NOT_FOUND' };
  const { data, error } = await supabase.from('chat_messages')
    .select('id,sender_user_id,sender_role,sender_name,body,created_at')
    .eq('conversation_id', conversation.id).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(100);
  if (error) return failed(error);
  const messages = ((data ?? []) as ChatWidgetMessage[]).reverse();
  return { ok: true, data: { conversationId: conversation.id, customerUserId: auth.user.id, status: conversation.status as 'open' | 'closed', assignedStaffId: conversation.assigned_staff_id, messages } };
}

export async function sendChatWidgetMessageAction(conversationId: string, body: string): Promise<{ ok: true } | { ok: false; error: AppErrorCode }> {
  const id = z.uuid().safeParse(conversationId);
  const message = z.string().trim().min(1).max(4000).safeParse(body);
  if (!id.success || !message.success) return { ok: false, error: 'INVALID_CHAT_MESSAGE' };
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return { ok: false, error: 'NOT_AUTHENTICATED' };
  if (!rateLimit(`chat-widget:${auth.user.id}`, 30, 5 * 60_000).ok) return { ok: false, error: 'RATE_LIMITED' };
  const { error } = await supabase.rpc('customer_send_chat_message', { p_conversation_id: id.data, p_body: message.data });
  return error ? { ok: false, error: mapDbError(error) } : { ok: true };
}
