import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { MessageCircle, Clock3, UserRound } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getAccess } from '@/lib/auth/access';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { formatDateTime } from '@/lib/utils/datetime';
import { PageHeading } from '@/components/layout/page-heading';
import { Banner } from '@/components/forms/field';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => Array.isArray(v) ? v[0] : v;
type Conversation = { id: string; customer_id: string; customer_name: string; assigned_staff_id: string | null; assigned_staff_name: string | null; status: string; created_at: string; last_message_at: string; last_message: string | null };

export default async function AdminChatQueuePage({ params, searchParams }: Props) {
  const { locale } = await params; setRequestLocale(locale);
  const user = await requireUser(locale, `/${locale}/admin/chat`);
  const access = await getAccess();
  if (!access.isStaffMember) notFound();
  const [t, sp, supabase] = await Promise.all([getTranslations({ locale, namespace: 'adminChat' }), searchParams, createClient()]);
  if (!access.permissions.includes('chat.manage')) return <main className="space-y-5"><PageHeading title={t('title')} subtitle={t('subtitle')}/><Banner kind="info">{t('setupRequired')}</Banner></main>;
  const { data, error } = await supabase.rpc('admin_list_chat_conversations');
  const rows = (data ?? []) as Conversation[];
  const filter = one(sp.filter) ?? 'all';
  const visible = rows.filter((row) => filter === 'unassigned' ? row.status === 'open' && !row.assigned_staff_id
    : filter === 'mine' ? row.status === 'open' && row.assigned_staff_id === user.id
      : filter === 'closed' ? row.status === 'closed' : true);
  const schemaError = ['PGRST202','PGRST205','42P01','42883'].includes(error?.code ?? '');
  const filters = [
    ['all',t('filterAll'),rows.length],
    ['unassigned',t('filterUnassigned'),rows.filter((x)=>x.status==='open'&&!x.assigned_staff_id).length],
    ['mine',t('filterMine'),rows.filter((x)=>x.status==='open'&&x.assigned_staff_id===user.id).length],
    ['closed',t('filterClosed'),rows.filter((x)=>x.status==='closed').length],
  ] as const;
  return <main className="space-y-5"><PageHeading title={t('title')} subtitle={t('subtitle')}/>
    {one(sp.error) ? <Banner kind="error">{t('actionError')}</Banner> : null}
    {error ? <Banner kind={schemaError || error.code === '42702' ? 'info' : 'error'}>{error.code === '42702' ? t('queueFixRequired') : schemaError ? t('migrationMissing') : t('loadError',{code:error.code ?? 'UNKNOWN'})}</Banner> : null}
    {!error ? <p className="text-xs text-ink/55">{t('roomCount',{count:visible.length})}</p> : null}
    {!error ? <><nav className="flex flex-wrap gap-2" aria-label={t('title')}>{filters.map(([key,label,count])=><Link key={key} href={(key==='all'?'/admin/chat':`/admin/chat?filter=${key}`) as never} aria-current={filter===key?'page':undefined} className={`rounded-full border px-3.5 py-2 text-sm font-semibold ${filter===key?'border-brand-primary bg-brand-primary text-white':'border-brand-primary/15 bg-white text-brand-primary hover:bg-brand-light'}`}>{label} <span className="opacity-75">{count}</span></Link>)}</nav>
    {!visible.length ? <section className="rounded-card bg-surface p-8 text-center text-sm text-ink/65 shadow-soft">{t('empty')} · {t('roomCount',{count:0})}</section> : <section className="space-y-3">
      {visible.map((row) => <Link key={row.id} href={`/admin/chat/${row.id}` as never} className="block rounded-card border border-brand-primary/10 bg-surface p-4 shadow-soft transition hover:border-brand-secondary/40 hover:bg-brand-light/30 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><h2 className="font-bold text-brand-primary">{row.customer_name}</h2><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${row.status === 'open' ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-700'}`}>{row.status === 'open' ? t('open') : t('closed')}</span></div>
          <p className="mt-2 flex items-start gap-2 text-sm text-ink/75"><MessageCircle className="mt-0.5 size-4 shrink-0" aria-hidden/><span className="line-clamp-2 break-words">{row.last_message ?? t('emptyMessages')}</span></p>
        </div><div className="shrink-0 space-y-1 text-xs text-ink/60"><p className="flex items-center gap-1.5"><Clock3 className="size-3.5" aria-hidden/>{formatDateTime(row.last_message_at)}</p><p className="flex items-center gap-1.5"><UserRound className="size-3.5" aria-hidden/>{row.assigned_staff_name ?? t('unassigned')}</p></div></div>
      </Link>)}
    </section>}</> : null}
  </main>;
}
