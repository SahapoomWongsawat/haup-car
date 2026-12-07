import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ArrowLeft } from 'lucide-react';
import { updateCustomerAction } from '@/actions/admin-customer.actions';
import { ConfirmSubmitButton } from '@/components/admin/confirm-submit-button';
import { BookingStatusBadge, PaymentStatusBadge } from '@/components/admin/status-badges';
import { Banner, inputClass } from '@/components/forms/field';
import { LoadError } from '@/components/layout/notice';
import { Link } from '@/i18n/navigation';
import { parseAdminBookingParams } from '@/lib/admin-bookings';
import { getAccess } from '@/lib/auth/access';
import { requirePermission } from '@/lib/auth/session';
import { asLocale } from '@/lib/car-format';
import { APP_ERROR_CODES, type AppErrorCode } from '@/lib/errors';
import { formatDate, formatDateTime, formatTHB } from '@/lib/utils/datetime';
import { settle } from '@/lib/utils/safe';
import { listAdminBookings } from '@/services/admin-booking.service';
import { getCustomer } from '@/services/admin-customer.service';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function AdminCustomerPage({ params, searchParams }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!z.uuid().safeParse(id).success) notFound();
  await requirePermission('customer.view', locale, `/${locale}/admin/customers/${id}`);
  const access = await getAccess(); const sp = await searchParams;
  const res = await settle(getCustomer(id), null);
  if (res.failed) return <LoadError locale={locale} />;
  if (!res.value) notFound();
  const c = res.value;
  const canSeeBookings = access.permissions.includes('booking.view');
  const bookings = canSeeBookings ? await settle(listAdminBookings(parseAdminBookingParams({ sort: 'created_at' }), { userId: id, pageSize: 10 }), null) : null;
  const [t, tb, te] = await Promise.all([getTranslations({ locale, namespace: 'adminCustomers' }), getTranslations({ locale, namespace: 'adminBookings' }), getTranslations({ locale, namespace: 'errors' })]);
  const l = asLocale(locale); const err = one(sp.error);
  const card = 'rounded-card border border-brand-primary/10 bg-surface p-5 shadow-soft sm:p-6';
  const lab = 'mb-1 block text-xs font-semibold text-ink/70';
  return (
    <div className="min-w-0 space-y-5">
      <Link href="/admin/customers" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-secondary hover:underline"><ArrowLeft className="size-4" aria-hidden />{t('back')}</Link>
      {one(sp.ok) ? <Banner kind="success">{t('ok')}</Banner> : null}
      {err && (APP_ERROR_CODES as readonly string[]).includes(err) ? <Banner kind="error">{te(err as AppErrorCode)}</Banner> : null}
      <header className="rounded-card bg-brand-navy p-6 text-white shadow-soft">
        <h1 className="text-2xl font-bold" data-testid="customer-name">{`${c.first_name} ${c.last_name}`.trim() || '—'}</h1>
        <p className="mt-1 break-all text-sm text-white/75">{c.email} · {c.phone ?? '—'}</p>
        <p className="mt-2 flex flex-wrap gap-3 text-xs text-white/70"><span>{c.email_verified ? t('verified') : t('unverified')}</span><span>{c.is_active ? t('active') : t('suspended')}</span><span>{t('col.joined')}: {formatDate(c.created_at)}</span></p>
      </header>
      <section className={`${card} grid gap-4 sm:grid-cols-3`} aria-label={t('stats')}>
        <div><p className="text-xs text-ink/60">{t('col.bookings')}</p><p className="text-2xl font-bold text-brand-primary">{c.bookings_count}</p></div>
        <div><p className="text-xs text-ink/60">{t('col.open')}</p><p className="text-2xl font-bold text-brand-primary">{c.open_bookings}</p></div>
        <div><p className="text-xs text-ink/60">{t('col.paid')}</p><p className="text-2xl font-bold text-brand-primary">{c.total_paid === null ? '—' : formatTHB(c.total_paid, l)}</p></div>
      </section>
      {access.permissions.includes('customer.edit') ? (
        <section className={card} aria-labelledby="e-h">
          <h2 id="e-h" className="mb-1 font-semibold text-brand-primary">{t('editTitle')}</h2><p className="mb-4 text-xs text-ink/60">{t('editHelp')}</p>
          <form action={updateCustomerAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="customerId" value={c.id} />
            <div><label htmlFor="cu-first" className={lab}>{t('firstName')}</label><input id="cu-first" name="firstName" required maxLength={80} defaultValue={c.first_name} className={inputClass} /></div>
            <div><label htmlFor="cu-last" className={lab}>{t('lastName')}</label><input id="cu-last" name="lastName" required maxLength={80} defaultValue={c.last_name} className={inputClass} /></div>
            <div className="sm:col-span-2"><label htmlFor="cu-phone" className={lab}>{t('phone')}</label><input id="cu-phone" name="phone" type="tel" defaultValue={c.phone ?? ''} className={inputClass} /></div>
            <div className="sm:col-span-2"><label htmlFor="cu-reason" className={lab}>{t('reason')}</label><input id="cu-reason" name="reason" required maxLength={500} className={inputClass} /></div>
            <div className="sm:col-span-2"><ConfirmSubmitButton confirmMessage={t('saveConfirm')}>{t('save')}</ConfirmSubmitButton></div>
          </form>
        </section>) : null}
      {bookings ? (
        <section className={card} aria-labelledby="b-h">
          <div className="mb-3 flex items-center justify-between"><h2 id="b-h" className="font-semibold text-brand-primary">{t('bookingsTitle')}</h2>
            <Link href={`/admin/bookings?q=${encodeURIComponent(c.email)}`} className="text-sm font-semibold text-brand-secondary hover:underline">{t('viewAll')}</Link></div>
          {bookings.failed ? <LoadError locale={locale} /> : bookings.value!.rows.length === 0 ? <p className="text-sm text-ink/60">{t('noBookings')}</p> : (
            <ul className="divide-y divide-brand-primary/10" data-testid="customer-bookings">
              {bookings.value!.rows.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div><Link href={`/admin/bookings/${b.id}`} className="font-semibold text-brand-secondary hover:underline">{b.booking_number}</Link><p className="text-xs text-ink/60">{b.car_name} · {formatDateTime(b.pickup_at)} → {formatDateTime(b.return_at)} · {formatTHB(b.total_price, l)}</p></div>
                  <div className="flex gap-2"><BookingStatusBadge status={b.status} locale={locale} /><PaymentStatusBadge status={b.payment_status} locale={locale} /></div>
                </li>))}
            </ul>)}
          <p className="sr-only">{tb('title')}</p>
        </section>) : null}
    </div>
  );
}
