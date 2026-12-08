/** Must stay identical to `insert into permissions` in supabase/migrations (enforced by tests/unit/permissions.test.ts). */
export const PERMISSIONS = [
  'car.view', 'car.manage', 'pricing.manage',
  'booking.view', 'booking.edit', 'booking.approve', 'booking.cancel', 'booking.handover',
  'customer.view', 'customer.edit', 'document.review',
  'payment.view', 'payment.record', 'payment.review', 'payment.refund',
  'maintenance.view', 'maintenance.manage', 'calendar.view',
  'report.view', 'audit.view', 'notification.manage', 'chat.manage', 'content.manage',
  'staff.manage', 'settings.manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLES = ['super_admin', 'admin', 'staff', 'customer'] as const;
export type Role = (typeof ROLES)[number];

/** Which permission unlocks each admin section (used by nav + route guards; DB RLS/RPC remain the real enforcement). */
export const ADMIN_SECTION_PERMISSION = {
  dashboard: 'booking.view',
  cars: 'car.view',
  bookings: 'booking.view',
  calendar: 'calendar.view',
  customers: 'customer.view',
  payments: 'payment.view',
  staff: 'staff.manage',
  pricing: 'pricing.manage',
  maintenance: 'maintenance.view',
  notifications: 'notification.manage',
  chat: 'chat.manage',
  reports: 'report.view',
  logs: 'audit.view',
  content: 'content.manage',
  settings: 'settings.manage',
} as const satisfies Record<string, Permission>;
