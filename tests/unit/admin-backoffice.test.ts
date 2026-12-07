import { describe, expect, it } from 'vitest';
import { adminQueryString, availableBookingActions, bangkokLocalInputToUtc, csvCell, parseAdminBookingParams, toCsv, toListArgs, utcToBangkokLocalInput } from '../../src/lib/admin-bookings';
import { resolveDashboardRange } from '../../src/lib/dashboard-range';

const CAR = '3f2b8c1e-9a4d-4b7e-8c21-5d6e7f8a9b0c';

describe('parseAdminBookingParams', () => {
  it('defaults', () => {
    expect(parseAdminBookingParams({})).toEqual({ q: undefined, status: undefined, payment: undefined, car: undefined, from: undefined, to: undefined, sort: 'created_at', dir: 'desc', page: 1 });
  });
  it('drops hostile / invalid values instead of passing them on', () => {
    const q = parseAdminBookingParams({ status: "x' or 1=1", payment: 'free', car: 'not-a-uuid', sort: 'password; drop', dir: 'sideways', page: '-1', from: '2026-02-30', to: 'tomorrow' });
    expect(q).toMatchObject({ status: undefined, payment: undefined, car: undefined, sort: 'created_at', dir: 'desc', page: 1, from: undefined, to: undefined });
  });
  it('accepts valid values, swaps reversed dates, trims + caps the search text', () => {
    const q = parseAdminBookingParams({ q: `  ${'a'.repeat(200)}  `, status: 'pending', payment: 'deposit_paid', car: CAR, from: '2026-12-10', to: '2026-12-01', sort: 'total_price', dir: 'asc', page: '3' });
    expect(q.q).toHaveLength(80);
    expect(q).toMatchObject({ status: 'pending', payment: 'deposit_paid', car: CAR, from: '2026-12-01', to: '2026-12-10', sort: 'total_price', dir: 'asc', page: 3 });
  });
});

describe('toListArgs / adminQueryString', () => {
  it('turns inclusive Bangkok days into a half-open UTC window', () => {
    const a = toListArgs(parseAdminBookingParams({ from: '2026-12-01', to: '2026-12-01' }), { limit: 20, offset: 40 });
    expect(a.p_from).toBe('2026-11-30T17:00:00.000Z');
    expect(a.p_to).toBe('2026-12-01T17:00:00.000Z');
    expect(a).toMatchObject({ p_limit: 20, p_offset: 40, p_search: null, p_user: null });
  });
  it('round-trips and omits defaults', () => {
    expect(adminQueryString(parseAdminBookingParams({}))).toBe('');
    const q = parseAdminBookingParams({ q: 'Grace', status: 'approved', sort: 'pickup_at', dir: 'asc', page: '2' });
    expect(parseAdminBookingParams(Object.fromEntries(new URLSearchParams(adminQueryString(q))))).toEqual(q);
    expect(adminQueryString(q, { page: 1 })).not.toContain('page');
  });
});

describe('CSV', () => {
  it('neutralises spreadsheet formulas', () => {
    for (const evil of ['=HYPERLINK("http://x","c")', '+1+1', '-2+3', '@SUM(A1)', '\tcmd', '\rcmd']) {
      const out = csvCell(evil);
      expect(out.replace(/^"/, '').startsWith("'"), evil).toBe(true);
    }
    expect(csvCell('-')).toBe("'-");
    expect(csvCell('ปกติ')).toBe('ปกติ');
    expect(csvCell(0)).toBe('0');
    expect(csvCell(-5)).toBe("'-5"); // numbers are stringified first; amounts are never negative in the export
  });
  it('quotes commas, quotes and newlines; BOM + CRLF', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('l1\nl2')).toBe('"l1\nl2"');
    expect(csvCell(null)).toBe('');
    const csv = toCsv(['a', 'b'], [[1, 'x,y']]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toBe('\uFEFFa,b\r\n1,"x,y"\r\n');
  });
});

describe('availableBookingActions', () => {
  const now = Date.UTC(2026, 11, 4, 3, 0, 0);
  const all = ['booking.approve', 'booking.cancel', 'booking.edit', 'booking.handover'] as const;
  const past = new Date(now - 3_600_000).toISOString(); const future = new Date(now + 86_400_000).toISOString();
  it('pending: approve/reject/cancel/edit, not complete', () => {
    expect(availableBookingActions({ status: 'pending', pickupAt: future }, all, now)).toEqual({ approve: true, reject: true, cancel: true, edit: true, complete: false });
  });
  it('approved: complete only after pickup time', () => {
    expect(availableBookingActions({ status: 'approved', pickupAt: future }, all, now).complete).toBe(false);
    expect(availableBookingActions({ status: 'approved', pickupAt: past }, all, now)).toEqual({ approve: false, reject: false, cancel: true, edit: true, complete: true });
  });
  it('closed bookings offer nothing', () => {
    for (const status of ['rejected', 'cancelled', 'completed']) expect(Object.values(availableBookingActions({ status, pickupAt: past }, all, now)).some(Boolean)).toBe(false);
  });
  it('permissions gate each button (staff without approve/edit sees none of them)', () => {
    expect(availableBookingActions({ status: 'pending', pickupAt: future }, ['booking.handover'], now)).toEqual({ approve: false, reject: false, cancel: false, edit: false, complete: false });
    expect(availableBookingActions({ status: 'pending', pickupAt: future }, ['booking.cancel'], now)).toMatchObject({ cancel: true, approve: false, edit: false });
  });
});

describe('Bangkok datetime-local conversion', () => {
  it('round-trips and uses UTC+7', () => {
    expect(utcToBangkokLocalInput('2026-12-01T02:30:00.000Z')).toBe('2026-12-01T09:30');
    expect(bangkokLocalInputToUtc('2026-12-01T09:30')).toBe('2026-12-01T02:30:00.000Z');
    expect(utcToBangkokLocalInput('2026-12-01T18:00:00.000Z')).toBe('2026-12-02T01:00'); // crosses midnight
  });
  it('rejects malformed input', () => {
    for (const bad of ['', '2026-12-01', '2026-13-01T09:30', '2026-12-01T24:00', '2026-02-30T09:00', "2026-12-01T09:30'; drop"]) expect(bangkokLocalInputToUtc(bad), bad).toBeNull();
  });
});

describe('resolveDashboardRange (Bangkok days)', () => {
  const wed = Date.parse('2026-12-02T10:00:00+07:00'); // Wednesday
  it('today / week (Mon-Sun) / month / year', () => {
    expect(resolveDashboardRange({ range: 'today' }, wed)).toMatchObject({ key: 'today', fromDate: '2026-12-02', toDate: '2026-12-02', from: '2026-12-01T17:00:00.000Z', to: '2026-12-02T17:00:00.000Z' });
    expect(resolveDashboardRange({ range: 'week' }, wed)).toMatchObject({ fromDate: '2026-11-30', toDate: '2026-12-06' });
    expect(resolveDashboardRange({ range: 'month' }, wed)).toMatchObject({ fromDate: '2026-12-01', toDate: '2026-12-31' });
    expect(resolveDashboardRange({ range: 'year' }, wed)).toMatchObject({ fromDate: '2026-01-01', toDate: '2026-12-31' });
  });
  it('Sunday belongs to the week that started the previous Monday', () => {
    expect(resolveDashboardRange({ range: 'week' }, Date.parse('2026-12-06T12:00:00+07:00'))).toMatchObject({ fromDate: '2026-11-30', toDate: '2026-12-06' });
  });
  it('uses Bangkok, not UTC, for "today" just after local midnight', () => {
    const justAfterMidnightBkk = Date.parse('2026-12-02T00:30:00+07:00'); // still Dec 1 in UTC
    expect(resolveDashboardRange({ range: 'today' }, justAfterMidnightBkk).fromDate).toBe('2026-12-02');
  });
  it('December rolls the month end correctly; unknown key => month', () => {
    expect(resolveDashboardRange({ range: 'bogus' }, wed)).toMatchObject({ key: 'month', toDate: '2026-12-31' });
    expect(resolveDashboardRange({ range: 'month' }, Date.parse('2026-02-10T10:00:00+07:00'))).toMatchObject({ fromDate: '2026-02-01', toDate: '2026-02-28' });
  });
  it('custom: inclusive, swaps reversed dates, rejects garbage and > 366 days', () => {
    expect(resolveDashboardRange({ range: 'custom', from: '2026-12-10', to: '2026-12-05' }, wed)).toMatchObject({ key: 'custom', fromDate: '2026-12-05', toDate: '2026-12-10', to: '2026-12-10T17:00:00.000Z' });
    expect(resolveDashboardRange({ range: 'custom', from: 'x', to: 'y' }, wed).key).toBe('month');
    expect(resolveDashboardRange({ range: 'custom', from: '2024-01-01', to: '2026-01-01' }, wed).key).toBe('month');
    expect(resolveDashboardRange({ range: 'custom', from: '2026-02-30', to: '2026-03-01' }, wed).key).toBe('month');
  });
});
