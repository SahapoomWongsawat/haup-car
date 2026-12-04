/** Pure helpers for the customer dashboard (no I/O, unit-tested). The database stays the authority for every rule. */

export const BOOKING_STATUSES = ['pending', 'approved', 'rejected', 'cancelled', 'completed'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export const BOOKING_FILTERS = ['all', ...BOOKING_STATUSES] as const;
export type BookingFilter = (typeof BOOKING_FILTERS)[number];

export const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-warning/15 text-warning',
  approved: 'bg-success/15 text-success',
  rejected: 'bg-danger/10 text-danger',
  cancelled: 'bg-danger/10 text-danger',
  completed: 'bg-brand-light text-brand-primary',
};

const isFilter = (v: unknown): v is BookingFilter => typeof v === 'string' && (BOOKING_FILTERS as readonly string[]).includes(v);

/** Garbage in the URL never reaches a query: unknown status => 'all', bad page => 1. */
export function parseBookingListParams(raw: Record<string, string | string[] | undefined>): { status: BookingFilter; page: number } {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const status = one(raw.status);
  const n = Number(one(raw.page));
  return { status: isFilter(status) ? status : 'all', page: Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1 };
}

export type CancelEligibility = { allowed: true } | { allowed: false; reason: 'STATUS' | 'WINDOW' };

/**
 * Mirrors cancel_booking() for the customer path so the UI only offers the button when it can work:
 * pending/approved, and pickup at least `cancelHours` away. The RPC re-checks both.
 */
export function customerCancelEligibility(b: { status: string; pickupAt: string }, cancelHours: number, nowMs: number): CancelEligibility {
  if (b.status !== 'pending' && b.status !== 'approved') return { allowed: false, reason: 'STATUS' };
  const msLeft = new Date(b.pickupAt).getTime() - nowMs;
  return msLeft < cancelHours * 3_600_000 ? { allowed: false, reason: 'WINDOW' } : { allowed: true };
}

export type PaymentRow = { kind: 'payment' | 'refund'; amount: number | string; review: 'pending' | 'confirmed' | 'rejected' };
export type PaymentSummary = { paid: number; refunded: number; net: number; balance: number; depositRemaining: number; pendingReview: number; refundPending: boolean };

const money = (n: number) => Math.round(n * 100) / 100;

/** Same definition as recompute_payment_status(): only CONFIRMED rows count; pending slips are shown separately. */
export function summarizePayments(total: number, deposit: number, rows: PaymentRow[]): PaymentSummary {
  let paid = 0, refunded = 0, pendingReview = 0, refundPending = false;
  for (const r of rows) {
    const amount = Number(r.amount);
    if (r.review === 'confirmed') { if (r.kind === 'payment') paid += amount; else refunded += amount; }
    else if (r.review === 'pending') { if (r.kind === 'payment') pendingReview += amount; else refundPending = true; }
  }
  const net = money(paid - refunded);
  return {
    paid: money(paid), refunded: money(refunded), net,
    balance: Math.max(0, money(total - net)),
    depositRemaining: Math.max(0, money(deposit - net)),
    pendingReview: money(pendingReview), refundPending,
  };
}
