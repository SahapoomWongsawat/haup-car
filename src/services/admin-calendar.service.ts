import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { mapDbError } from '@/lib/errors';
import type { CalendarEvent } from '@/lib/calendar-range';

type Row = { block_id: string; car_id: string; kind: 'booking' | 'maintenance'; booking_id: string | null; booking_number: string | null; status: string | null; customer_name: string | null; start_at: string; end_at: string; note: string | null };

/**
 * Active calendar blocks (pending + approved bookings, maintenance) from admin_calendar_events (needs calendar.view).
 * Cancelled bookings hold no block, so when asked for they come from admin_list_bookings (needs booking.view).
 */
export async function getCalendarEvents(opts: { from: string; to: string; carId?: string; includeCancelled: boolean; canSeeBookings: boolean }): Promise<CalendarEvent[]> {
  const supabase = await createClient();
  const blocks = await supabase.rpc('admin_calendar_events', { p_from: opts.from, p_to: opts.to, p_car_id: opts.carId ?? null });
  if (blocks.error) throw new Error(mapDbError(blocks.error));
  const events: CalendarEvent[] = ((blocks.data ?? []) as Row[]).map((r) => ({
    key: r.block_id, carId: r.car_id, bookingId: r.booking_id, bookingNumber: r.booking_number, customerName: r.customer_name,
    kind: r.kind === 'maintenance' ? 'maintenance' : r.status === 'approved' ? 'approved' : 'pending', startAt: r.start_at, endAt: r.end_at, note: r.note,
  }));
  if (opts.includeCancelled && opts.canSeeBookings) {
    const { data, error } = await supabase.rpc('admin_list_bookings', {
      p_status: 'cancelled', p_car: opts.carId ?? null, p_from: opts.from, p_to: opts.to, p_sort: 'pickup_at', p_dir: 'asc', p_limit: 200, p_offset: 0 });
    if (error) throw new Error(mapDbError(error));
    for (const b of (data ?? []) as { id: string; booking_number: string; customer_name: string | null; car_id: string; pickup_at: string; return_at: string }[]) {
      events.push({ key: `c-${b.id}`, carId: b.car_id, kind: 'cancelled', bookingId: b.id, bookingNumber: b.booking_number, customerName: b.customer_name, startAt: b.pickup_at, endAt: b.return_at, note: null });
    }
  }
  return events;
}
