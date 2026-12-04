import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { CalendarCheck, CarFront, CircleCheck } from 'lucide-react';
import { LoadError } from '@/components/layout/notice';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { requireUser } from '@/lib/auth/session';
import { asLocale } from '@/lib/car-format';
import { formatDateTime, formatTHB } from '@/lib/utils/datetime';
import { settle } from '@/lib/utils/safe';
import { getBookingConfirmation } from '@/services/booking.service';

export const dynamic = 'force-dynamic'; // always read the booking from the database, never a cached copy

type Props = { params: Promise<{ locale: string; id: string }> };

export const metadata: Metadata = { robots: { index: false, follow: false } };

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-warning/15 text-warning',
  approved: 'bg-success/15 text-success',
  rejected: 'bg-danger/10 text-danger',
  cancelled: 'bg-danger/10 text-danger',
  completed: 'bg-brand-light text-brand-primary',
};

export default async function BookingConfirmationPage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!z.uuid().safeParse(id).success) notFound();
  await requireUser(locale, `/${locale}/booking-confirmation/${id}`);

  const result = await settle(getBookingConfirmation(id), null);
  if (result.failed) return <main className="mx-auto max-w-3xl px-4 py-10"><LoadError locale={locale} /></main>;
  // RLS only returns the caller's own bookings, so someone else's id is indistinguishable from a missing one.
  const booking = result.value;
  if (!booking) notFound();

  const [t, ts, tq] = await Promise.all([
    getTranslations({ locale, namespace: 'booking' }),
    getTranslations({ locale, namespace: 'status' }),
    getTranslations({ locale, namespace: 'quote' }),
  ]);
  const l = asLocale(locale);
  const badge = 'inline-flex rounded-full px-3 py-1 text-sm font-semibold';
  const card = 'rounded-card border border-brand-primary/10 bg-surface p-5 shadow-soft sm:p-6';

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <header className="rounded-card bg-brand-navy p-6 text-white shadow-soft sm:p-8">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-white/75"><CircleCheck className="size-5" aria-hidden />{t('confirmationTitle')}</p>
        <p className="text-xs text-white/60">{t('bookingNumber')}</p>
        <p className="mt-1 break-all text-3xl font-bold tracking-wide" data-testid="booking-number">{booking.booking_number}</p>
        <p className="mt-3 max-w-prose text-sm text-white/75">{t('confirmationBody')}</p>
      </header>

      <section className={`${card} space-y-5`}>
        <div className="flex items-start gap-3 border-b border-brand-primary/10 pb-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-light text-brand-primary"><CarFront className="size-5" aria-hidden /></span>
          <div><h2 className="font-semibold text-brand-primary">{booking.car_name}</h2><p className="text-sm text-ink/60">{booking.car_year}</p></div>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div><dt className="text-xs text-ink/60">{t('pickup')}</dt><dd className="mt-1 font-medium">{formatDateTime(booking.pickup_at)}</dd></div>
          <div><dt className="text-xs text-ink/60">{t('return')}</dt><dd className="mt-1 font-medium">{formatDateTime(booking.return_at)}</dd></div>
          <div><dt className="text-xs text-ink/60">{t('rentalDays')}</dt><dd className="mt-1 font-medium">{tq('daysValue', { count: booking.days })}</dd></div>
          <div><dt className="text-xs text-ink/60">{t('pricePerDay')}</dt><dd className="mt-1 font-medium">{formatTHB(booking.price_per_day, l)}</dd></div>
        </dl>
        <dl className="space-y-2 border-t border-brand-primary/10 pt-4 text-sm">
          <div className="flex justify-between text-base font-bold text-brand-primary"><dt>{tq('total')}</dt><dd>{formatTHB(booking.total_price, l)}</dd></div>
          <div className="flex justify-between"><dt className="text-ink/70">{tq('deposit')}</dt><dd>{formatTHB(booking.deposit_amount, l)}</dd></div>
        </dl>
        <dl className="grid gap-4 border-t border-brand-primary/10 pt-4 sm:grid-cols-2">
          <div>
            <dt className="mb-1 text-xs text-ink/60">{t('bookingStatus')}</dt>
            <dd><span className={`${badge} ${STATUS_STYLE[booking.status] ?? 'bg-brand-light text-brand-primary'}`}>{ts(`booking.${booking.status}` as never)}</span></dd>
          </div>
          <div>
            <dt className="mb-1 text-xs text-ink/60">{t('paymentStatus')}</dt>
            <dd><span className={`${badge} bg-brand-light text-brand-primary`}>{ts(`payment.${booking.payment_status}` as never)}</span></dd>
          </div>
        </dl>
      </section>

      <section className={card}>
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-brand-primary"><CalendarCheck className="size-5" aria-hidden />{t('nextTitle')}</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink/80">
          <li>{t('nextReview')}</li>
          <li>{t('nextNotify')}</li>
          <li>{t('nextPayment')}</li>
        </ul>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link href={`/bookings/${booking.id}`} className={buttonVariants()}>{t('viewMyBooking')}</Link>
        <Link href="/cars" className={buttonVariants({ variant: 'outline' })}>{t('backToCars')}</Link>
      </div>
    </main>
  );
}
