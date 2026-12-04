'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { requireUser } from '@/lib/auth/session';
import type { AppErrorCode } from '@/lib/errors';
import { rateLimit } from '@/lib/rate-limit';
import * as bookings from '@/services/customer-booking.service';
import * as notifications from '@/services/notification.service';

const MIN = 60_000;
const field = (f: FormData, k: string) => String(f.get(k) ?? '');
const localeFrom = (f: FormData) => ((routing.locales as readonly string[]).includes(field(f, 'locale')) ? field(f, 'locale') : routing.defaultLocale);
const idSchema = z.uuid();
const reasonSchema = z.string().trim().max(500);

/**
 * Customer cancels their own booking. Session re-verified on the server; ownership checked in the service
 * (cancel_booking would otherwise let a staff-role customer act on anyone's booking); the 24h window,
 * status rules, history, admin alert and slot release are all done by the database RPC.
 */
export async function cancelBookingAction(formData: FormData): Promise<never> {
  const locale = localeFrom(formData);
  const id = field(formData, 'bookingId');
  if (!idSchema.safeParse(id).success) return redirect({ href: '/bookings', locale });
  const detail = `/bookings/${id}`;
  const user = await requireUser(locale, `/${locale}${detail}`);
  const back = (error: AppErrorCode) => redirect({ href: `${detail}?error=${error}`, locale });

  const reason = reasonSchema.safeParse(field(formData, 'reason'));
  if (!reason.success) return back('VALIDATION_FAILED');
  if (!rateLimit(`cancel:${user.id}`, 10, 10 * MIN).ok) return back('RATE_LIMITED');

  let result: Awaited<ReturnType<typeof bookings.cancelMyBooking>>;
  try {
    result = await bookings.cancelMyBooking(user.id, id, reason.data);
  } catch {
    return back('UNKNOWN'); // redirect() must stay outside try/catch
  }
  if (!result.ok) return back(result.error);

  revalidatePath(`/${locale}`, 'layout'); // booking lists, detail, unread badge, public availability
  return redirect({ href: `${detail}?notice=cancelled`, locale });
}

function notificationsPath(formData: FormData) {
  const page = Number(field(formData, 'page'));
  const q = new URLSearchParams();
  if (field(formData, 'filter') === 'unread') q.set('filter', 'unread');
  if (Number.isInteger(page) && page > 1 && page <= 1000) q.set('page', String(page));
  const s = q.toString();
  return `/notifications${s ? `?${s}` : ''}`;
}

export async function markNotificationReadAction(formData: FormData): Promise<never> {
  const locale = localeFrom(formData);
  const id = field(formData, 'notificationId');
  const user = await requireUser(locale, `/${locale}/notifications`);
  if (idSchema.safeParse(id).success && rateLimit(`notif:${user.id}`, 120, 10 * MIN).ok) {
    try { await notifications.markRead(user.id, id); } catch { /* the page re-reads from the database either way */ }
  }
  revalidatePath(`/${locale}`, 'layout');
  return redirect({ href: notificationsPath(formData), locale });
}

export async function markAllNotificationsReadAction(formData: FormData): Promise<never> {
  const locale = localeFrom(formData);
  const user = await requireUser(locale, `/${locale}/notifications`);
  if (rateLimit(`notif-all:${user.id}`, 30, 10 * MIN).ok) {
    try { await notifications.markAllRead(); } catch { /* same as above */ }
  }
  revalidatePath(`/${locale}`, 'layout');
  return redirect({ href: notificationsPath(formData), locale });
}
