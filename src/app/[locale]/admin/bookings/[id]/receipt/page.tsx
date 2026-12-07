import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PrintButton } from '@/components/admin/print-button';
import { LoadError } from '@/components/layout/notice';
import { Link } from '@/i18n/navigation';
import { getAccess } from '@/lib/auth/access';
import { requirePermission } from '@/lib/auth/session';
import { summarizePayments } from '@/lib/booking-display';
import { asLocale } from '@/lib/car-format';
import { formatDateTime, formatTHB } from '@/lib/utils/datetime';
import { nowMs } from '@/lib/utils/now';
import { settle } from '@/lib/utils/safe';
import { getAdminBooking } from '@/services/admin-booking.service';

export const dynamic = 'force-dynamic';

/** Printable booking confirmation. The admin chrome (header + sidebar) is hidden in print via `print:hidden` in the layout. */
export default async function ReceiptPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!z.uuid().safeParse(id).success) notFound();
  await requirePermission('booking.view', locale, `/${locale}/admin/bookings/${id}/receipt`);
  const access = await getAccess();
  const res = await settle(getAdminBooking(id, { withPayments: access.permissions.includes('payment.view') }), null);
  if (res.failed) return <LoadError locale={locale} />;
  if (!res.value) notFound();
  const { booking: b, customer, car, payments } = res.value;
  const [t, ts] = await Promise.all([getTranslations({ locale, namespace: 'adminBookings' }), getTranslations({ locale, namespace: 'status' })]);
  const l = asLocale(locale);
  const money = payments ? summarizePayments(b.total_price, b.deposit_amount, payments) : null;
  const row = 'flex justify-between gap-4 py-1.5';

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href={`/admin/bookings/${b.id}`} className="text-sm font-semibold text-brand-secondary hover:underline">{t('backToList')}</Link>
        <PrintButton label={t('print')} />
      </div>
      <article className="rounded-card border border-brand-primary/15 bg-white p-8 text-ink shadow-soft print:border-0 print:p-0 print:shadow-none">
        <header className="flex items-start justify-between border-b border-brand-primary/15 pb-4">
          <div><p className="text-2xl font-extrabold tracking-wide text-brand-primary">HAUP CAR</p><p className="text-sm text-ink/60">{t('receiptTitle')}</p></div>
          <div className="text-right"><p className="text-xs text-ink/60">{t('col.number')}</p><p className="text-lg font-bold" data-testid="booking-number">{b.booking_number}</p><p className="text-xs text-ink/60">{t('issuedOn', { at: formatDateTime(nowMs()) })}</p></div>
        </header>
        <section className="grid gap-6 border-b border-brand-primary/10 py-4 sm:grid-cols-2">
          <div><h2 className="mb-1 text-xs font-semibold uppercase text-ink/60">{t('customerSection')}</h2><p className="font-semibold">{`${customer.first_name} ${customer.last_name}`.trim() || '—'}</p><p className="text-sm">{customer.phone ?? '—'}</p><p className="break-all text-sm">{customer.email}</p></div>
          <div><h2 className="mb-1 text-xs font-semibold uppercase text-ink/60">{t('carSection')}</h2><p className="font-semibold">{car.name} · {car.year}</p><p className="text-sm">{t('plate')}: {car.license_plate}</p></div>
        </section>
        <section className="grid gap-6 border-b border-brand-primary/10 py-4 sm:grid-cols-2">
          <div><h2 className="mb-1 text-xs font-semibold uppercase text-ink/60">{t('col.pickup')}</h2><p className="font-medium">{formatDateTime(b.pickup_at)}</p></div>
          <div><h2 className="mb-1 text-xs font-semibold uppercase text-ink/60">{t('col.return')}</h2><p className="font-medium">{formatDateTime(b.return_at)}</p></div>
        </section>
        <section className="py-4 text-sm">
          <div className={row}><span>{t('pricePerDay')} × {t('days', { count: b.days })}</span><span>{formatTHB(b.price_per_day, l)}</span></div>
          <div className={`${row} text-base font-bold`}><span>{t('total')}</span><span>{formatTHB(b.total_price, l)}</span></div>
          <div className={row}><span>{t('deposit')}</span><span>{formatTHB(b.deposit_amount, l)}</span></div>
          {money ? <>
            <div className={row}><span>{t('paid')}</span><span>{formatTHB(money.paid, l)}</span></div>
            <div className={`${row} border-t border-brand-primary/15 font-semibold`}><span>{t('balance')}</span><span>{formatTHB(money.balance, l)}</span></div>
          </> : null}
          <div className={`${row} text-ink/70`}><span>{t('statusLabel')}</span><span>{ts(`booking.${b.status}` as never)}</span></div>
          <div className={`${row} text-ink/70`}><span>{t('paymentLabel')}</span><span>{ts(`payment.${b.payment_status}` as never)}</span></div>
        </section>
        <footer className="border-t border-brand-primary/10 pt-3 text-xs text-ink/50">{t('receiptFooter')}</footer>
      </article>
    </div>
  );
}
