import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Bell, BellOff, CheckCheck } from 'lucide-react';
import { markAllNotificationsReadAction, markNotificationReadAction } from '@/actions/customer.actions';
import { Pagination } from '@/components/cars/pagination';
import { LoadError } from '@/components/layout/notice';
import { PageHeading } from '@/components/layout/page-heading';
import { AccountTabs } from '@/components/layout/account-tabs';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { requireUser } from '@/lib/auth/session';
import { notificationTypeKey, notificationView } from '@/lib/notification-display';
import { formatDateTime } from '@/lib/utils/datetime';
import { settle } from '@/lib/utils/safe';
import { listMyNotifications } from '@/services/notification.service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function NotificationsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale, `/${locale}/notifications`);
  const sp = await searchParams;
  const unreadOnly = one(sp.filter) === 'unread';
  const rawPage = Number(one(sp.page));
  const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 1000 ? rawPage : 1;

  const t = await getTranslations({ locale, namespace: 'notifications' });
  const result = await settle(listMyNotifications(user.id, { page, unreadOnly }), null);
  const data = result.value;
  // Keys are built from a whitelist (notificationTypeKey), so the dynamic lookup is safe; next-intl's literal typing can't see that.
  const tr = t as unknown as (key: string, values?: Record<string, string>) => string;
  const chip = 'rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors';
  const hasUnread = !!data?.items.some((n) => !n.read_at);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <AccountTabs locale={locale} />
      <PageHeading title={t('title')} subtitle={t('subtitle')} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav className="flex gap-2" aria-label={t('title')}>
          <Link href="/notifications" aria-current={!unreadOnly ? 'page' : undefined} className={`${chip} ${!unreadOnly ? 'border-brand-primary bg-brand-primary text-white' : 'border-brand-primary/15 bg-white text-brand-primary hover:bg-brand-light'}`}>{t('filterAll')}</Link>
          <Link href={{ pathname: '/notifications', query: { filter: 'unread' } }} aria-current={unreadOnly ? 'page' : undefined} className={`${chip} ${unreadOnly ? 'border-brand-primary bg-brand-primary text-white' : 'border-brand-primary/15 bg-white text-brand-primary hover:bg-brand-light'}`}>{t('filterUnread')}</Link>
        </nav>
        {hasUnread || unreadOnly ? (
          <form action={markAllNotificationsReadAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="filter" value={unreadOnly ? 'unread' : ''} />
            <Button type="submit" variant="outline" size="sm"><CheckCheck className="size-4" aria-hidden />{t('markAllRead')}</Button>
          </form>
        ) : null}
      </div>

      {result.failed || !data ? <LoadError locale={locale} /> : data.items.length === 0 ? (
        <section className="rounded-card border border-brand-primary/10 bg-surface p-10 text-center shadow-soft">
          <BellOff className="mx-auto mb-3 size-10 text-brand-secondary" aria-hidden />
          <p className="text-sm text-ink/65">{unreadOnly ? t('emptyUnread') : t('empty')}</p>
        </section>
      ) : (
        <>
          <ul className="space-y-3">
            {data.items.map((n) => {
              const key = notificationTypeKey(n.type);
              const view = notificationView(n.type, n.payload);
              const unread = !n.read_at;
              return (
                <li key={n.id} data-testid="notification" data-unread={unread ? 'true' : 'false'}
                  className={`flex items-start gap-3 rounded-card border p-4 shadow-soft ${unread ? 'border-brand-secondary/40 bg-brand-light/60' : 'border-brand-primary/10 bg-surface'}`}>
                  <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full ${unread ? 'bg-brand-secondary text-white' : 'bg-brand-light text-brand-primary'}`}><Bell className="size-4" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-brand-primary">{tr(`types.${key}.title`)}</h2>
                      {unread ? <span className="rounded-full bg-brand-secondary px-2 py-0.5 text-[11px] font-bold text-white">{t('new')}</span> : null}
                    </div>
                    <p className="mt-0.5 text-sm text-ink/75">{tr(`types.${key}.body`, { number: view.bookingNumber || '—' })}</p>
                    <p className="mt-1 text-xs text-ink/50">{formatDateTime(n.created_at)}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      {view.href ? <Link href={view.href} className="text-sm font-semibold text-brand-secondary hover:underline">{t('view')}</Link> : null}
                      {unread ? (
                        <form action={markNotificationReadAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="notificationId" value={n.id} />
                          <input type="hidden" name="filter" value={unreadOnly ? 'unread' : ''} />
                          <input type="hidden" name="page" value={String(page)} />
                          <button type="submit" className="text-sm font-semibold text-ink/60 hover:text-brand-primary hover:underline">{t('markRead')}</button>
                        </form>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination locale={locale} page={Math.min(page, data.pages)} pages={data.pages} pathname="/notifications" query={unreadOnly ? { filter: 'unread' } : {}} />
        </>
      )}
    </main>
  );
}
