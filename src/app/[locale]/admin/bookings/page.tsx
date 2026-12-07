import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react';
import { Pagination } from '@/components/cars/pagination';
import { BookingStatusBadge, PaymentStatusBadge } from '@/components/admin/status-badges';
import { Banner, inputClass, SelectField } from '@/components/forms/field';
import { LoadError } from '@/components/layout/notice';
import { PageHeading } from '@/components/layout/page-heading';
import { Button, buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { ADMIN_SORTS, adminQueryString, EXPORT_MAX_ROWS, PAYMENT_STATUSES, parseAdminBookingParams } from '@/lib/admin-bookings';
import { BOOKING_STATUSES } from '@/lib/booking-display';
import { requirePermission } from '@/lib/auth/session';
import { formatDate, formatDateTime, formatTHB, formatTime } from '@/lib/utils/datetime';
import { settle } from '@/lib/utils/safe';
import { asLocale } from '@/lib/car-format';
import { listAdminBookings } from '@/services/admin-booking.service';
import { listAdminCars } from '@/services/admin-car.service';

export const dynamic = 'force-dynamic';
type SortKey = (typeof ADMIN_SORTS)[number];
function SortHead({ label, href, active, className }: { k: SortKey; label: string; href: string; active: 'asc' | 'desc' | null; className: string }) {
  return (
    <th className={className} aria-sort={active ? (active === 'asc' ? 'ascending' : 'descending') : undefined}>
      <Link href={href as never} className="inline-flex items-center gap-1 hover:text-brand-primary">{label}{active ? (active === 'asc' ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />) : null}</Link>
    </th>
  );
}

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function AdminBookingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requirePermission('booking.view', locale, `/${locale}/admin/bookings`);
  const q = parseAdminBookingParams(await searchParams);
  const [t, ts] = await Promise.all([getTranslations({ locale, namespace: 'adminBookings' }), getTranslations({ locale, namespace: 'status' })]);
  const [list, cars] = await Promise.all([settle(listAdminBookings(q), null), settle(listAdminCars(), [])]);
  const l = asLocale(locale);
  const data = list.value;
  const exportHref = `/admin/bookings/export${adminQueryString(q, { page: 1 }) ? `?${adminQueryString(q, { page: 1 })}` : ''}`;
  const th = 'whitespace-nowrap p-3 text-xs font-semibold uppercase text-ink/60';
  const sortHref = (key: SortKey) => `/admin/bookings?${adminQueryString(q, { sort: key, dir: q.sort === key && q.dir === 'desc' ? 'asc' : 'desc', page: 1 })}`;
  const head = (k: SortKey, label: string) => <SortHead k={k} label={label} href={sortHref(k)} active={q.sort === k ? q.dir : null} className={th} />;

  return (
    <div className="min-w-0 space-y-5">
      <PageHeading title={t('title')} subtitle={t('subtitle')} actions={
        <Link href={exportHref as never} prefetch={false} className={buttonVariants({ variant: 'secondary', size: 'sm' })} title={t('exportHelp', { max: EXPORT_MAX_ROWS })}><Download className="size-4" aria-hidden />{t('exportCsv')}</Link>} />

      <form method="get" className="grid gap-3 rounded-card bg-surface p-4 shadow-soft sm:grid-cols-2 lg:grid-cols-4" role="search">
        <div className="sm:col-span-2 lg:col-span-4">
          <label htmlFor="f-q" className="mb-1 block text-xs font-semibold text-ink/70">{t('searchLabel')}</label>
          <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/40" aria-hidden />
            <input id="f-q" name="q" defaultValue={q.q} maxLength={80} placeholder={t('searchPlaceholder')} className={`${inputClass} pl-10`} /></div>
        </div>
        <div><label htmlFor="f-status" className="mb-1 block text-xs font-semibold text-ink/70">{t('statusLabel')}</label>
          <SelectField id="f-status" name="status" defaultValue={q.status ?? ''}><option value="">{t('allStatuses')}</option>{BOOKING_STATUSES.map((s) => <option key={s} value={s}>{ts(`booking.${s}` as never)}</option>)}</SelectField></div>
        <div><label htmlFor="f-pay" className="mb-1 block text-xs font-semibold text-ink/70">{t('paymentLabel')}</label>
          <SelectField id="f-pay" name="payment" defaultValue={q.payment ?? ''}><option value="">{t('allPayments')}</option>{PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{ts(`payment.${s}` as never)}</option>)}</SelectField></div>
        <div><label htmlFor="f-car" className="mb-1 block text-xs font-semibold text-ink/70">{t('carLabel')}</label>
          <SelectField id="f-car" name="car" defaultValue={q.car ?? ''}><option value="">{t('allCars')}</option>{cars.value.map((c) => <option key={c.id} value={c.id}>{c.name}{c.deleted_at ? ` (${t('archivedCar')})` : ''}</option>)}</SelectField></div>
        <div className="grid grid-cols-2 gap-2">
          <div><label htmlFor="f-from" className="mb-1 block text-xs font-semibold text-ink/70">{t('pickupFrom')}</label><input id="f-from" type="date" name="from" defaultValue={q.from} className={inputClass} /></div>
          <div><label htmlFor="f-to" className="mb-1 block text-xs font-semibold text-ink/70">{t('pickupTo')}</label><input id="f-to" type="date" name="to" defaultValue={q.to} className={inputClass} /></div>
        </div>
        <div><label htmlFor="f-sort" className="mb-1 block text-xs font-semibold text-ink/70">{t('sortLabel')}</label>
          <SelectField id="f-sort" name="sort" defaultValue={q.sort}>{ADMIN_SORTS.map((s) => <option key={s} value={s}>{t(`sort.${s}` as never)}</option>)}</SelectField></div>
        <div><label htmlFor="f-dir" className="mb-1 block text-xs font-semibold text-ink/70">&nbsp;</label>
          <SelectField id="f-dir" name="dir" defaultValue={q.dir} aria-label={t('sortLabel')}><option value="desc">{t('dir.desc')}</option><option value="asc">{t('dir.asc')}</option></SelectField></div>
        <div className="flex items-end gap-2 sm:col-span-2">
          <Button type="submit">{t('apply')}</Button>
          <Link href="/admin/bookings" className={buttonVariants({ variant: 'ghost' })}>{t('reset')}</Link>
        </div>
      </form>

      {list.failed || !data ? <LoadError locale={locale} /> : (
        <>
          <p className="text-sm text-ink/60" data-testid="count">{t('count', { count: data.total })}</p>
          {data.rows.length === 0 ? <Banner kind="info">{t('none')}</Banner> : (
            <div className="overflow-x-auto rounded-card bg-surface shadow-soft">
              <table className="w-full min-w-300 text-left text-sm">
                <thead className="border-b border-brand-primary/10"><tr>
                  {head('booking_number', t('col.number'))}<th className={th}>{t('col.customer')}</th><th className={th}>{t('col.phone')}</th><th className={th}>{t('col.email')}</th><th className={th}>{t('col.car')}</th>
                  {head('pickup_at', t('col.pickup'))}{head('return_at', t('col.return'))}{head('total_price', t('col.total'))}
                  <th className={th}>{t('col.payment')}</th>{head('status', t('col.status'))}{head('created_at', t('col.created'))}<th className={th}>{t('col.actions')}</th>
                </tr></thead>
                <tbody>
                  {data.rows.map((b) => (
                    <tr key={b.id} className="border-b border-brand-primary/5 align-top last:border-0 hover:bg-brand-light/40" data-testid="booking-row">
                      <td className="whitespace-nowrap p-3 font-semibold text-brand-primary" data-testid="booking-number">{b.booking_number}</td>
                      <td className="p-3">{b.customer_name ?? '—'}</td>
                      <td className="whitespace-nowrap p-3">{b.phone ?? '—'}</td>
                      <td className="max-w-48 break-all p-3">{b.email}</td>
                      <td className="p-3">{b.car_name}</td>
                      <td className="whitespace-nowrap p-3">{formatDate(b.pickup_at)}<br /><span className="text-xs text-ink/55">{formatTime(b.pickup_at)}</span></td>
                      <td className="whitespace-nowrap p-3">{formatDate(b.return_at)}<br /><span className="text-xs text-ink/55">{formatTime(b.return_at)}</span></td>
                      <td className="whitespace-nowrap p-3 font-semibold">{formatTHB(b.total_price, l)}</td>
                      <td className="p-3"><PaymentStatusBadge status={b.payment_status} locale={locale} /></td>
                      <td className="p-3"><BookingStatusBadge status={b.status} locale={locale} /></td>
                      <td className="whitespace-nowrap p-3 text-xs text-ink/60">{formatDateTime(b.created_at)}</td>
                      <td className="whitespace-nowrap p-3"><Link href={`/admin/bookings/${b.id}`} className="font-semibold text-brand-secondary hover:underline">{t('view')}</Link> · <Link href={`/admin/bookings/${b.id}/receipt`} className="text-ink/60 hover:underline">{t('receipt')}</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination locale={locale} page={Math.min(q.page, data.pages)} pages={data.pages} pathname="/admin/bookings"
            query={Object.fromEntries(new URLSearchParams(adminQueryString(q, { page: 1 })))} />
        </>
      )}
    </div>
  );
}
