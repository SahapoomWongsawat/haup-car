'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { requireUser } from '@/lib/auth/session';
import type { AppErrorCode } from '@/lib/errors';
import { rateLimit } from '@/lib/rate-limit';
import { bookingRequestSchema } from '@/lib/validations/booking';
import * as bookings from '@/services/booking.service';

const MIN = 60_000;
const localeFrom = (formData: FormData) => ((routing.locales as readonly string[]).includes(String(formData.get('locale'))) ? String(formData.get('locale')) : 'th');
const field = (formData: FormData, key: string) => String(formData.get(key) ?? '');

function periodQuery(values: { pickupDate: string; pickupTime: string; returnDate: string; returnTime: string }) {
  return new URLSearchParams(values).toString();
}

/**
 * Creates a booking for the signed-in customer.
 * The action re-verifies the session, then trusts the database RPC (`create_booking`) for price, booking number,
 * email/profile checks and conflict prevention. Nothing the browser sends is trusted for those.
 */
export async function createBookingAction(formData: FormData): Promise<never> {
  const locale = localeFrom(formData);
  const carId = field(formData, 'carId');
  const period = {
    pickupDate: field(formData, 'pickupDate'),
    pickupTime: field(formData, 'pickupTime'),
    returnDate: field(formData, 'returnDate'),
    returnTime: field(formData, 'returnTime'),
  };
  const query = periodQuery(period);
  const reviewPath = `/${locale}/cars/${carId}/book?${query}`;
  const back = (error: AppErrorCode) => redirect({ href: `/cars/${carId}?${query}&bookingError=${error}`, locale });

  // `carId` is interpolated into a redirect path, so it must be a UUID before anything else happens.
  if (!z.uuid().safeParse(carId).success) return redirect({ href: '/cars', locale });

  const user = await requireUser(locale, reviewPath);

  const parsed = bookingRequestSchema.safeParse({ carId, ...period, note: field(formData, 'note') });
  if (!parsed.success) return back('VALIDATION_FAILED');

  // Best-effort burst limit per customer (in-memory per instance; see README).
  if (!rateLimit(`booking:${user.id}`, 10, 10 * MIN).ok) return back('RATE_LIMITED');

  let result: Awaited<ReturnType<typeof bookings.createBooking>>;
  try {
    result = await bookings.createBooking(parsed.data);
  } catch {
    return back('UNKNOWN'); // never leak raw errors; redirect() must stay outside try/catch
  }
  if (!result.ok) return back(result.error);

  revalidatePath(`/${locale}/cars`);
  revalidatePath(`/${locale}/cars/${carId}`);
  return redirect({ href: `/booking-confirmation/${result.data.id}`, locale });
}
