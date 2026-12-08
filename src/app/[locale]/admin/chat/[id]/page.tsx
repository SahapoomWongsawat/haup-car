import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ChatPanel, type ChatMessage } from '@/components/chat/chat-panel';
import { Banner } from '@/components/forms/field';
import { PageHeading } from '@/components/layout/page-heading';
import { Link } from '@/i18n/navigation';
import { getAccess } from '@/lib/auth/access';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => Array.isArray(v) ? v[0] : v;

export default async function AdminChatDetailPage({ params, searchParams }: Props) {
  const { locale, id } = await params; setRequestLocale(locale);
  const user = await requireUser(locale, `/${locale}/admin/chat/${id}`);
  const access = await getAccess();
  if (!access.isStaffMember) notFound();
  const [t, common, sp, supabase] = await Promise.all([
    getTranslations({ locale, namespace: 'adminChat' }), getTranslations({ locale, namespace: 'chat' }), searchParams, createClient(),
  ]);
  if (!access.permissions.includes('chat.manage')) return <main className="space-y-5"><Link href="/admin/chat" className="text-sm font-semibold text-brand-secondary hover:underline">← {t('back')}</Link><PageHeading title={t('title')} subtitle={t('subtitle')}/><Banner kind="info">{t('setupRequired')}</Banner></main>;
  const { data: conversation, error } = await supabase.from('chat_conversations').select('id,customer_id,assigned_staff_id,status,created_at')
    .eq('id', id).maybeSingle();
  if (!conversation && !error) notFound();
  const [customer, messagesResult] = conversation ? await Promise.all([
    supabase.from('profiles').select('first_name,last_name').eq('id', conversation.customer_id).maybeSingle(),
    supabase.from('chat_messages').select('id,sender_user_id,sender_role,sender_name,body,created_at').eq('conversation_id', id).order('created_at', { ascending: true }).limit(500),
  ]) : [{ data: null, error: null }, { data: null, error: null }];
  const name = customer.data ? [customer.data.first_name, customer.data.last_name].filter(Boolean).join(' ') : t('customer');
  const messages = (messagesResult.data ?? []) as ChatMessage[];
  const labels = { customer: common('customer'), staff: common('staff'), assigned: t('assignedTo', { name: conversation?.assigned_staff_id === user.id ? t('you') : t('anotherStaff') }), claim: common('claim'), closed: common('closed'), placeholder: common('placeholder'), send: common('send'), close: common('close'), closeConfirm: common('closeConfirm'), empty: common('emptyMessages') };
  return <main className="space-y-5">
    <Link href="/admin/chat" className="text-sm font-semibold text-brand-secondary hover:underline">← {t('back')}</Link>
    <PageHeading title={name} subtitle={t('detailSubtitle')}/>
    {one(sp.error) ? <Banner kind="error">{t('actionError')}</Banner> : null}
    {error || messagesResult.error ? <Banner kind={(error?.code === '42702' || messagesResult.error?.code === '42702') ? 'info' : 'error'}>{(error?.code === '42702' || messagesResult.error?.code === '42702') ? t('queueFixRequired') : ['PGRST202','PGRST205','42P01','42883'].includes(error?.code ?? '') || ['PGRST202','PGRST205','42P01','42883'].includes(messagesResult.error?.code ?? '') ? t('migrationMissing') : t('loadError',{code:error?.code ?? messagesResult.error?.code ?? 'UNKNOWN'})}</Banner> : null}
    {conversation ? <ChatPanel conversationId={id} messages={messages} locale={locale} currentUserId={user.id} mode="staff"
      status={conversation.status as 'open' | 'closed'} assignedStaffId={conversation.assigned_staff_id} labels={labels}/> : null}
  </main>;
}
