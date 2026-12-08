import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ArrowLeft, CarFront, CircleDot, Printer, ReceiptText, UserRound } from 'lucide-react';
import { approveBookingAction, cancelBookingAsStaffAction, completeBookingAction, rejectBookingAction, updateBookingAction } from '@/actions/admin-booking.actions';
import { amendPaymentAction, recordRefundAction, recordStaffPaymentAction, reviewPaymentAction } from '@/actions/admin-payment.actions';
import { ConfirmSubmitButton } from '@/components/admin/confirm-submit-button';
import { BookingStatusBadge, PaymentStatusBadge } from '@/components/admin/status-badges';
import { Banner, inputClass, SelectField } from '@/components/forms/field';
import { LoadError } from '@/components/layout/notice';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { availableBookingActions, utcToBangkokLocalInput } from '@/lib/admin-bookings';
import { getAccess } from '@/lib/auth/access';
import { requirePermission } from '@/lib/auth/session';
import { summarizePayments } from '@/lib/booking-display';
import { asLocale } from '@/lib/car-format';
import { APP_ERROR_CODES, type AppErrorCode } from '@/lib/errors';
import { formatDateTime, formatTHB } from '@/lib/utils/datetime';
import { nowMs } from '@/lib/utils/now';
import { settle } from '@/lib/utils/safe';
import { getAdminBooking } from '@/services/admin-booking.service';
import { listAdminCars } from '@/services/admin-car.service';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const OK_KEYS = ['approved', 'rejected', 'cancelled', 'completed', 'updated', 'payment_recorded', 'refund_recorded', 'payment_reviewed', 'payment_amended'] as const;

export default async function AdminBookingDetailPage({ params, searchParams }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!z.uuid().safeParse(id).success) notFound();
  await requirePermission('booking.view', locale, `/${locale}/admin/bookings/${id}`);
  const access = await getAccess();
  const sp = await searchParams;

  const res = await settle(getAdminBooking(id, { withPayments: access.permissions.includes('payment.view') }), null);
  if (res.failed) return <LoadError locale={locale} />;
  if (!res.value) notFound();
  const { booking: b, customer, car, approved_by_name, timeline, payments } = res.value;

  const [t, ts, te, paymentT] = await Promise.all([getTranslations({ locale, namespace: 'adminBookings' }), getTranslations({ locale, namespace: 'status' }), getTranslations({ locale, namespace: 'errors' }), getTranslations({ locale, namespace: 'myBookings' })]);
  const cars = access.permissions.includes('booking.edit') ? (await settle(listAdminCars(), [])).value : [];
  const l = asLocale(locale);
  const can = availableBookingActions({ status: b.status, pickupAt: b.pickup_at }, access.permissions, nowMs());
  const anyAction = Object.values(can).some(Boolean);
  const money = payments ? summarizePayments(b.total_price, b.deposit_amount, payments) : null;
  const okKey = one(sp.ok); const err = one(sp.error);
  const card = 'rounded-card border border-brand-primary/10 bg-surface p-5 shadow-soft sm:p-6';
  const label = 'text-xs text-ink/60';
  const fieldLabel = 'mb-1 block text-xs font-semibold text-ink/70';
  const customerName = `${customer.first_name} ${customer.last_name}`.trim() || '—';
  const tr = t as unknown as (key: string, values?: Record<string, string | number>) => string;
  const paymentText = paymentT as unknown as (key: string) => string;
  const canRecordPayment = access.permissions.includes('payment.record') && !['rejected', 'cancelled'].includes(b.status);
  const canRefund = access.permissions.includes('payment.refund');
  const canReviewPayment = access.permissions.includes('payment.review');
  const paymentDateDefault = utcToBangkokLocalInput(new Date(nowMs()).toISOString());

  return (
    <div className="min-w-0 space-y-5">
      <Link href="/admin/bookings" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-secondary hover:underline"><ArrowLeft className="size-4" aria-hidden />{t('backToList')}</Link>
      {okKey && (OK_KEYS as readonly string[]).includes(okKey) ? <Banner kind="success">{tr(`ok.${okKey}`)}</Banner> : null}
      {err && (APP_ERROR_CODES as readonly string[]).includes(err) ? <Banner kind="error">{te(err as AppErrorCode)}</Banner> : null}

      <header className="rounded-card bg-brand-navy p-6 text-white shadow-soft">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="break-all text-2xl font-bold tracking-wide sm:text-3xl" data-testid="booking-number">{b.booking_number}</p>
            <div className="mt-3 flex flex-wrap gap-2"><BookingStatusBadge status={b.status} locale={locale} /><PaymentStatusBadge status={b.payment_status} locale={locale} /></div>
          </div>
          <Link href={`/admin/bookings/${b.id}/receipt`} className={buttonVariants({ variant: 'secondary', size: 'sm' })}><Printer className="size-4" aria-hidden />{t('printReceipt')}</Link>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card} aria-labelledby="c-h">
          <h2 id="c-h" className="mb-3 flex items-center gap-2 font-semibold text-brand-primary"><UserRound className="size-5" aria-hidden />{t('customerSection')}</h2>
          <p className="font-semibold">{access.permissions.includes('customer.view') ? <Link href={`/admin/customers/${customer.id}`} className="text-brand-secondary hover:underline">{customerName}</Link> : customerName}</p>
          <p className="text-sm">{customer.phone ?? '—'}</p>
          <p className="break-all text-sm">{customer.email}</p>
          <p className="mt-2 flex flex-wrap gap-2 text-xs">
            <span className={customer.email_verified ? 'text-success' : 'text-warning'}>{customer.email_verified ? t('emailVerified') : t('emailUnverified')}</span>
            {!customer.is_active ? <span className="text-danger">{t('suspended')}</span> : null}
          </p>
          {b.customer_note ? <div className="mt-4 border-t border-brand-primary/10 pt-3"><p className={label}>{t('customerNote')}</p><p className="mt-1 whitespace-pre-line text-sm">{b.customer_note}</p></div> : null}
        </section>
        <section className={card} aria-labelledby="v-h">
          <h2 id="v-h" className="mb-3 flex items-center gap-2 font-semibold text-brand-primary"><CarFront className="size-5" aria-hidden />{t('carSection')}</h2>
          <p className="font-semibold">{car.name} · {car.year}</p>
          <p className="text-sm text-ink/70">{t('plate')}: {car.license_plate}{car.archived ? ` · ${t('archivedCar')}` : ''}</p>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className={label}>{t('col.pickup')}</dt><dd className="font-medium">{formatDateTime(b.pickup_at)}</dd></div>
            <div><dt className={label}>{t('col.return')}</dt><dd className="font-medium">{formatDateTime(b.return_at)}</dd></div>
            <div><dt className={label}>{t('pricePerDay')}</dt><dd className="font-medium">{formatTHB(b.price_per_day, l)} × {t('days', { count: b.days })}</dd></div>
            <div><dt className={label}>{t('col.created')}</dt><dd className="font-medium">{formatDateTime(b.created_at)}</dd></div>
          </dl>
          {approved_by_name && b.approved_at ? <p className="mt-3 text-xs text-ink/60">{t('approvedBy', { name: approved_by_name, at: formatDateTime(b.approved_at) })}</p> : null}
          {b.rejection_reason ? <p className="mt-3 rounded-lg bg-danger/5 p-2 text-sm"><span className="font-semibold text-danger">{t('reject')}:</span> {b.rejection_reason}</p> : null}
          {b.cancellation_reason ? <p className="mt-3 rounded-lg bg-danger/5 p-2 text-sm"><span className="font-semibold text-danger">{t('cancel')}:</span> {b.cancellation_reason}</p> : null}
        </section>
      </div>

      <section className={card} aria-labelledby="m-h">
        <h2 id="m-h" className="mb-3 flex items-center gap-2 font-semibold text-brand-primary"><ReceiptText className="size-5" aria-hidden />{t('moneySection')}</h2>
        <dl className="max-w-md space-y-2 text-sm">
          <div className="flex justify-between text-base font-bold text-brand-primary"><dt>{t('total')}</dt><dd data-testid="total">{formatTHB(b.total_price, l)}</dd></div>
          <div className="flex justify-between"><dt className="text-ink/70">{t('deposit')}</dt><dd>{formatTHB(b.deposit_amount, l)}</dd></div>
          {money ? (<>
            <div className="flex justify-between"><dt className="text-ink/70">{t('paid')}</dt><dd>{formatTHB(money.paid, l)}</dd></div>
            {money.refunded > 0 ? <div className="flex justify-between"><dt className="text-ink/70">{t('refunded')}</dt><dd>{formatTHB(money.refunded, l)}</dd></div> : null}
            <div className="flex justify-between border-t border-brand-primary/10 pt-2 font-semibold"><dt>{t('balance')}</dt><dd data-testid="balance">{formatTHB(money.balance, l)}</dd></div>
          </>) : null}
        </dl>
        {payments === null ? <p className="mt-3 text-xs text-ink/60">{t('paymentsHidden')}</p> : payments.length === 0 ? <p className="mt-3 text-sm text-ink/60">{t('noPayments')}</p> : (
          <ul className="mt-4 divide-y divide-brand-primary/10 rounded-lg border border-brand-primary/10 text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2 p-3">
                <div><p className="font-medium">{paymentText(`kind.${p.kind}`)} · {formatTHB(p.amount, l)} · {paymentText(`method.${p.method}`)}</p><p className="text-xs text-ink/55">{formatDateTime(p.paid_at)} · {paymentText(`review.${p.review}`)}</p>{p.note ? <p className="text-xs text-ink/70">{t('paymentNote', { note: p.note })}</p> : null}
                  {p.slip_url ? <a href={p.slip_url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-brand-secondary underline">{t('viewPaymentSlip')}</a> : p.slip_path ? <p className="mt-1 text-xs text-danger">{t('paymentSlipUnavailable')}</p> : null}
                  {p.review === 'pending' && (p.kind === 'refund' ? canRefund : canReviewPayment) ? <div className="mt-3 flex flex-wrap gap-2">
                    <form action={reviewPaymentAction}><input type="hidden" name="locale" value={locale} /><input type="hidden" name="bookingId" value={b.id} /><input type="hidden" name="paymentId" value={p.id} /><input type="hidden" name="kind" value={p.kind} /><input type="hidden" name="decision" value="approve" /><ConfirmSubmitButton confirmMessage={t('confirmPayment')}>{t('confirmPayment')}</ConfirmSubmitButton></form>
                    <form action={reviewPaymentAction} className="flex flex-wrap gap-2"><input type="hidden" name="locale" value={locale} /><input type="hidden" name="bookingId" value={b.id} /><input type="hidden" name="paymentId" value={p.id} /><input type="hidden" name="kind" value={p.kind} /><input type="hidden" name="decision" value="reject" /><input name="note" required maxLength={500} placeholder={t('paymentRejectReason')} className="h-10 rounded-lg border border-brand-primary/15 px-3 text-sm" /><ConfirmSubmitButton variant="danger" confirmMessage={t('rejectPaymentConfirm')}>{t('rejectPayment')}</ConfirmSubmitButton></form>
                  </div> : null}
                  {canReviewPayment && p.review !== 'rejected' ? <details className="mt-3"><summary className="cursor-pointer text-xs font-semibold text-brand-secondary">{t('amendPayment')}</summary><form action={amendPaymentAction} className="mt-2 flex flex-wrap gap-2"><input type="hidden" name="locale" value={locale} /><input type="hidden" name="bookingId" value={b.id} /><input type="hidden" name="paymentId" value={p.id} /><input name="amount" required inputMode="decimal" defaultValue={Number(p.amount).toFixed(2)} aria-label={t('amount')} className="h-10 w-36 rounded-lg border border-brand-primary/15 px-3 text-sm" /><input name="reason" required maxLength={500} placeholder={t('amendReason')} className="h-10 min-w-48 flex-1 rounded-lg border border-brand-primary/15 px-3 text-sm" /><ConfirmSubmitButton confirmMessage={t('amendConfirm')}>{t('savePaymentChange')}</ConfirmSubmitButton></form></details> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
        {canRecordPayment ? <details className="mt-4 border-t border-brand-primary/10 pt-3"><summary className="cursor-pointer font-semibold text-brand-secondary">{t('recordPayment')}</summary>
          <form action={recordStaffPaymentAction} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="bookingId" value={b.id} />
            <p className="text-sm text-ink/70 sm:col-span-2">{t('recordPaymentHelp')}</p>
            <div><label htmlFor="record-amount" className={fieldLabel}>{t('amount')}</label><input id="record-amount" name="amount" type="text" required inputMode="decimal" placeholder={t('amountExample')} defaultValue={money?.balance.toFixed(2)} className={inputClass} /></div>
            <div><label htmlFor="record-method" className={fieldLabel}>{t('methodLabel')}</label><SelectField id="record-method" name="method" defaultValue="bank_transfer">{(['cash', 'bank_transfer', 'promptpay', 'other'] as const).map((method) => <option key={method} value={method}>{paymentText(`method.${method}`)}</option>)}</SelectField></div>
            <div><label htmlFor="record-date" className={fieldLabel}>{t('paidAt')}</label><input id="record-date" name="paidAt" type="datetime-local" required defaultValue={paymentDateDefault} className={inputClass} /></div>
            <div><label htmlFor="record-note" className={fieldLabel}>{t('paymentNoteLabel')}</label><input id="record-note" name="note" maxLength={500} className={inputClass} /></div>
            <div className="sm:col-span-2"><ConfirmSubmitButton confirmMessage={t('recordPaymentConfirm')}>{t('savePayment')}</ConfirmSubmitButton></div>
          </form>
        </details> : null}
        {canRefund ? <details className="mt-4 border-t border-brand-primary/10 pt-3"><summary className="cursor-pointer font-semibold text-brand-secondary">{t('recordRefund')}</summary>
          <form action={recordRefundAction} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="bookingId" value={b.id} />
            <div><label htmlFor="refund-amount" className={fieldLabel}>{t('amount')}</label><input id="refund-amount" name="amount" required inputMode="decimal" className={inputClass} /></div>
            <div><label htmlFor="refund-method" className={fieldLabel}>{t('methodLabel')}</label><SelectField id="refund-method" name="method" defaultValue="bank_transfer">{(['cash', 'bank_transfer', 'promptpay', 'other'] as const).map((method) => <option key={method} value={method}>{paymentText(`method.${method}`)}</option>)}</SelectField></div>
            <div><label htmlFor="refund-date" className={fieldLabel}>{t('paidAt')}</label><input id="refund-date" name="paidAt" type="datetime-local" required defaultValue={paymentDateDefault} className={inputClass} /></div>
            <div><label htmlFor="refund-note" className={fieldLabel}>{t('paymentNoteLabel')}</label><input id="refund-note" name="note" required maxLength={500} className={inputClass} /></div>
            <div className="sm:col-span-2"><ConfirmSubmitButton confirmMessage={t('recordRefundConfirm')}>{t('submitRefund')}</ConfirmSubmitButton></div>
          </form>
        </details> : null}
        <div className="mt-4 border-t border-brand-primary/10 pt-3"><p className={label}>{t('internalNote')}</p><p className="mt-1 whitespace-pre-line text-sm">{b.admin_note || t('noNote')}</p></div>
      </section>

      <section className={card} aria-labelledby="a-h">
        <h2 id="a-h" className="mb-4 font-semibold text-brand-primary">{t('actions')}</h2>
        {!anyAction ? <p className="text-sm text-ink/60">{t('noActions')}</p> : (
          <div className="space-y-4">
            {can.approve ? (
              <form action={approveBookingAction} className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="bookingId" value={b.id} />
                <div><label htmlFor="ap-note" className={fieldLabel}>{t('approveNote')}</label><input id="ap-note" name="note" maxLength={500} className={inputClass} /></div>
                <ConfirmSubmitButton confirmMessage={t('approveConfirm')}>{t('approve')}</ConfirmSubmitButton>
              </form>) : null}
            {can.reject ? (
              <form action={rejectBookingAction} className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="bookingId" value={b.id} />
                <div><label htmlFor="rj-reason" className={fieldLabel}>{t('rejectReason')}</label><input id="rj-reason" name="reason" required maxLength={500} className={inputClass} /></div>
                <ConfirmSubmitButton variant="danger" confirmMessage={t('rejectConfirm')}>{t('reject')}</ConfirmSubmitButton>
              </form>) : null}
            {can.cancel ? (
              <form action={cancelBookingAsStaffAction} className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="bookingId" value={b.id} />
                <div><label htmlFor="cn-reason" className={fieldLabel}>{t('cancelReason')}</label><input id="cn-reason" name="reason" required maxLength={500} className={inputClass} /></div>
                <ConfirmSubmitButton variant="danger" confirmMessage={t('cancelConfirm')}>{t('cancel')}</ConfirmSubmitButton>
              </form>) : null}
            {can.complete ? (
              <form action={completeBookingAction}>
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="bookingId" value={b.id} />
                <ConfirmSubmitButton variant="outline" confirmMessage={t('completeConfirm')}>{t('complete')}</ConfirmSubmitButton>
              </form>) : null}
            {can.edit ? (
              <details className="rounded-lg border border-brand-primary/10 p-4" open={err === 'BOOKING_CONFLICT' || err === 'INVALID_PERIOD'}>
                <summary className="cursor-pointer font-semibold text-brand-primary">{t('edit')}</summary>
                <form action={updateBookingAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="locale" value={locale} /><input type="hidden" name="bookingId" value={b.id} />
                  <p className="text-xs text-ink/60 sm:col-span-2">{t('editHelp')}</p>
                  <div className="sm:col-span-2"><label htmlFor="ed-car" className={fieldLabel}>{t('carLabel')}</label>
                    <SelectField id="ed-car" name="carId" defaultValue={b.car_id}>{cars.filter((c) => !c.deleted_at || c.id === b.car_id).map((c) => <option key={c.id} value={c.id}>{c.name} · {c.license_plate}</option>)}</SelectField></div>
                  <div><label htmlFor="ed-pick" className={fieldLabel}>{t('pickupLabel')}</label><input id="ed-pick" type="datetime-local" name="pickup" required defaultValue={utcToBangkokLocalInput(b.pickup_at)} className={inputClass} /></div>
                  <div><label htmlFor="ed-ret" className={fieldLabel}>{t('returnLabel')}</label><input id="ed-ret" type="datetime-local" name="return" required defaultValue={utcToBangkokLocalInput(b.return_at)} className={inputClass} /></div>
                  <div><label htmlFor="ed-price" className={fieldLabel}>{t('totalPriceLabel')}</label><input id="ed-price" name="totalPrice" inputMode="decimal" placeholder={String(b.total_price)} className={inputClass} /><p className="mt-1 text-xs text-ink/55">{t('totalPriceHint')}</p></div>
                  <div><label htmlFor="ed-note" className={fieldLabel}>{t('adminNoteLabel')}</label><input id="ed-note" name="adminNote" maxLength={1000} defaultValue={b.admin_note ?? ''} className={inputClass} /></div>
                  <div className="sm:col-span-2"><label htmlFor="ed-reason" className={fieldLabel}>{t('editReason')}</label><input id="ed-reason" name="reason" required maxLength={500} className={inputClass} /></div>
                  <div className="sm:col-span-2"><ConfirmSubmitButton confirmMessage={t('editConfirm')}>{t('saveChanges')}</ConfirmSubmitButton></div>
                </form>
              </details>) : null}
          </div>
        )}
      </section>

      <section className={card} aria-labelledby="h-h">
        <h2 id="h-h" className="mb-4 font-semibold text-brand-primary">{t('timeline')}</h2>
        <ol className="space-y-4 border-l-2 border-brand-primary/10 pl-5" data-testid="timeline">
          {timeline.map((e, i) => (
            <li key={`${e.kind}-${i}`} className="relative">
              <CircleDot className="absolute -left-[1.78rem] top-0.5 size-4 bg-surface text-brand-secondary" aria-hidden />
              <p className="text-sm font-semibold">{e.kind === 'revision' ? t('edited') : e.from_status === null ? t('created') : t('statusChanged', { status: ts(`booking.${e.to_status}` as never) })}{e.actor_name ? <span className="font-normal text-ink/60"> · {t('by', { name: e.actor_name })}</span> : null}</p>
              <p className="text-xs text-ink/55">{formatDateTime(e.at)}</p>
              {e.reason && (e.kind === 'revision' || e.from_status !== null) ? <p className="mt-1 text-xs text-ink/70">{t('reason', { reason: e.reason })}</p> : null}
              {e.kind === 'revision' && e.old_data && e.new_data ? (
                <ul className="mt-1 space-y-0.5 text-xs text-ink/70">
                  {Object.keys(e.new_data).filter((k) => JSON.stringify(e.old_data![k]) !== JSON.stringify(e.new_data![k])).map((k) => (
                    <li key={k}><span className="font-medium">{tr(`field.${k}`)}</span>: <span className="line-through opacity-70">{fmtRevision(k, e.old_data![k], l)}</span> → {fmtRevision(k, e.new_data![k], l)}</li>
                  ))}
                </ul>) : null}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function fmtRevision(key: string, v: unknown, l: 'th' | 'en'): string {
  if (v === null || v === undefined || v === '') return '—';
  if (key === 'pickup_at' || key === 'return_at') return formatDateTime(String(v));
  if (key === 'total_price' || key === 'deposit_amount') return formatTHB(Number(v), l);
  return String(v);
}
