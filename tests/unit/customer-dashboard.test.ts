import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import th from '../../messages/th.json';
import en from '../../messages/en.json';
import { customerCancelEligibility, parseBookingListParams, summarizePayments } from '../../src/lib/booking-display';
import { NOTIFICATION_TYPES, notificationTypeKey, notificationView } from '../../src/lib/notification-display';

const HOUR = 3_600_000;
const now = Date.UTC(2026, 11, 4, 3, 0, 0);
const iso = (ms: number) => new Date(ms).toISOString();
const ID = '3f2b8c1e-9a4d-4b7e-8c21-5d6e7f8a9b0c';

describe('parseBookingListParams', () => {
  it('defaults and rejects garbage', () => {
    expect(parseBookingListParams({})).toEqual({ status: 'all', page: 1 });
    expect(parseBookingListParams({ status: "approved' or 1=1", page: '-3' })).toEqual({ status: 'all', page: 1 });
    expect(parseBookingListParams({ status: 'pending', page: '2' })).toEqual({ status: 'pending', page: 2 });
    expect(parseBookingListParams({ page: '1.5' }).page).toBe(1);
    expect(parseBookingListParams({ page: '999999' }).page).toBe(1);
    expect(parseBookingListParams({ status: ['cancelled', 'x'] }).status).toBe('cancelled');
  });
});

describe('customerCancelEligibility (mirrors cancel_booking)', () => {
  it('allows pending/approved when pickup is at least N hours away', () => {
    for (const status of ['pending', 'approved']) {
      expect(customerCancelEligibility({ status, pickupAt: iso(now + 48 * HOUR) }, 24, now)).toEqual({ allowed: true });
      expect(customerCancelEligibility({ status, pickupAt: iso(now + 24 * HOUR) }, 24, now)).toEqual({ allowed: true }); // exactly N hours: DB uses `<`
    }
  });
  it('blocks inside the window and in other statuses', () => {
    expect(customerCancelEligibility({ status: 'pending', pickupAt: iso(now + 24 * HOUR - 1) }, 24, now)).toEqual({ allowed: false, reason: 'WINDOW' });
    expect(customerCancelEligibility({ status: 'approved', pickupAt: iso(now - HOUR) }, 24, now)).toEqual({ allowed: false, reason: 'WINDOW' });
    for (const status of ['rejected', 'cancelled', 'completed']) {
      expect(customerCancelEligibility({ status, pickupAt: iso(now + 99 * HOUR) }, 24, now)).toEqual({ allowed: false, reason: 'STATUS' });
    }
  });
  it('respects a changed setting', () => {
    expect(customerCancelEligibility({ status: 'pending', pickupAt: iso(now + 10 * HOUR) }, 6, now).allowed).toBe(true);
    expect(customerCancelEligibility({ status: 'pending', pickupAt: iso(now + 10 * HOUR) }, 72, now).allowed).toBe(false);
  });
});

describe('summarizePayments (mirrors recompute_payment_status)', () => {
  it('counts only confirmed rows, reports pending separately', () => {
    const s = summarizePayments(8400, 2520, [
      { kind: 'payment', amount: '2520.00', review: 'confirmed' },
      { kind: 'payment', amount: 1000, review: 'pending' },
      { kind: 'payment', amount: 500, review: 'rejected' },
    ]);
    expect(s).toMatchObject({ paid: 2520, refunded: 0, net: 2520, balance: 5880, depositRemaining: 0, pendingReview: 1000, refundPending: false });
  });
  it('handles refunds and never goes negative', () => {
    const s = summarizePayments(1000, 300, [
      { kind: 'payment', amount: 1000, review: 'confirmed' },
      { kind: 'refund', amount: 400, review: 'confirmed' },
      { kind: 'refund', amount: 100, review: 'pending' },
    ]);
    expect(s).toMatchObject({ paid: 1000, refunded: 400, net: 600, balance: 400, refundPending: true });
    expect(summarizePayments(1000, 300, [{ kind: 'payment', amount: 1200, review: 'confirmed' }]).balance).toBe(0);
  });
  it('is exact with cents', () => {
    expect(summarizePayments(100.1, 30.03, [{ kind: 'payment', amount: 0.1, review: 'confirmed' }, { kind: 'payment', amount: 0.2, review: 'confirmed' }]).net).toBe(0.3);
  });
  it('empty => unpaid, full deposit remaining', () => {
    expect(summarizePayments(5000, 1500, [])).toMatchObject({ paid: 0, balance: 5000, depositRemaining: 1500 });
  });
});

describe('notification display', () => {
  it('only links customer-facing types, only with a valid uuid', () => {
    expect(notificationView('booking_approved', { booking_id: ID, booking_number: 'HC-20261204-000001' })).toEqual({ bookingNumber: 'HC-20261204-000001', href: `/bookings/${ID}` });
    expect(notificationView('admin_new_booking', { booking_id: ID, booking_number: 'X' }).href).toBeNull();
    expect(notificationView('booking_approved', { booking_id: '../../admin', booking_number: 'X' }).href).toBeNull();
    expect(notificationView('booking_approved', null)).toEqual({ bookingNumber: '', href: null });
    expect(notificationView('booking_approved', { booking_id: ID, booking_number: 'x'.repeat(500) }).href).toBeNull(); // oversized payload rejected as a whole
  });
  it('unknown types fall back instead of throwing', () => {
    expect(notificationTypeKey('something_new')).toBe('unknown');
    expect(notificationTypeKey('booking_created')).toBe('booking_created');
  });
  it('every type the DATABASE creates is known to the UI and translated in TH and EN', () => {
    const sql = readdirSync('supabase/migrations').map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8')).join('\n');
    const dbTypes = new Set([...sql.matchAll(/_notify(?:_admins)?\([^;]*?'([a-z_]+)'/g)].map((m) => m[1]!).filter((t) => t !== 'booking_id'));
    expect(dbTypes.size).toBeGreaterThanOrEqual(8);
    for (const type of dbTypes) {
      expect(NOTIFICATION_TYPES as readonly string[], `UI list missing DB type ${type}`).toContain(type);
    }
    for (const type of [...NOTIFICATION_TYPES, 'unknown']) {
      for (const cat of [th, en]) {
        const node = (cat.notifications.types as Record<string, { title: string; body: string }>)[type];
        expect(node?.title, `${type} title`).toBeTruthy();
        expect(node?.body, `${type} body`).toBeTruthy();
      }
    }
  });
  it('payment method and review labels exist for every DB enum value', () => {
    const sql = readdirSync('supabase/migrations').map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8')).join('\n');
    const vals = (name: string) => [...(sql.match(new RegExp(`create type ${name}\\s+as enum \\(([^)]*)\\)`))?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1]!);
    for (const cat of [th, en]) {
      for (const v of vals('payment_method')) expect((cat.myBookings.method as Record<string, string>)[v], v).toBeTruthy();
      for (const v of vals('review_status')) expect((cat.myBookings.review as Record<string, string>)[v], v).toBeTruthy();
      for (const v of vals('payment_kind')) expect((cat.myBookings.kind as Record<string, string>)[v], v).toBeTruthy();
    }
  });
});
