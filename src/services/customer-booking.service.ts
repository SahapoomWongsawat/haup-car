import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { mapDbError, type ActionResult } from '@/lib/errors';
import type { BookingFilter, PaymentRow } from '@/lib/booking-display';

/**
 * SECURITY: bookings RLS also lets admin/staff (booking.view) read EVERYONE's bookings.
 * Every query here therefore filters `user_id` explicitly, so this customer area only ever shows the caller's own data
 * even when the caller is an admin. RLS remains the second layer.
 */
export const PAGE_SIZE = 10;

export type BookingListItem = {
  id: string; booking_number: string; pickup_at: string; return_at: string; days: number;
  total_price: number; deposit_amount: number; status: string; payment_status: string; created_at: string;
  car_name: string; car_year: number | null;
};

export type BookingDetail = BookingListItem & {
  price_per_day: number; customer_note: string | null; rejection_reason: string | null; cancellation_reason: string | null;
  approved_at: string | null; updated_at: string;
};
export type CustomerPayment = PaymentRow & {
  id: string; method: string; paid_at: string; note: string | null; submitted_by_customer: boolean; slip_path: string | null; slip_url: string | null;
};
export type StatusHistoryItem = { id: number; from_status: string | null; to_status: string; reason: string | null; created_at: string };

const LIST_COLUMNS = 'id,booking_number,car_id,pickup_at,return_at,days,total_price,deposit_amount,status,payment_status,created_at';
const DETAIL_COLUMNS = `${LIST_COLUMNS},price_per_day,customer_note,rejection_reason,cancellation_reason,approved_at,updated_at`;
// NOTE: `admin_note` is deliberately never selected: it is internal.

async function carNames(ids: string[]) {
  const supabase = await createClient();
  const map = new Map<string, { name: string; year: number | null }>();
  if (!ids.length) return map;
  const { data, error } = await supabase.from('my_booking_cars').select('id,name,year').in('id', [...new Set(ids)]);
  if (error) throw new Error(mapDbError(error));
  for (const c of data ?? []) map.set(c.id, { name: c.name, year: c.year });
  return map;
}

export async function listMyBookings(userId: string, opts: { status: BookingFilter; page: number }) {
  const supabase = await createClient();
  const from = (opts.page - 1) * PAGE_SIZE;
  let q = supabase.from('bookings').select(LIST_COLUMNS, { count: 'exact' }).eq('user_id', userId);
  if (opts.status !== 'all') q = q.eq('status', opts.status);
  const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(mapDbError(error));
  const rows = data ?? [];
  const cars = await carNames(rows.map((r) => r.car_id));
  const items: BookingListItem[] = rows.map((r) => ({
    id: r.id, booking_number: r.booking_number, pickup_at: r.pickup_at, return_at: r.return_at, days: r.days,
    total_price: Number(r.total_price), deposit_amount: Number(r.deposit_amount), status: r.status,
    payment_status: r.payment_status, created_at: r.created_at,
    car_name: cars.get(r.car_id)?.name ?? '—', car_year: cars.get(r.car_id)?.year ?? null,
  }));
  const total = count ?? 0;
  return { items, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function getMyBookingDetail(userId: string, id: string) {
  const supabase = await createClient();
  const { data: b, error } = await supabase.from('bookings').select(`${DETAIL_COLUMNS}`).eq('id', id).eq('user_id', userId).maybeSingle();
  if (error) throw new Error(mapDbError(error));
  if (!b) return null; // someone else's id is indistinguishable from a missing one

  const [cars, pay, hist, cancel] = await Promise.all([
    carNames([b.car_id]),
    supabase.from('payments').select('id,kind,amount,method,paid_at,review,note,submitted_by_customer,slip_path').eq('booking_id', id).order('paid_at', { ascending: true }),
    supabase.from('booking_status_history').select('id,from_status,to_status,reason,created_at').eq('booking_id', id).order('created_at', { ascending: true }).order('id', { ascending: true }),
    supabase.rpc('customer_cancel_hours'),
  ]);
  if (pay.error) throw new Error(mapDbError(pay.error));
  if (hist.error) throw new Error(mapDbError(hist.error));
  if (cancel.error) throw new Error(mapDbError(cancel.error));

  const detail: BookingDetail = {
    id: b.id, booking_number: b.booking_number, pickup_at: b.pickup_at, return_at: b.return_at, days: b.days,
    total_price: Number(b.total_price), deposit_amount: Number(b.deposit_amount), status: b.status,
    payment_status: b.payment_status, created_at: b.created_at, price_per_day: Number(b.price_per_day),
    customer_note: b.customer_note, rejection_reason: b.rejection_reason, cancellation_reason: b.cancellation_reason,
    approved_at: b.approved_at, updated_at: b.updated_at,
    car_name: cars.get(b.car_id)?.name ?? '—', car_year: cars.get(b.car_id)?.year ?? null,
  };
  return {
    booking: detail,
    payments: await Promise.all((pay.data ?? []).map(async (p) => {
      const { data } = p.slip_path ? await supabase.storage.from('payment-slips').createSignedUrl(p.slip_path, 90) : { data: null };
      return { ...p, amount: Number(p.amount), slip_url: data?.signedUrl ?? null };
    })) as CustomerPayment[],
    history: (hist.data ?? []) as StatusHistoryItem[],
    cancelHours: Number(cancel.data ?? 24),
  };
}

/**
 * Cancel the caller's OWN booking. cancel_booking() also lets staff cancel anyone's booking, so ownership is verified
 * here first: this customer-area action must never act with staff power on someone else's booking.
 */
export async function cancelMyBooking(userId: string, id: string, reason: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: own, error: ownError } = await supabase.from('bookings').select('id').eq('id', id).eq('user_id', userId).maybeSingle();
  if (ownError) return { ok: false, error: mapDbError(ownError) };
  if (!own) return { ok: false, error: 'BOOKING_NOT_FOUND' };
  const { error } = await supabase.rpc('cancel_booking', { p_id: id, p_reason: reason.trim() || null });
  return error ? { ok: false, error: mapDbError(error) } : { ok: true, data: undefined };
}
