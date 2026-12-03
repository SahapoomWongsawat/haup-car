'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { requireUser } from '@/lib/auth/session';
import { bookingRequestSchema } from '@/lib/validations/booking';
import * as bookings from '@/services/booking.service';

const localeFrom = (formData: FormData) => ((routing.locales as readonly string[]).includes(String(formData.get('locale'))) ? String(formData.get('locale')) : 'th');
const field = (formData: FormData, key: string) => String(formData.get(key) ?? '');

function periodQuery(values: { pickupDate: string; pickupTime: string; returnDate: string; returnTime: string }) {
  return new URLSearchParams(values).toString();
}

// The action verifies the session again, then trusts the database RPC for price and availability.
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
  const reviewPath = `/cars/${carId}/book?${query}`;
  const detailPath = `/cars/${carId}?${query}`;

  await requireUser(locale, reviewPath);

  const parsed = bookingRequestSchema.safeParse({ carId, ...period, note: field(formData, 'note') });
  if (!parsed.success) {
    return redirect({ href: `${detailPath}&bookingError=VALIDATION_FAILED`, locale });
  }

  const result = await bookings.createBooking(parsed.data);
  if (!result.ok) {
    return redirect({ href: `${detailPath}&bookingError=${result.error}`, locale });
  }

  revalidatePath(`/${locale}/cars`);
  revalidatePath(`/${locale}/cars/${carId}`);
  return redirect({ href: `/booking-confirmation/${result.data.id}`, locale });
}
