import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CalendarClock, CarFront, ChevronRight, Inbox } from 'lucide-react';
import { LoadError } from '@/components/layout/notice';
import { PageHeading } from '@/components/layout/page-heading';
import { AccountTabs } from '@/components/layout/account-tabs';
import { Pagination } from '@/components/cars/pagination';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { requireUser } from '@/lib/auth/session';
import { BOOKING_FILTERS, parseBookingListParams, STATUS_STYLE } from '@/lib/booking-display';
import { asLocale } from '@/lib/car-format';
import { formatDate, formatDateTime, formatTHB } from '@/lib/utils/datetime';
import { settle } from '@/lib/utils/safe';
import { listMyBookings } from '@/services/customer-booking.service';

export const dynamic = 'force-dynamic'; // always read the latest status from the database
export const metadata: Metadata = { robots: { index: false, follow: false } };

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function MyBookingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale, `/${locale}/bookings`);
  const { status, page } = parseBookingListParams(await searchParams);

  const [t, ts] = await Promise.all([getTranslations({ locale, namespace: 'myBookings' }), getTranslations({ locale, namespace: 'status' })]);
  const l = asLocale(locale);
  const result = await settle(listMyBookings(user.id, { status, page }), null);
  const data = result.value;

  const chip = 'rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors';
  const badge = 'inline-flex rounded-full px-2.5 py-1 text-xs font-semibold';

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <AccountTabs locale={locale} />
      <PageHeading title={t('title')} subtitle={t('subtitle')} />

      <nav aria-label={t('filterLabel')} className="mb-6 flex flex-wrap gap-2">
        {BOOKING_FILTERS.map((f) => (
          <Link key={f} href={f === 'all' ? '/bookings' : { pathname: '/bookings', query: { status: f } }} aria-current={f === status ? 'page' : undefined}
            className={`${chip} ${f === status ? 'border-brand-primary bg-brand-primary text-white' : 'border-brand-primary/15 bg-white text-brand-primary hover:bg-brand-light'}`}>
            {f === 'all' ? t('filterAll') : ts(`booking.${f}` as never)}
          </Link>
        ))}
      </nav>

      {result.failed || !data ? <LoadError locale={locale} /> : data.items.length === 0 ? (
        <section className="rounded-card border border-brand-primary/10 bg-surface p-10 text-center shadow-soft">
          <Inbox className="mx-auto mb-3 size-10 text-brand-secondary" aria-hidden />
          <h2 className="font-semibold text-brand-primary">{t('emptyTitle')}</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-ink/65">{status === 'all' ? t('emptyBody') : t('emptyFilteredBody')}</p>
          <Link href="/cars" className={`${buttonVariants()} mt-5`}>{t('browseCars')}</Link>
        </section>
      ) : (
        <>
          <p className="mb-3 text-sm text-ink/60">{t('count', { count: data.total })}</p>
          <ul className="space-y-4">
            {data.items.map((b) => (
              <li key={b.id}>
                <Link href={`/bookings/${b.id}`} className="group block rounded-card border border-brand-primary/10 bg-surface p-5 shadow-soft transition-all hover:-translate-y-0.5 hover:border-brand-secondary/40 hover:shadow-lift sm:p-6" data-testid="booking-row">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-all text-sm font-bold tracking-wide text-brand-primary" data-testid="booking-number">{b.booking_number}</p>
                      <p className="mt-1 flex items-center gap-2 font-semibold"><CarFront className="size-4 shrink-0 text-brand-secondary" aria-hidden /><span className="truncate">{b.car_name}{b.car_year ? ` · ${b.car_year}` : ''}</span></p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className={`${badge} ${STATUS_STYLE[b.status] ?? 'bg-brand-light text-brand-primary'}`}>{ts(`booking.${b.status}` as never)}</span>
                      <span className={`${badge} bg-brand-light text-brand-primary`}>{ts(`payment.${b.payment_status}` as never)}</span>
                    </div>
                  </div>
                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                    <div><dt className="text-xs text-ink/55">{t('pickup')}</dt><dd className="mt-0.5 font-medium">{formatDateTime(b.pickup_at)}</dd></div>
                    <div><dt className="text-xs text-ink/55">{t('return')}</dt><dd className="mt-0.5 font-medium">{formatDateTime(b.return_at)}</dd></div>
                    <div><dt className="text-xs text-ink/55">{t('total')}</dt><dd className="mt-0.5 font-bold text-brand-primary">{formatTHB(b.total_price, l)}</dd></div>
                  </dl>
                  <div className="mt-4 flex items-center justify-between border-t border-brand-primary/10 pt-3 text-xs text-ink/55">
                    <span className="flex items-center gap-1.5"><CalendarClock className="size-3.5" aria-hidden />{t('bookedOn', { date: formatDate(b.created_at) })}</span>
                    <span className="flex items-center gap-1 font-semibold text-brand-secondary">{t('viewDetail')}<ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination locale={locale} page={Math.min(page, data.pages)} pages={data.pages} pathname="/bookings" query={status === 'all' ? {} : { status }} />
        </>
      )}
    </main>
  );
}
