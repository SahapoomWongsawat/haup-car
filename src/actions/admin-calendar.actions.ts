'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { bangkokLocalInputToUtc } from '@/lib/admin-bookings';
import { requirePermission } from '@/lib/auth/session';
import { calendarQueryString, parseCalendarFilters, resolveCalendarRange } from '@/lib/calendar-range';
import type { ActionResult } from '@/lib/errors';
import { rateLimit } from '@/lib/rate-limit';
import { updateBooking } from '@/services/admin-booking.service';

const field = (f: FormData, k: string) => String(f.get(k) ?? '');

/**
 * Move a booking to new dates from the calendar. Same database function as the booking page (update_booking):
 * it re-checks availability inside the transaction and refuses a clash, so a conflicting move is never saved.
 * The car, price rules, history and customer notification are all handled there.
 */
export async function rescheduleFromCalendarAction(f: FormData): Promise<never> {
  const locale = (routing.locales as readonly string[]).includes(field(f, 'locale')) ? field(f, 'locale') : routing.defaultLocale;
  const raw = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
  const range = resolveCalendarRange(raw, Date.now());
  const filters = parseCalendarFilters(raw);
  const back = (q: string) => redirect({ href: `/admin/calendar?${q}`, locale });
  const user = await requirePermission('booking.edit', locale, `/${locale}/admin/calendar`);

  const id = z.uuid().safeParse(field(f, 'bookingId')); const carId = z.uuid().safeParse(field(f, 'carId'));
  const keep = id.success ? calendarQueryString(range, filters, { event: id.data }) : calendarQueryString(range, filters, { event: null });
  if (!rateLimit(`admin-booking:${user.id}`, 60, 10 * 60_000).ok) return back(`${keep}&error=RATE_LIMITED`);
  const reason = z.string().trim().min(1).max(500).safeParse(field(f, 'reason'));
  const pickupAt = bangkokLocalInputToUtc(field(f, 'pickup')); const returnAt = bangkokLocalInputToUtc(field(f, 'return'));
  let result: ActionResult;
  if (!reason.success) result = { ok: false, error: 'REASON_REQUIRED' };
  else if (!id.success || !carId.success || !pickupAt || !returnAt) result = { ok: false, error: 'VALIDATION_FAILED' };
  else {
    try { result = await updateBooking(id.data, { reason: reason.data, carId: carId.data, pickupAt, returnAt, totalPrice: null, adminNote: null }); }
    catch { result = { ok: false, error: 'UNKNOWN' }; }
  }
  revalidatePath(`/${locale}`, 'layout');
  return back(`${keep}&${result.ok ? 'ok=1' : `error=${result.error}`}`);
}
