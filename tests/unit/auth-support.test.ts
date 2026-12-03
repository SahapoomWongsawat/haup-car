import { beforeEach, describe, expect, it } from 'vitest';
import { _resetRateLimitsForTests, rateLimit } from '@/lib/rate-limit';
import { mapAuthError } from '@/lib/auth/auth-errors';
import { applySessionPolicy } from '@/lib/supabase/cookies';
import { changePasswordSchema, forgotPasswordSchema, profileSchema, resetPasswordSchema } from '@/lib/validations/auth';

describe('rateLimit', () => {
  beforeEach(() => _resetRateLimitsForTests());
  it('allows up to the limit then blocks until the window resets', () => {
    for (let i = 0; i < 3; i++) expect(rateLimit('k', 3, 1000, 0).ok).toBe(true);
    const blocked = rateLimit('k', 3, 1000, 10);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterMs).toBe(990);
    expect(rateLimit('k', 3, 1000, 1001).ok).toBe(true);
  });
  it('isolates keys', () => {
    rateLimit('a', 1, 1000, 0);
    expect(rateLimit('b', 1, 1000, 0).ok).toBe(true);
  });
});

describe('mapAuthError', () => {
  it.each([
    ['invalid_credentials', 'INVALID_CREDENTIALS'], ['email_not_confirmed', 'EMAIL_NOT_CONFIRMED'], ['weak_password', 'WEAK_PASSWORD'],
    ['user_already_exists', 'DUPLICATE'], ['over_email_send_rate_limit', 'RATE_LIMITED'], ['otp_expired', 'INVALID_LINK'], ['whatever', 'UNKNOWN'],
  ])('%s -> %s', (code, expected) => expect(mapAuthError({ code })).toBe(expected));
  it('429 without code is rate limited; provider messages never leak', () => {
    expect(mapAuthError({ status: 429, message: 'secret internals' })).toBe('RATE_LIMITED');
    expect(mapAuthError({ message: 'secret internals' })).toBe('UNKNOWN');
  });
});

describe('applySessionPolicy (remember me)', () => {
  it('strips persistence when session-only', () => {
    expect(applySessionPolicy({ maxAge: 3600, expires: new Date(), path: '/' } as never, true)).toEqual({ path: '/' });
  });
  it('keeps options when remembered, and never breaks cookie deletion', () => {
    expect(applySessionPolicy({ maxAge: 3600 }, false)).toEqual({ maxAge: 3600 });
    expect(applySessionPolicy({ maxAge: 0 }, true)).toEqual({ maxAge: 0 });
    expect(applySessionPolicy(undefined, true)).toBeUndefined();
  });
});

describe('auth form schemas', () => {
  it('forgot password normalises email', () => expect(forgotPasswordSchema.parse({ email: ' A@B.CO ' }).email).toBe('a@b.co'));
  it('reset requires matching strong passwords', () => {
    expect(resetPasswordSchema.safeParse({ password: 'abcd1234', confirmPassword: 'abcd1234' }).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ password: 'abcd1234', confirmPassword: 'abcd12345' }).success).toBe(false);
  });
  it('change password needs the current password', () => {
    expect(changePasswordSchema.safeParse({ currentPassword: '', password: 'abcd1234', confirmPassword: 'abcd1234' }).success).toBe(false);
  });
  it('profile locale is restricted', () => {
    const ok = { firstName: 'a', lastName: 'b', phone: '0812345678', locale: 'th' };
    expect(profileSchema.safeParse(ok).success).toBe(true);
    expect(profileSchema.safeParse({ ...ok, locale: 'fr' }).success).toBe(false);
  });
});
