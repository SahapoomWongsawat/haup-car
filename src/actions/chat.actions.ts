'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { requirePermission, requireUser } from '@/lib/auth/session';
import { mapDbError } from '@/lib/errors';
import { rateLimit } from '@/lib/rate-limit';
import { createClient } from '@/lib/supabase/server';

const value = (form: FormData, key: string) => String(form.get(key) ?? '');
const localeOf = (form: FormData) => (routing.locales as readonly string[]).includes(value(form, 'locale')) ? value(form, 'locale') : routing.defaultLocale;
const conversationId = (form: FormData) => z.uuid().safeParse(value(form, 'conversationId'));

export async function startChatAction(form: FormData): Promise<never> {
  const locale = localeOf(form);
  await requireUser(locale, `/${locale}/chat`);
  const supabase = await createClient();
  const { error } = await supabase.rpc('customer_start_chat');
  if (error) return redirect({ href: `/chat?error=${mapDbError(error)}`, locale });
  revalidatePath(`/${locale}/chat`);
  return redirect({ href: '/chat', locale });
}

export async function sendCustomerChatMessageAction(form: FormData): Promise<never> {
  const locale = localeOf(form); const user = await requireUser(locale, `/${locale}/chat`);
  if (!rateLimit(`chat-customer:${user.id}`, 30, 5 * 60_000).ok) return redirect({ href: '/chat?error=RATE_LIMITED', locale });
  const id = conversationId(form);
  if (!id.success) return redirect({ href: '/chat?error=VALIDATION_FAILED', locale });
  const supabase = await createClient();
  const { error } = await supabase.rpc('customer_send_chat_message', { p_conversation_id: id.data, p_body: value(form, 'body') });
  if (error) return redirect({ href: `/chat?error=${mapDbError(error)}`, locale });
  revalidatePath(`/${locale}/chat`);
  return redirect({ href: '/chat', locale });
}

export async function claimChatAction(form: FormData): Promise<never> {
  const locale = localeOf(form); await requirePermission('chat.manage', locale, `/${locale}/admin/chat`);
  const id = conversationId(form);
  if (!id.success) return redirect({ href: '/admin/chat?error=VALIDATION_FAILED', locale });
  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_claim_chat', { p_conversation_id: id.data });
  if (error) return redirect({ href: `/admin/chat/${id.data}?error=${mapDbError(error)}`, locale });
  revalidatePath(`/${locale}/admin/chat`);
  return redirect({ href: `/admin/chat/${id.data}`, locale });
}

export async function sendAdminChatMessageAction(form: FormData): Promise<never> {
  const locale = localeOf(form); const user = await requirePermission('chat.manage', locale, `/${locale}/admin/chat`);
  if (!rateLimit(`chat-staff:${user.id}`, 60, 5 * 60_000).ok) return redirect({ href: '/admin/chat?error=RATE_LIMITED', locale });
  const id = conversationId(form);
  if (!id.success) return redirect({ href: '/admin/chat?error=VALIDATION_FAILED', locale });
  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_send_chat_message', { p_conversation_id: id.data, p_body: value(form, 'body') });
  if (error) return redirect({ href: `/admin/chat/${id.data}?error=${mapDbError(error)}`, locale });
  revalidatePath(`/${locale}/admin/chat`);
  return redirect({ href: `/admin/chat/${id.data}`, locale });
}

export async function closeChatAction(form: FormData): Promise<never> {
  const locale = localeOf(form);
  await requirePermission('chat.manage', locale, `/${locale}/admin/chat`);
  const id = conversationId(form);
  if (!id.success) return redirect({ href: '/admin/chat?error=VALIDATION_FAILED', locale });
  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_close_chat', { p_conversation_id: id.data });
  if (error) return redirect({ href: `/admin/chat/${id.data}?error=${mapDbError(error)}`, locale });
  revalidatePath(`/${locale}/admin/chat`);
  return redirect({ href: `/admin/chat/${id.data}`, locale });
}
