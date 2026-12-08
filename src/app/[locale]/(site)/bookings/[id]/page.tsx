import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ArrowLeft, CarFront, CircleDot, ReceiptText } from 'lucide-react';
import { cancelBookingAction } from '@/actions/customer.actions';
import { ConfirmSubmitButton } from '@/components/admin/confirm-submit-button';
import { PaymentSubmitDialog } from '@/components/customer/payment-submit-dialog';
import { Banner, inputClass } from '@/components/forms/field';
import { LoadError } from '@/components/layout/notice';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { requireUser } from '@/lib/auth/session';
import { customerCancelEligibility, STATUS_STYLE, summarizePayments } from '@/lib/booking-display';
import { asLocale } from '@/lib/car-format';
import { APP_ERROR_CODES, type AppErrorCode } from '@/lib/errors';
import { formatDateTime, formatTHB } from '@/lib/utils/datetime';
import { utcToBangkokLocalInput } from '@/lib/admin-bookings';
import { nowMs } from '@/lib/utils/now';
import { settle } from '@/lib/utils/safe';
import { getMyBookingDetail } from '@/services/customer-booking.service';

export const dynamic = 'force-dynamic'; // an admin edit must show up immediately, never a cached copy
export const metadata: Metadata = { robots: { index: false, follow: false } };

type Props = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const isErrorCode = (v: string | undefined): v is AppErrorCode => !!v && (APP_ERROR_CODES as readonly string[]).includes(v);

export default async function BookingDetailPage({ params, searchParams }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await requireUser(locale, `/${locale}/bookings/${id}`);
  const sp = await searchParams;

  const result = await settle(getMyBookingDetail(user.id, id), null);
  if (result.failed) return <main className="mx-auto max-w-3xl px-4 py-10"><LoadError locale={locale} /></main>;
  if (!result.value) notFound();
  const { booking: b, payments, history, cancelHours } = result.value;

  const [t, ts, te] = await Promise.all([
    getTranslations({ locale, namespace: 'myBookings' }),
    getTranslations({ locale, namespace: 'status' }),
    getTranslations({ locale, namespace: 'errors' }),
  ]);
  const l = asLocale(locale);
  const money = summarizePayments(b.total_price, b.deposit_amount, payments);
  const cancel = customerCancelEligibility({ status: b.status, pickupAt: b.pickup_at }, cancelHours, nowMs());
  const errorCode = one(sp.error);
  const card = 'rounded-card border border-brand-primary/10 bg-surface p-5 shadow-soft sm:p-6';
  const badge = 'inline-flex rounded-full px-3 py-1 text-sm font-semibold';
  const label = 'text-xs text-ink/60';

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <Link href="/bookings" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-secondary hover:underline"><ArrowLeft className="size-4" aria-hidden />{t('backToList')}</Link>

      {one(sp.notice) === 'cancelled' ? <Banner kind="success">{t('noticeCancelled')}</Banner> : null}
      {one(sp.notice) === 'payment_submitted' ? <Banner kind="success">{t('paymentSubmitted')}</Banner> : null}
      {isErrorCode(errorCode) ? <Banner kind="error">{te(errorCode)}</Banner> : null}

      <header className="rounded-card bg-brand-navy p-6 text-white shadow-soft sm:p-8">
        <p className="text-xs text-white/60">{t('title')}</p>
        <p className="mt-1 break-all text-3xl font-bold tracking-wide" data-testid="booking-number">{b.booking_number}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className={`${badge} ${STATUS_STYLE[b.status] ?? 'bg-brand-light text-brand-primary'}`} data-testid="booking-status">{ts(`booking.${b.status}` as never)}</span>
          <span className={`${badge} bg-brand-light text-brand-primary`} data-testid="payment-status">{ts(`payment.${b.payment_status}` as never)}</span>
        </div>
      </header>

      <section className={`${card} space-y-5`}>
        <div className="flex items-start gap-3 border-b border-brand-primary/10 pb-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-light text-brand-primary"><CarFront className="size-5" aria-hidden /></span>
          <div><p className={label}>{t('vehicle')}</p><h2 className="font-semibold text-brand-primary">{b.car_name}</h2>{b.car_year ? <p className="text-sm text-ink/60">{b.car_year}</p> : null}</div>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div><dt className={label}>{t('pickup')}</dt><dd className="mt-1 font-medium">{formatDateTime(b.pickup_at)}</dd></div>
          <div><dt className={label}>{t('return')}</dt><dd className="mt-1 font-medium">{formatDateTime(b.return_at)}</dd></div>
          <div><dt className={label}>{t('rentalDays')}</dt><dd className="mt-1 font-medium">{t('daysValue', { count: b.days })}</dd></div>
          <div><dt className={label}>{t('pricePerDay')}</dt><dd className="mt-1 font-medium">{formatTHB(b.price_per_day, l)}</dd></div>
        </dl>
        {b.customer_note ? <div className="border-t border-brand-primary/10 pt-4"><p className={label}>{t('yourNote')}</p><p className="mt-1 whitespace-pre-line text-sm">{b.customer_note}</p></div> : null}
        {b.rejection_reason ? <div className="rounded-lg bg-danger/5 p-3 text-sm"><p className="text-xs font-semibold text-danger">{t('rejectionReason')}</p><p className="mt-1 whitespace-pre-line">{b.rejection_reason}</p></div> : null}
        {b.cancellation_reason ? <div className="rounded-lg bg-danger/5 p-3 text-sm"><p className="text-xs font-semibold text-danger">{t('cancellationReason')}</p><p className="mt-1 whitespace-pre-line">{b.cancellation_reason}</p></div> : null}
      </section>

      <section className={card} aria-labelledby="money-h">
        <h2 id="money-h" className="mb-3 flex items-center gap-2 font-semibold text-brand-primary"><ReceiptText className="size-5" aria-hidden />{t('money')}</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between text-base font-bold text-brand-primary"><dt>{t('total')}</dt><dd>{formatTHB(b.total_price, l)}</dd></div>
          <div className="flex justify-between"><dt className="text-ink/70">{t('deposit')}</dt><dd>{formatTHB(b.deposit_amount, l)}</dd></div>
          <div className="flex justify-between"><dt className="text-ink/70">{t('paid')}</dt><dd>{formatTHB(money.paid, l)}</dd></div>
          {money.refunded > 0 ? <div className="flex justify-between"><dt className="text-ink/70">{t('refunded')}</dt><dd>{formatTHB(money.refunded, l)}</dd></div> : null}
          {b.status !== 'cancelled' && b.status !== 'rejected' ? (
            <>
              {money.depositRemaining > 0 ? <div className="flex justify-between"><dt className="text-ink/70">{t('depositRemaining')}</dt><dd>{formatTHB(money.depositRemaining, l)}</dd></div> : null}
              <div className="flex justify-between border-t border-brand-primary/10 pt-2 font-semibold"><dt>{t('balance')}</dt><dd data-testid="balance">{formatTHB(money.balance, l)}</dd></div>
            </>
          ) : null}
        </dl>
        {money.pendingReview > 0 ? <p className="mt-3 text-xs text-warning">{t('awaitingReview', { amount: formatTHB(money.pendingReview, l) })}</p> : null}
        {money.refundPending ? <p className="mt-1 text-xs text-warning">{t('refundPendingNote')}</p> : null}

        <h3 className="mb-2 mt-6 text-sm font-semibold text-brand-primary">{t('paymentsTitle')}</h3>
        {payments.length === 0 ? <p className="text-sm text-ink/60">{t('noPayments')}</p> : (
          <ul className="divide-y divide-brand-primary/10 rounded-lg border border-brand-primary/10" data-testid="payment-list">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-2 p-3 text-sm">
                <div>
                  <p className="font-medium">{t(`kind.${p.kind}` as never)} · {t(`method.${p.method}` as never)}</p>
                  <p className="text-xs text-ink/55">{formatDateTime(p.paid_at)}</p>
                  {p.note ? <p className="mt-1 text-xs text-ink/70">{t('staffNote', { note: p.note })}</p> : null}
                  {p.slip_url ? <a href={p.slip_url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-brand-secondary underline">{t('viewSlip')}</a> : null}
                </div>
                <div className="text-right">
                  <p className="font-semibold">{p.kind === 'refund' ? '−' : ''}{formatTHB(p.amount, l)}</p>
                  <p className={`text-xs ${p.review === 'confirmed' ? 'text-success' : p.review === 'rejected' ? 'text-danger' : 'text-warning'}`}>{t(`review.${p.review}` as never)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-ink/60">{t('paymentNote')}</p>
        {['pending', 'approved'].includes(b.status) && money.balance > 0 && !payments.some((p) => p.kind === 'payment' && p.review === 'pending') ? <div className="mt-5 border-t border-brand-primary/10 pt-4">
          <h3 className="mb-1 font-semibold text-brand-primary">{t('submitSlipTitle')}</h3>
          <p className="mb-3 text-sm text-ink/70">{t('submitSlipHelp')}</p>
          <PaymentSubmitDialog bookingId={b.id} locale={locale} defaultAmount={(money.depositRemaining || money.balance).toFixed(2)} balance={formatTHB(money.balance, l)} depositRemaining={formatTHB(money.depositRemaining, l)} dateDefault={utcToBangkokLocalInput(new Date(nowMs()).toISOString())} />
        </div> : null}
      </section>

      <section className={card} aria-labelledby="hist-h">
        <h2 id="hist-h" className="mb-4 font-semibold text-brand-primary">{t('historyTitle')}</h2>
        <ol className="space-y-4 border-l-2 border-brand-primary/10 pl-5">
          {history.map((h) => (
            <li key={h.id} className="relative">
              <CircleDot className="absolute -left-[1.78rem] top-0.5 size-4 bg-surface text-brand-secondary" aria-hidden />
              <p className="text-sm font-semibold">{h.from_status === null ? t('historyCreated') : t('historyChanged', { status: ts(`booking.${h.to_status}` as never) })}</p>
              <p className="text-xs text-ink/55">{formatDateTime(h.created_at)}</p>
              {h.reason && h.from_status !== null ? <p className="mt-1 text-xs text-ink/70">{t('reason', { reason: h.reason })}</p> : null}
            </li>
          ))}
        </ol>
      </section>

      {b.status === 'pending' || b.status === 'approved' ? (
        <section className={card} aria-labelledby="cancel-h">
          <h2 id="cancel-h" className="mb-2 font-semibold text-brand-primary">{t('cancelTitle')}</h2>
          {cancel.allowed ? (
            <form action={cancelBookingAction} className="space-y-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="bookingId" value={b.id} />
              <p className="text-sm text-ink/70">{t('cancelRule', { hours: cancelHours })}</p>
              <label htmlFor="cancel-reason" className="block text-sm font-semibold text-ink/85">{t('cancelReasonLabel')}</label>
              <textarea id="cancel-reason" name="reason" rows={3} maxLength={500} className={`${inputClass} h-auto py-3`} />
              <ConfirmSubmitButton variant="danger" confirmMessage={t('cancelConfirm')}>{t('cancelButton')}</ConfirmSubmitButton>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-ink/70">{t('cancelWindowPassed')}</p>
              <Link href="/contact" className={buttonVariants({ variant: 'outline' })}>{t('contactUs')}</Link>
            </div>
          )}
        </section>
      ) : null}
    </main>
  );
}
