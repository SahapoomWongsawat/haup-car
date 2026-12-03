import { describe, expect, it } from 'vitest';
import { parseBookingError } from '@/lib/booking-error';
import { APP_ERROR_CODES } from '@/lib/errors';
import { parseSearch, searchQuery } from '@/lib/search-params';
import { safeNextPath } from '@/lib/utils/safe-redirect';
import { bookingRequestSchema } from '@/lib/validations/booking';

const NOW = Date.parse('2026-11-18T03:00:00Z');
const CAR = '3f2c9a52-7a52-4c3a-9d1c-0a8d6d2f1b11';
const period = { pickupDate: '2026-12-01', pickupTime: '09:00', returnDate: '2026-12-04', returnTime: '09:00' };

describe('parseBookingError (?bookingError= is user-controlled)', () => {
  it('accepts every known error code', () => {
    for (const code of APP_ERROR_CODES) expect(parseBookingError(code)).toBe(code);
  });
  it('rejects unknown, empty and hostile values', () => {
    for (const bad of ['', 'nope', 'booking_conflict', '<script>alert(1)</script>', '../../etc/passwd', undefined]) {
      expect(parseBookingError(bad)).toBeUndefined();
    }
  });
  it('uses the first value when the parameter is repeated', () => {
    expect(parseBookingError(['BOOKING_CONFLICT', 'UNKNOWN'])).toBe('BOOKING_CONFLICT');
    expect(parseBookingError(['nope', 'BOOKING_CONFLICT'])).toBeUndefined();
  });
});

describe('sign-in round trip keeps the chosen car and dates', () => {
  it('review-page URL survives safeNextPath with its full query string', () => {
    const state = parseSearch(period, NOW);
    const qs = new URLSearchParams(searchQuery(state)).toString();
    const next = `/th/cars/${CAR}/book?${qs}`;
    expect(safeNextPath(next, '/th')).toBe(next);
  });
  it('the period read back after login equals the one chosen before', () => {
    const before = parseSearch(period, NOW);
    const after = parseSearch(Object.fromEntries(new URLSearchParams(searchQuery(before))), NOW);
    expect(after.hasPeriod).toBe(true);
    expect([after.pickupAt, after.returnAt]).toEqual([before.pickupAt, before.returnAt]);
  });
  it('still refuses open redirects in `next`', () => {
    for (const evil of ['//evil.com/th', 'https://evil.com', '/\\evil.com', 'javascript:alert(1)']) {
      expect(safeNextPath(evil, '/th')).toBe('/th');
    }
  });
});

describe('bookingRequestSchema (server-side, before the RPC)', () => {
  const ok = { carId: CAR, ...period };
  it('converts Bangkok local time to UTC', () => {
    const r = bookingRequestSchema.parse(ok);
    expect(r.pickupAt).toBe('2026-12-01T02:00:00.000Z');
    expect(r.returnAt).toBe('2026-12-04T02:00:00.000Z');
  });
  it('rejects a note over 1,000 characters and trims whitespace', () => {
    expect(bookingRequestSchema.safeParse({ ...ok, note: 'x'.repeat(1001) }).success).toBe(false);
    expect(bookingRequestSchema.parse({ ...ok, note: '  hi  ' }).note).toBe('hi');
  });
  it('rejects a car id that is not a UUID (it is placed in redirect paths)', () => {
    expect(bookingRequestSchema.safeParse({ ...ok, carId: '../admin' }).success).toBe(false);
  });
});
