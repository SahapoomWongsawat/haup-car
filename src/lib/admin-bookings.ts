import { z } from 'zod';
import { BOOKING_STATUSES, type BookingStatus } from '@/lib/booking-display';
import { addDaysToDate, bangkokToUtcIso } from '@/lib/utils/datetime';
import type { Permission } from '@/lib/permissions/keys';

/** Pure helpers for the back-office booking list / actions (no I/O, unit-tested). The database re-checks everything. */
export const PAYMENT_STATUSES = ['unpaid', 'deposit_paid', 'partially_paid', 'paid', 'refund_pending', 'refunded'] as const;
export type PaymentStatusKey = (typeof PAYMENT_STATUSES)[number];
export const ADMIN_SORTS = ['created_at', 'pickup_at', 'return_at', 'total_price', 'booking_number', 'status'] as const;
export type AdminSort = (typeof ADMIN_SORTS)[number];
export const ADMIN_PAGE_SIZE = 20;
export const EXPORT_MAX_ROWS = 5000;

export type AdminBookingQuery = {
  q?: string; status?: BookingStatus; payment?: PaymentStatusKey; car?: string; from?: string; to?: string;
  sort: AdminSort; dir: 'asc' | 'desc'; page: number;
};
type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const dateRe = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (v: string | undefined) => (v && dateRe.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v) ? v : undefined);

/** Anything unexpected is dropped (never errors, never reaches a query): the URL is untrusted input. */
export function parseAdminBookingParams(raw: Raw): AdminBookingQuery {
  const q = first(raw.q)?.trim().slice(0, 80) || undefined;
  const status = first(raw.status); const payment = first(raw.payment); const sort = first(raw.sort);
  const car = z.uuid().safeParse(first(raw.car));
  const page = Number(first(raw.page));
  let from = validDate(first(raw.from)); let to = validDate(first(raw.to));
  if (from && to && to < from) [from, to] = [to, from];
  return {
    q,
    status: (BOOKING_STATUSES as readonly string[]).includes(status ?? '') ? (status as BookingStatus) : undefined,
    payment: (PAYMENT_STATUSES as readonly string[]).includes(payment ?? '') ? (payment as PaymentStatusKey) : undefined,
    car: car.success ? car.data : undefined,
    from, to,
    sort: (ADMIN_SORTS as readonly string[]).includes(sort ?? '') ? (sort as AdminSort) : 'created_at',
    dir: first(raw.dir) === 'asc' ? 'asc' : 'desc',
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
  };
}

/** Arguments for admin_list_bookings. `from`/`to` are Bangkok calendar days; `to` is inclusive, so the RPC gets next-day 00:00. */
export function toListArgs(q: AdminBookingQuery, opts: { limit: number; offset: number; userId?: string }) {
  return {
    p_search: q.q ?? null, p_status: q.status ?? null, p_payment: q.payment ?? null, p_car: q.car ?? null, p_user: opts.userId ?? null,
    p_from: q.from ? bangkokToUtcIso(q.from, '00:00') : null,
    p_to: q.to ? bangkokToUtcIso(addDaysToDate(q.to, 1), '00:00') : null,
    p_sort: q.sort, p_dir: q.dir, p_limit: opts.limit, p_offset: opts.offset,
  };
}

/** Query string for links/exports; omits defaults so URLs stay short and canonical. */
export function adminQueryString(q: AdminBookingQuery, over: Partial<AdminBookingQuery> = {}): string {
  const m = { ...q, ...over }; const p = new URLSearchParams();
  if (m.q) p.set('q', m.q); if (m.status) p.set('status', m.status); if (m.payment) p.set('payment', m.payment);
  if (m.car) p.set('car', m.car); if (m.from) p.set('from', m.from); if (m.to) p.set('to', m.to);
  if (m.sort !== 'created_at') p.set('sort', m.sort); if (m.dir !== 'desc') p.set('dir', m.dir);
  if (m.page > 1) p.set('page', String(m.page));
  return p.toString();
}

// ─── CSV (opens in Excel) ───────────────────────────────────────────────────────────────────────
/**
 * Spreadsheet formula injection: a customer-chosen name like `=HYPERLINK(...)` would execute when staff open the export.
 * Cells starting with = + - @ TAB or CR get a leading apostrophe (OWASP guidance); then RFC 4180 quoting.
 */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}
export function toCsv(headers: string[], rows: unknown[][]): string {
  // BOM so Excel detects UTF-8 (Thai names), CRLF per RFC 4180.
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

// ─── which buttons a booking offers ──────────────────────────────────────────────────────────────
export type BookingActions = { approve: boolean; reject: boolean; cancel: boolean; edit: boolean; complete: boolean };
/** UI affordance only. approve_booking/reject/cancel/update/complete each enforce the same rules in SQL. */
export function availableBookingActions(b: { status: string; pickupAt: string }, perms: readonly Permission[], nowMs: number): BookingActions {
  const has = (p: Permission) => perms.includes(p);
  const open = b.status === 'pending' || b.status === 'approved';
  return {
    approve: b.status === 'pending' && has('booking.approve'),
    reject: b.status === 'pending' && has('booking.approve'),
    cancel: open && has('booking.cancel'),
    edit: open && has('booking.edit'),
    complete: b.status === 'approved' && has('booking.handover') && nowMs >= new Date(b.pickupAt).getTime(),
  };
}

/** `datetime-local` value (Bangkok wall clock) <-> UTC ISO. Thailand has no DST (UTC+7). */
export function utcToBangkokLocalInput(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 7 * 3_600_000);
  return d.toISOString().slice(0, 16);
}
export function bangkokLocalInputToUtc(value: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!m || !validDate(m[1])) return null;
  return bangkokToUtcIso(m[1]!, `${m[2]}:${m[3]}`);
}
