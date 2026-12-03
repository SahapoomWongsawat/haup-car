import { z } from 'zod';
import { bangkokToUtcIso } from '@/lib/utils/datetime';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'validation.date_invalid');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'validation.time_invalid');

/** Client + server validation. The DB (create_booking RPC) re-validates everything and stays the authority. */
export const bookingRequestSchema = z
  .object({
    carId: z.uuid(),
    pickupDate: date, pickupTime: time,
    returnDate: date, returnTime: time,
    note: z.string().trim().max(1000).optional(),
  })
  .transform((v, ctx) => {
    try {
      return { ...v, pickupAt: bangkokToUtcIso(v.pickupDate, v.pickupTime), returnAt: bangkokToUtcIso(v.returnDate, v.returnTime) };
    } catch {
      ctx.addIssue({ code: 'custom', message: 'validation.date_invalid', path: ['pickupDate'] });
      return z.NEVER;
    }
  })
  .refine((v) => new Date(v.returnAt) > new Date(v.pickupAt), { path: ['returnDate'], message: 'validation.return_after_pickup' });
export type BookingRequest = z.output<typeof bookingRequestSchema>;
