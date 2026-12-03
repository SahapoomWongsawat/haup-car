'use server';

import { headers } from 'next/headers';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { rateLimit } from '@/lib/rate-limit';
import type { ActionResult } from '@/lib/errors';
import { changeEmailSchema, changePasswordSchema, forgotPasswordSchema, loginSchema, profileSchema, registerSchema, resetPasswordSchema } from '@/lib/validations/auth';
import * as auth from '@/services/auth.service';

const MIN = 60_000;
const invalid = (e: { flatten: () => { fieldErrors: Record<string, string[] | undefined> } }): ActionResult<never> => ({
  ok: false,
  error: 'VALIDATION_FAILED',
  fieldErrors: Object.fromEntries(Object.entries(e.flatten().fieldErrors).map(([k, v]) => [k, v ?? []])),
});
const normLocale = (l: string) => ((routing.locales as readonly string[]).includes(l) ? l : routing.defaultLocale);
async function clientIp() {
  const h = await headers();
  return (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? 'unknown').trim();
}

export async function loginAction(raw: unknown): Promise<ActionResult<{ role: string }>> {
  const p = loginSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  const ip = await clientIp();
  // Per IP+email stops password guessing on one account; per IP alone stops one machine trying many emails.
  if (!rateLimit(`login:${ip}:${p.data.email.toLowerCase()}`, 10, 15 * MIN).ok) return { ok: false, error: 'RATE_LIMITED' };
  if (!rateLimit(`login-ip:${ip}`, 30, 15 * MIN).ok) return { ok: false, error: 'RATE_LIMITED' };
  return auth.loginUser(p.data);
}

export async function registerAction(raw: unknown, locale: string): Promise<ActionResult<{ needsVerification: boolean }>> {
  const p = registerSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  if (!rateLimit(`register:${await clientIp()}`, 5, 60 * MIN).ok) return { ok: false, error: 'RATE_LIMITED' };
  return auth.registerUser(p.data, normLocale(locale));
}

export async function forgotPasswordAction(raw: unknown, locale: string): Promise<ActionResult> {
  const p = forgotPasswordSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  if (!rateLimit(`forgot:${await clientIp()}`, 5, 60 * MIN).ok) return { ok: false, error: 'RATE_LIMITED' };
  return auth.requestPasswordReset(p.data.email, normLocale(locale));
}

export async function resetPasswordAction(raw: unknown): Promise<ActionResult> {
  const p = resetPasswordSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  if (!rateLimit(`reset:${await clientIp()}`, 10, 15 * MIN).ok) return { ok: false, error: 'RATE_LIMITED' };
  return auth.setNewPassword(p.data.password);
}

export async function updateProfileAction(raw: unknown): Promise<ActionResult> {
  const p = profileSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  return auth.updateProfile(p.data);
}

export async function changePasswordAction(raw: unknown): Promise<ActionResult> {
  const p = changePasswordSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  if (!rateLimit(`chpw:${await clientIp()}`, 10, 15 * MIN).ok) return { ok: false, error: 'RATE_LIMITED' };
  return auth.changePassword(p.data.currentPassword, p.data.password);
}

export async function changeEmailAction(raw: unknown, locale: string): Promise<ActionResult> {
  const p = changeEmailSchema.safeParse(raw);
  if (!p.success) return invalid(p.error);
  if (!rateLimit(`chemail:${await clientIp()}`, 5, 60 * MIN).ok) return { ok: false, error: 'RATE_LIMITED' };
  return auth.changeEmail(p.data.email, normLocale(locale));
}

export async function logoutAction(formData: FormData): Promise<void> {
  await auth.logoutUser();
  redirect({ href: '/', locale: normLocale(String(formData.get('locale') ?? 'th')) });
}