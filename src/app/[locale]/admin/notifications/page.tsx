import { getTranslations, setRequestLocale } from 'next-intl/server';
import { retryEmailAction } from '@/actions/admin-notification.actions';
import { requirePermission } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { formatDateTime } from '@/lib/utils/datetime';
import { PageHeading } from '@/components/layout/page-heading';
import { Banner } from '@/components/forms/field';
import { ConfirmSubmitButton } from '@/components/admin/confirm-submit-button';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const first = (v: string | string[] | undefined) => Array.isArray(v) ? v[0] : v;

export default async function AdminNotificationsPage({ params, searchParams }: Props) {
  const { locale } = await params; setRequestLocale(locale);
  await requirePermission('notification.manage', locale, `/${locale}/admin/notifications`);
  const [t, sp, supabase] = await Promise.all([getTranslations({ locale, namespace: 'adminNotifications' }), searchParams, createClient()]);
  const { data, error } = await supabase.rpc('admin_list_email_logs', { p_limit: 100, p_offset: 0 });
  const rows = (data ?? []) as { id: string; recipient_email: string | null; template: string; status: string; attempts: number; last_error: string | null; created_at: string; sent_at: string | null; next_attempt_at: string | null }[];
  return <main className="space-y-5"><PageHeading title={t('title')} subtitle={t('subtitle')} />
    {first(sp.ok) ? <Banner kind="success">{t('retried')}</Banner> : null}{first(sp.error) ? <Banner kind="error">{t('retryError')}</Banner> : null}
    {error ? <Banner kind="error">{t('loadError')}</Banner> : null}
    <section className="space-y-3 rounded-card bg-surface p-5 shadow-soft sm:p-6"><h2 className="font-semibold text-brand-primary">{t('title')}</h2>
      {!rows.length && !error ? <p className="rounded-xl bg-slate-50 p-4 text-sm">{t('empty')}</p> : <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b text-xs text-ink/60"><th className="p-3">{t('recipient')}</th><th className="p-3">{t('template')}</th><th className="p-3">{t('status')}</th><th className="p-3">{t('attempts')}</th><th className="p-3">{t('created')}</th><th className="p-3">{t('detail')}</th></tr></thead><tbody>
        {rows.map((row) => <tr key={row.id} className="border-b border-brand-primary/10 align-top"><td className="p-3">{row.recipient_email ?? '—'}</td><td className="p-3">{row.template}</td><td className="p-3 font-semibold">{t(`state.${row.status}` as never)}</td><td className="p-3">{row.attempts}/8</td><td className="p-3">{formatDateTime(row.created_at)}{row.sent_at ? <div className="text-xs text-ink/60">{t('sentAt')}: {formatDateTime(row.sent_at)}</div> : null}</td><td className="p-3">{row.last_error ? <p className="max-w-sm break-words text-red-800">{row.last_error}</p> : row.next_attempt_at ? <p>{t('retryAt')}: {formatDateTime(row.next_attempt_at)}</p> : null}
          {row.status === 'failed' ? <form action={retryEmailAction} className="mt-2"><input type="hidden" name="locale" value={locale}/><input type="hidden" name="id" value={row.id}/><ConfirmSubmitButton>{t('retry')}</ConfirmSubmitButton></form> : null}</td></tr>)}
      </tbody></table></div>}
    </section></main>;
}
