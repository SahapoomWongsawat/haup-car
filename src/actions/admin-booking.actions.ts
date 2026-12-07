'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { bangkokLocalInputToUtc } from '@/lib/admin-bookings';
import { requirePermission } from '@/lib/auth/session';
import type { ActionResult } from '@/lib/errors';
import type { Permission } from '@/lib/permissions/keys';
import { rateLimit } from '@/lib/rate-limit';
import * as svc from '@/services/admin-booking.service';

/**
 * Back-office booking actions. Each one: (1) re-checks the permission on the server, (2) validates input,
 * (3) calls ONE database RPC that re-checks the permission, locks the row, validates the status/availability,
 * writes status history + audit log + customer notification in a single transaction.
 * Forms post here and we redirect back with ?ok=<kind> or ?error=<CODE>, so they work without client JS.
 */
const field = (f: FormData, k: string) => String(f.get(k) ?? '');
const localeOf = (f: FormData) =>
  (routing.locales as readonly string[]).includes(field(f, 'locale'))
    ? field(f, 'locale')
    : routing.defaultLocale;
const text = (max: number) => z.string().trim().max(max);
const MIN = 60_000;

async function run(
  f: FormData,
  perm: Permission,
  ok: string,
  work: (id: string, user: { id: string }) => Promise<ActionResult> | ActionResult,
): Promise<never> {
  const locale = localeOf(f);
  const id = field(f, 'bookingId');
  if (!z.uuid().safeParse(id).success) return redirect({ href: '/admin/bookings', locale });
  const here = `/admin/bookings/${id}`;
  const user = await requirePermission(perm, locale, `/${locale}${here}`);
  if (!rateLimit(`admin-booking:${user.id}`, 60, 10 * MIN).ok)
    return redirect({ href: `${here}?error=RATE_LIMITED`, locale });
  let result: ActionResult;
  try {
    result = await work(id, user);
  } catch {
    return redirect({ href: `${here}?error=UNKNOWN`, locale });
  } // redirect() stays outside try/catch
  revalidatePath(`/${locale}`, 'layout');
  return redirect({ href: `${here}?${result.ok ? `ok=${ok}` : `error=${result.error}`}`, locale });
}
const invalid = (): ActionResult => ({ ok: false, error: 'VALIDATION_FAILED' });

export async function approveBookingAction(f: FormData): Promise<never> {
  return run(f, 'booking.approve', 'approved', (id) => {
    const note = text(500).safeParse(field(f, 'note'));
    return note.success ? svc.approveBooking(id, note.data || null) : invalid();
  });
}

export async function rejectBookingAction(f: FormData): Promise<never> {
  return run(f, 'booking.approve', 'rejected', (id) => {
    const reason = text(500).min(1).safeParse(field(f, 'reason'));
    return reason.success
      ? svc.rejectBooking(id, reason.data)
      : { ok: false, error: 'REASON_REQUIRED' };
  });
}

export async function cancelBookingAsStaffAction(f: FormData): Promise<never> {
  return run(f, 'booking.cancel', 'cancelled', (id) => {
    const reason = text(500).min(1).safeParse(field(f, 'reason'));
    return reason.success
      ? svc.cancelBookingAsStaff(id, reason.data)
      : { ok: false, error: 'REASON_REQUIRED' };
  });
}

export async function completeBookingAction(f: FormData): Promise<never> {
  return run(f, 'booking.handover', 'completed', (id) => svc.completeBooking(id));
}

const priceSchema = z
  .string()
  .trim()
  .regex(/^\d{1,8}(\.\d{1,2})?$/);
export async function updateBookingAction(f: FormData): Promise<never> {
  return run(f, 'booking.edit', 'updated', (id) => {
    const reason = text(500).min(1).safeParse(field(f, 'reason'));
    if (!reason.success) return { ok: false, error: 'REASON_REQUIRED' };
    const carId = z.uuid().safeParse(field(f, 'carId'));
    const pickupAt = bangkokLocalInputToUtc(field(f, 'pickup'));
    const returnAt = bangkokLocalInputToUtc(field(f, 'return'));
    const rawPrice = field(f, 'totalPrice').trim();
    const price =
      rawPrice === '' ? { success: true as const, data: null } : priceSchema.safeParse(rawPrice);
    const note = text(1000).safeParse(field(f, 'adminNote'));
    if (!carId.success || !pickupAt || !returnAt || !price.success || !note.success)
      return invalid();
    return svc.updateBooking(id, {
      reason: reason.data,
      carId: carId.data,
      pickupAt,
      returnAt,
      totalPrice: price.data === null ? null : Number(price.data),
      adminNote: note.data || null,
    });
  });
}
