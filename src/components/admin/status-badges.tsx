import { getTranslations } from 'next-intl/server';
import { STATUS_STYLE } from '@/lib/booking-display';

const base = 'inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold';
const PAYMENT_STYLE: Record<string, string> = {
  unpaid: 'bg-ink/10 text-ink/70', deposit_paid: 'bg-brand-light text-brand-primary', partially_paid: 'bg-warning/15 text-warning',
  paid: 'bg-success/15 text-success', refund_pending: 'bg-warning/15 text-warning', refunded: 'bg-ink/10 text-ink/70',
};

export async function BookingStatusBadge({ status, locale }: { status: string; locale: string }) {
  const t = await getTranslations({ locale, namespace: 'status' });
  return <span className={`${base} ${STATUS_STYLE[status] ?? 'bg-brand-light text-brand-primary'}`} data-status={status}>{t(`booking.${status}` as never)}</span>;
}
export async function PaymentStatusBadge({ status, locale }: { status: string; locale: string }) {
  const t = await getTranslations({ locale, namespace: 'status' });
  return <span className={`${base} ${PAYMENT_STYLE[status] ?? 'bg-brand-light text-brand-primary'}`} data-payment={status}>{t(`payment.${status}` as never)}</span>;
}
