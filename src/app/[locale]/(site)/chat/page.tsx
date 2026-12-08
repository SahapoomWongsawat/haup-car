import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { startChatAction } from '@/actions/chat.actions';
import { ChatPanel, type ChatMessage } from '@/components/chat/chat-panel';
import { Banner } from '@/components/forms/field';
import { PageHeading } from '@/components/layout/page-heading';
import { Button } from '@/components/ui/button';
import { requireUser } from '@/lib/auth/session';
import { APP_ERROR_CODES, type AppErrorCode } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => Array.isArray(v) ? v[0] : v;

export default async function CustomerChatPage({ params, searchParams }: Props) {
  const { locale } = await params; setRequestLocale(locale);
  const user = await requireUser(locale, `/${locale}/chat`);
  const [t, errors, sp, supabase] = await Promise.all([
    getTranslations({ locale, namespace: 'chat' }), getTranslations({ locale, namespace: 'errors' }), searchParams, createClient(),
  ]);
  const { data: conversation, error } = await supabase.from('chat_conversations').select('id,status,assigned_staff_id,created_at')
    .eq('customer_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
  let messages: ChatMessage[] = [];
  let messageError = false;
  if (conversation) {
    const result = await supabase.from('chat_messages').select('id,sender_user_id,sender_role,sender_name,body,created_at')
      .eq('conversation_id', conversation.id).order('created_at', { ascending: true }).limit(500);
    messages = (result.data ?? []) as ChatMessage[]; messageError = !!result.error;
  }
  const errorCode = one(sp.error);
  const errorText = errors as unknown as (key: string) => string;
  const labels = { customer: t('customer'), staff: t('staff'), assigned: t('assigned'), claim: t('claim'), closed: t('closed'), placeholder: t('placeholder'), send: t('send'), close: t('close'), closeConfirm: t('closeConfirm'), empty: t('emptyMessages') };
  return <main className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
    <PageHeading title={t('title')} subtitle={t('subtitle')}/>
    {errorCode && (APP_ERROR_CODES as readonly string[]).includes(errorCode) ? <Banner kind="error">{errorText(errorCode as AppErrorCode)}</Banner> : null}
    {error || messageError ? <Banner kind="error">{t('loadError')}</Banner> : null}
    {conversation ? <>
      <ChatPanel conversationId={conversation.id} messages={messages} locale={locale} currentUserId={user.id} mode="customer"
        status={conversation.status as 'open' | 'closed'} assignedStaffId={conversation.assigned_staff_id} labels={labels}/>
      {conversation.status === 'closed' ? <form action={startChatAction}><input type="hidden" name="locale" value={locale}/><Button type="submit">{t('start')}</Button></form> : null}
    </> : <section className="rounded-card border border-brand-primary/10 bg-surface p-6 shadow-soft sm:p-8">
      <p className="text-sm leading-relaxed text-ink/75">{t('startHelp')}</p>
      <form action={startChatAction} className="mt-4"><input type="hidden" name="locale" value={locale}/><Button type="submit">{t('start')}</Button></form>
    </section>}
  </main>;
}
