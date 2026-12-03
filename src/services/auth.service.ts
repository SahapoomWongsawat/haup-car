import 'server-only';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { getPublicEnv } from '@/lib/env';
import { mapAuthError } from '@/lib/auth/auth-errors';
import { mapDbError, type ActionResult, type AppErrorCode } from '@/lib/errors';
import { SESSION_ONLY_COOKIE } from '@/lib/supabase/cookies';
import type { LoginInput, RegisterInput } from '@/lib/validations/auth';

const ok = <T,>(data: T): ActionResult<T> => ({ ok: true, data });
const fail = (error: AppErrorCode): ActionResult<never> => ({ ok: false, error });

const callbackUrl = (next: string) => `${getPublicEnv().NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(next)}`;

export async function loginUser(input: LoginInput): Promise<ActionResult<{ role: string }>> {
  const sessionOnly = !input.remember;
  const jar = await cookies();
  if (sessionOnly) jar.set(SESSION_ONLY_COOKIE, '1', { httpOnly: true, sameSite: 'lax', path: '/', secure: process.env.NODE_ENV === 'production' });
  else jar.delete(SESSION_ONLY_COOKIE);

  const supabase = await createClient({ sessionOnly });
  const { error } = await supabase.auth.signInWithPassword({ email: input.email, password: input.password });
  if (error) return fail(mapAuthError(error));

  // Suspended or soft-deleted accounts get no role => refuse and drop the session.
  const { data: role } = await supabase.rpc('my_role');
  if (!role) {
    await supabase.auth.signOut();
    return fail('ACCOUNT_DISABLED');
  }
  return ok({ role: role as string });
}

export async function registerUser(input: RegisterInput, locale: string): Promise<ActionResult<{ needsVerification: boolean }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      // Role is NOT taken from this metadata: handle_new_user() always creates a 'customer'.
      data: { first_name: input.firstName, last_name: input.lastName, phone: input.phone, locale },
      emailRedirectTo: callbackUrl(`/${locale}`),
    },
  });
  if (error) return fail(mapAuthError(error));
  // With email confirmation ON, an existing email returns a user with no identities instead of an error.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return fail('DUPLICATE');
  return ok({ needsVerification: !data.session });
}

export async function requestPasswordReset(email: string, locale: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callbackUrl(`/${locale}/reset-password`) });
  // Only surface rate limiting; otherwise always "sent" so we never reveal which emails exist.
  if (error && mapAuthError(error) === 'RATE_LIMITED') return fail('RATE_LIMITED');
  return ok(undefined);
}

export async function setNewPassword(password: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return fail('INVALID_LINK');
  const { error } = await supabase.auth.updateUser({ password });
  return error ? fail(mapAuthError(error)) : ok(undefined);
}

export async function changePassword(currentPassword: string, password: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) return fail('NOT_AUTHENTICATED');
  const verify = await supabase.auth.signInWithPassword({ email: data.user.email, password: currentPassword });
  if (verify.error) return fail('INVALID_CREDENTIALS');
  const { error } = await supabase.auth.updateUser({ password });
  return error ? fail(mapAuthError(error)) : ok(undefined);
}

export async function changeEmail(email: string, locale: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return fail('NOT_AUTHENTICATED');
  const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: callbackUrl(`/${locale}/profile`) });
  return error ? fail(mapAuthError(error)) : ok(undefined);
}

export async function updateProfile(input: { firstName: string; lastName: string; phone: string; locale: 'th' | 'en' }): Promise<ActionResult> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return fail('NOT_AUTHENTICATED');
  // Column-level grant + RLS: only these four columns of the caller's own row can change.
  const { error } = await supabase
    .from('profiles')
    .update({ first_name: input.firstName, last_name: input.lastName, phone: input.phone, locale: input.locale })
    .eq('id', data.user.id);
  return error ? fail(mapDbError(error)) : ok(undefined);
}

export async function logoutUser(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(SESSION_ONLY_COOKIE);
}
