import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { mapDbError, type ActionResult } from '@/lib/errors';
import type { BookingRequest } from '@/lib/validations/booking';

type BookingCreated = { id: string; booking_number: string };
export type BookingConfirmation = {
  id: string;
  booking_number: string;
  pickup_at: string;
  return_at: string;
  days: number;
  price_per_day: number;
  total_price: number;
  deposit_amount: number;
  status: string;
  payment_status: string;
  car_name: string;
  car_year: number;
};

const ok = <T,>(data: T): ActionResult<T> => ({ ok: true, data });
const fail = (error: Parameters<typeof mapDbError>[0]): ActionResult<never> => ({ ok: false, error: mapDbError(error) });

// The database RPC owns pricing, booking number generation, verification, and conflict prevention.
export async function createBooking(input: BookingRequest): Promise<ActionResult<BookingCreated>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_booking', {
    p_car_id: input.carId,
    p_pickup: input.pickupAt,
    p_return: input.returnAt,
    p_note: input.note || null,
  });
  if (error) return fail(error);
  const booking = data as BookingCreated | null;
  return booking?.id && booking.booking_number ? ok({ id: booking.id, booking_number: booking.booking_number }) : fail(null);
}

export type BookingReadiness = { emailVerified: boolean; hasPhone: boolean };

/**
 * Pre-flight for the review page only (friendlier than failing after submit).
 * create_booking re-checks both rules in the database and remains the authority.
 */
export async function getBookingReadiness(): Promise<BookingReadiness> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { emailVerified: false, hasPhone: false };
  const { data, error } = await supabase.from('profiles').select('phone').eq('id', auth.user.id).maybeSingle();
  if (error) throw new Error(mapDbError(error));
  return { emailVerified: !!auth.user.email_confirmed_at, hasPhone: !!data?.phone?.trim() };
}

// RLS only returns the caller's own booking; the secondary view exposes only safe car identity fields.
export async function getBookingConfirmation(id: string): Promise<BookingConfirmation | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('bookings')
    .select('id,booking_number,car_id,pickup_at,return_at,days,price_per_day,total_price,deposit_amount,status,payment_status')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(mapDbError(error));
  if (!data) return null;

  const { data: car, error: carError } = await supabase
    .from('my_booking_cars')
    .select('name,year')
    .eq('id', data.car_id)
    .maybeSingle();
  if (carError) throw new Error(mapDbError(carError));
  if (!car) return null;

  return {
    id: data.id,
    booking_number: data.booking_number,
    pickup_at: data.pickup_at,
    return_at: data.return_at,
    days: data.days,
    price_per_day: Number(data.price_per_day),
    total_price: Number(data.total_price),
    deposit_amount: Number(data.deposit_amount),
    status: data.status,
    payment_status: data.payment_status,
    car_name: car.name,
    car_year: car.year,
  };
}
