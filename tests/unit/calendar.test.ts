import { describe, expect, it } from 'vitest';
import { buildMonth, monthKey, monthRange, parseMonthParam, shiftMonth } from '@/lib/calendar';
import { defaultPeriod, parseSearch, searchQuery } from '@/lib/search-params';
import { addDaysToDate, bangkokDateString } from '@/lib/utils/datetime';

const NOW = Date.parse('2026-11-18T05:00:00Z'); // 12:00 Bangkok
const bkk = (s: string) => `${s}+07:00`;

describe('buildMonth (Bangkok days)', () => {
  const nov = { year: 2026, month: 11 };
  it('lays out Nov 2026 (starts Sunday, 30 days)', () => {
    const { leadingBlanks, cells } = buildMonth(nov, [], NOW);
    expect(leadingBlanks).toBe(0);
    expect(cells).toHaveLength(30);
    expect(cells.every((c) => c.status === 'available' && !c.partial)).toBe(true);
    expect(cells[16]!.past).toBe(true);  // 17 Nov ended
    expect(cells[17]!.past).toBe(false); // 18 Nov still in progress
  });
  it('marks fully covered days and partial edge days', () => {
    const { cells } = buildMonth(nov, [{ start: bkk('2026-11-20T10:00:00'), end: bkk('2026-11-23T12:00:00'), kind: 'booked' }], NOW);
    const by = Object.fromEntries(cells.map((c) => [c.day, c]));
    expect(by[19]!.status).toBe('available');
    expect(by[20]).toMatchObject({ status: 'booked', partial: true });
    expect(by[21]).toMatchObject({ status: 'booked', partial: false });
    expect(by[22]).toMatchObject({ status: 'booked', partial: false });
    expect(by[23]).toMatchObject({ status: 'booked', partial: true });
    expect(by[24]!.status).toBe('available');
  });
  it('uses Bangkok midnight, not UTC (a 00:30 Bangkok block belongs to that Bangkok day)', () => {
    const { cells } = buildMonth(nov, [{ start: '2026-11-19T17:30:00Z', end: '2026-11-19T18:30:00Z', kind: 'pending' }], NOW);
    expect(cells[19]).toMatchObject({ day: 20, status: 'pending', partial: true });
    expect(cells[18]!.status).toBe('available');
  });
  it('priority: maintenance > booked > pending; union coverage across blocks', () => {
    const { cells } = buildMonth(nov, [
      { start: bkk('2026-11-25T00:00:00'), end: bkk('2026-11-25T12:00:00'), kind: 'pending' },
      { start: bkk('2026-11-25T12:00:00'), end: bkk('2026-11-26T00:00:00'), kind: 'maintenance' },
    ], NOW);
    expect(cells[24]).toMatchObject({ status: 'maintenance', partial: false });
  });
});

describe('month helpers', () => {
  it('clamps month param to this month … +12', () => {
    expect(parseMonthParam('2026-12', NOW)).toEqual({ year: 2026, month: 12 });
    expect(parseMonthParam('2026-01', NOW)).toEqual({ year: 2026, month: 11 });
    expect(parseMonthParam('2029-01', NOW)).toEqual({ year: 2026, month: 11 });
    expect(parseMonthParam('garbage', NOW)).toEqual({ year: 2026, month: 11 });
    expect(parseMonthParam(undefined, NOW)).toEqual({ year: 2026, month: 11 });
  });
  it('shifts across year boundaries and builds range', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(monthKey({ year: 2026, month: 3 })).toBe('2026-03');
    expect(monthRange({ year: 2026, month: 11 })).toEqual({ fromIso: '2026-10-31T17:00:00.000Z', toIso: '2026-11-30T17:00:00.000Z' });
  });
});

describe('search params', () => {
  it('defaults: tomorrow 09:00 → +3 days (Bangkok)', () => {
    expect(defaultPeriod(NOW)).toEqual({ pickupDate: '2026-11-19', pickupTime: '09:00', returnDate: '2026-11-22', returnTime: '09:00' });
  });
  it('parses a valid period to UTC ISO', () => {
    const s = parseSearch({ pickupDate: '2026-11-20', pickupTime: '09:00', returnDate: '2026-11-22', returnTime: '18:00', category: 'suv' }, NOW);
    expect(s).toMatchObject({ hasPeriod: true, pickupAt: '2026-11-20T02:00:00.000Z', returnAt: '2026-11-22T11:00:00.000Z', category: 'suv' });
    expect(searchQuery(s)).toEqual({ pickupDate: '2026-11-20', pickupTime: '09:00', returnDate: '2026-11-22', returnTime: '18:00' });
  });
  it('flags return <= pickup and ignores garbage', () => {
    expect(parseSearch({ pickupDate: '2026-11-22', pickupTime: '09:00', returnDate: '2026-11-20', returnTime: '09:00' }, NOW).error).toBe('INVALID_PERIOD');
    const g = parseSearch({ pickupDate: ['x'], category: '../../etc', returnTime: '99:99' }, NOW);
    expect(g.hasPeriod).toBe(false); expect(g.category).toBeUndefined();
  });
  it('date helpers', () => {
    expect(addDaysToDate('2026-12-30', 3)).toBe('2027-01-02');
    expect(bangkokDateString('2026-11-18T17:30:00Z')).toBe('2026-11-19');
  });
});
