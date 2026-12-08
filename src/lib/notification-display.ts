import { z } from 'zod';

/** Types written by the database (_notify / _notify_admins). Keep in sync with messages `notifications.types.*` (unit-tested). */
export const CUSTOMER_NOTIFICATION_TYPES = [
  'booking_created', 'booking_approved', 'booking_rejected', 'booking_cancelled', 'booking_updated',
  'payment_updated', 'pickup_reminder', 'return_reminder', 'document_rejected',
] as const;
export const ADMIN_NOTIFICATION_TYPES = ['admin_new_booking', 'admin_booking_cancelled', 'admin_payment_submitted'] as const;
export const NOTIFICATION_TYPES = [...CUSTOMER_NOTIFICATION_TYPES, ...ADMIN_NOTIFICATION_TYPES] as const;

const known = new Set<string>(NOTIFICATION_TYPES);
const customerTypes = new Set<string>(CUSTOMER_NOTIFICATION_TYPES);

/** Unknown types fall back to a generic message instead of throwing (a newer DB must not break an older UI). */
export const notificationTypeKey = (type: string) => (known.has(type) ? type : 'unknown');

const payloadSchema = z.object({ booking_id: z.uuid().optional(), booking_number: z.string().max(40).optional() }).loose();

/** Safe, validated values for rendering. Only customer-facing types link to the customer booking page. */
export function notificationView(type: string, payload: unknown): { bookingNumber: string; href: string | null } {
  const p = payloadSchema.safeParse(payload);
  const data = p.success ? p.data : {};
  return {
    bookingNumber: data.booking_number ?? '',
    href: customerTypes.has(type) && data.booking_id ? `/bookings/${data.booking_id}` : null,
  };
}
