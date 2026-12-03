import { describe, expect, it } from 'vitest';
import { bangkokToUtcIso, formatDate, formatDateTime, formatTHB, formatTime } from '@/lib/utils/datetime';

describe('datetime (Asia/Bangkok, DD/MM/YYYY)', () => {
  it('converts Bangkok wall-clock to UTC', () => {
    expect(bangkokToUtcIso('2026-11-20', '09:30')).toBe('2026-11-20T02:30:00.000Z');
    expect(bangkokToUtcIso('2026-11-20', '00:15')).toBe('2026-11-19T17:15:00.000Z');
  });
  it('rejects impossible dates', () => {
    expect(() => bangkokToUtcIso('2026-13-40', '09:30')).toThrow(RangeError);
  });
  it('formats in Bangkok time regardless of server TZ', () => {
    expect(formatDate('2026-11-19T17:15:00.000Z')).toBe('20/11/2026'); // crosses midnight in Bangkok
    expect(formatTime('2026-11-19T17:15:00.000Z')).toBe('00:15');
    expect(formatDateTime('2026-11-20T02:30:00.000Z')).toBe('20/11/2026 09:30');
  });
  it('formats THB', () => {
    expect(formatTHB(1200, 'en')).toContain('1,200.00');
    expect(formatTHB('2800.5', 'th')).toContain('2,800.50');
  });
});
