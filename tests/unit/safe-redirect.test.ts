import { describe, expect, it } from 'vitest';
import { safeNextPath } from '@/lib/utils/safe-redirect';

describe('safeNextPath (open-redirect protection)', () => {
  it('keeps same-site relative paths incl. query', () => {
    expect(safeNextPath('/th/cars/abc?pickup=2026-11-20', '/')).toBe('/th/cars/abc?pickup=2026-11-20');
  });
  it.each(['//evil.com', 'https://evil.com', 'http://evil.com/x', '/\\evil.com', 'javascript:alert(1)', 'evil.com', '', '/ok\n/x'])(
    'rejects %j',
    (v) => expect(safeNextPath(v, '/fallback')).toBe('/fallback'),
  );
  it('handles null/undefined', () => {
    expect(safeNextPath(null, '/x')).toBe('/x');
    expect(safeNextPath(undefined)).toBe('/');
  });
});
