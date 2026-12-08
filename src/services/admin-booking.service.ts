import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { mapDbError, type ActionResult } from '@/lib/errors';
import { ADMIN_PAGE_SIZE, EXPORT_MAX_ROWS, toListArgs, type AdminBookingQuery } from '@/lib/admin-bookings';
import type { CustomerPayment, StatusHistoryItem } from '@/services/customer-booking.service';

/** Every call goes through a SECURITY DEFINER RPC that re-checks the permission; the page-level guard is only for UX. */
export type AdminBookingRow = {
  id: string; booking_number: string; user_id: string; customer_name: string | null; phone: string | null; email: string;
  car_id: string; car_name: string; pickup_at: string; return_at: string; days: number; total_price: number; deposit_amount: number;
  status: string; payment_status: string; created_at: string; total_count: number;
};
export type AdminBookingDetail = {
  booking: {
    id: string; booking_number: string; user_id: string; car_id: string; pickup_at: string; return_at: string; buffer_minutes: number; days: number;
    price_per_day: number; total_price: number; deposit_amount: number; status: string; payment_status: string; customer_note: string | null;
    admin_note: string | null; rejection_reason: string | null; cancellation_reason: string | null; approved_at: string | null; created_at: string; updated_at: string;
  };
  customer: { id: string; first_name: string; last_name: string; phone: string | null; email: string; email_verified: boolean; is_active: boolean };
  car: { id: string; name: string; year: number; license_plate: string; archived: boolean };
  approved_by_name: string | null;
};
export type TimelineItem = {
  kind: 'status' | 'revision'; at: string; actor_name: string | null; from_status: string | null; to_status: string | null;
  reason: string | null; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null;
};

const num = (v: unknown) => Number(v ?? 0);
const mapRow = (r: Record<string, unknown>): AdminBookingRow => ({ ...(r as unknown as AdminBookingRow), total_price: num(r.total_price), deposit_amount: num(r.deposit_amount), total_count: num(r.total_count) });

export async function listAdminBookings(q: AdminBookingQuery, opts: { userId?: string; pageSize?: number } = {}) {
  const supabase = await createClient();
  const size = opts.pageSize ?? ADMIN_PAGE_SIZE;
  const { data, error } = await supabase.rpc('admin_list_bookings', toListArgs(q, { limit: size, offset: (q.page - 1) * size, userId: opts.userId }));
  if (error) throw new Error(mapDbError(error));
  const rows = ((data ?? []) as Record<string, unknown>[]).map(mapRow);
  const total = rows[0]?.total_count ?? 0;
  return { rows, total, pages: Math.max(1, Math.ceil(total / size)) };
}

/** Whole filtered result for CSV, fetched in RPC-sized pages and capped so one click can never dump the whole table. */
export async function exportAdminBookings(q: AdminBookingQuery): Promise<{ rows: AdminBookingRow[]; truncated: boolean }> {
  const supabase = await createClient();
  const rows: AdminBookingRow[] = [];
  const step = 200;
  for (let offset = 0; offset < EXPORT_MAX_ROWS; offset += step) {
    const { data, error } = await supabase.rpc('admin_list_bookings', toListArgs(q, { limit: step, offset }));
    if (error) throw new Error(mapDbError(error));
    const chunk = ((data ?? []) as Record<string, unknown>[]).map(mapRow);
    rows.push(...chunk);
    if (chunk.length < step) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

export async function getAdminBooking(id: string, opts: { withPayments: boolean }) {
  const supabase = await createClient();
  const [detail, timeline, pay] = await Promise.all([
    supabase.rpc('admin_booking_detail', { p_id: id }),
    supabase.rpc('admin_booking_timeline', { p_id: id }),
    opts.withPayments
      ? supabase.from('payments').select('id,kind,amount,method,paid_at,review,note,submitted_by_customer,slip_path').eq('booking_id', id).order('paid_at', { ascending: true })
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (detail.error) {
    if (mapDbError(detail.error) === 'BOOKING_NOT_FOUND') return null;
    throw new Error(mapDbError(detail.error));
  }
  if (timeline.error) throw new Error(mapDbError(timeline.error));
  if (pay.error) throw new Error(mapDbError(pay.error));
  const d = detail.data as AdminBookingDetail;
  d.booking.price_per_day = num(d.booking.price_per_day); d.booking.total_price = num(d.booking.total_price); d.booking.deposit_amount = num(d.booking.deposit_amount);
  return {
    ...d,
    timeline: (timeline.data ?? []) as TimelineItem[],
    payments: pay.data ? await Promise.all((pay.data as CustomerPayment[]).map(async (p) => {
      const { data } = p.slip_path ? await supabase.storage.from('payment-slips').createSignedUrl(p.slip_path, 90) : { data: null };
      return { ...p, amount: num(p.amount), slip_url: data?.signedUrl ?? null };
    })) : null,
  };
}
export type { StatusHistoryItem };

async function call(fn: string, args: Record<string, unknown>): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  return error ? { ok: false, error: mapDbError(error) } : { ok: true, data: undefined };
}
export const approveBooking = (id: string, note: string | null) => call('approve_booking', { p_id: id, p_note: note });
export const rejectBooking = (id: string, reason: string) => call('reject_booking', { p_id: id, p_reason: reason });
export const cancelBookingAsStaff = (id: string, reason: string) => call('cancel_booking', { p_id: id, p_reason: reason });
export const completeBooking = (id: string) => call('complete_booking', { p_id: id });
export const updateBooking = (id: string, a: { reason: string; carId: string; pickupAt: string; returnAt: string; totalPrice: number | null; adminNote: string | null }) =>
  call('update_booking', { p_id: id, p_reason: a.reason, p_car_id: a.carId, p_pickup: a.pickupAt, p_return: a.returnAt, p_total_price: a.totalPrice, p_admin_note: a.adminNote });
