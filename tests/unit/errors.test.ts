import { describe, expect, it } from 'vitest';
import { APP_ERROR_CODES, httpStatusFor, mapDbError } from '@/lib/errors';

describe('mapDbError', () => {
  it('passes through known SQL codes', () => {
    expect(mapDbError({ message: 'BOOKING_CONFLICT', code: 'HC409' })).toBe('BOOKING_CONFLICT');
    expect(mapDbError({ message: 'OVERPAYMENT', code: 'HC422' })).toBe('OVERPAYMENT');
  });
  it('maps Postgres codes', () => {
    expect(mapDbError({ message: 'permission denied for table bookings', code: '42501' })).toBe('FORBIDDEN');
    expect(mapDbError({ message: 'conflicting key value violates exclusion constraint', code: '23P01' })).toBe('BOOKING_CONFLICT');
    expect(mapDbError({ message: 'duplicate key', code: '23505' })).toBe('DUPLICATE');
  });
  it('never leaks unknown messages', () => {
    expect(mapDbError({ message: 'relation "secret_table" does not exist', code: '42P01' })).toBe('UNKNOWN');
    expect(mapDbError(null)).toBe('UNKNOWN');
  });
  it('has an HTTP status for each code', () => {
    for (const c of APP_ERROR_CODES) expect(httpStatusFor(c)).toBeGreaterThanOrEqual(400);
    expect(httpStatusFor('BOOKING_CONFLICT')).toBe(409);
  });
  it('covers every code raised by the SQL migrations', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const dir = 'supabase/migrations';
    const sql = readdirSync(dir).map((f) => readFileSync(`${dir}/${f}`, 'utf8')).join('\n');
    const raised = new Set([...sql.matchAll(/raise exception '([A-Z_]+)'/g)].map((m) => m[1]));
    raised.delete('%');
    const missing = [...raised].filter((c) => !(APP_ERROR_CODES as readonly string[]).includes(c as string));
    expect(missing).toEqual([]);
  });
});
