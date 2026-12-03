import { describe, expect, it } from 'vitest';
import { invalidEnvKeys, publicEnvSchema } from '@/lib/env.schema';

describe('env validation', () => {
  it('reports only variable names', () => {
    const bad = invalidEnvKeys(publicEnvSchema, { NEXT_PUBLIC_SUPABASE_URL: 'not-a-url', NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' });
    expect(bad.sort()).toEqual(['NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_URL']);
  });
  it('passes with valid values', () => {
    expect(
      invalidEnvKeys(publicEnvSchema, {
        NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'x'.repeat(40),
        NEXT_PUBLIC_SITE_URL: 'https://example.com',
      }),
    ).toEqual([]);
  });
});
