'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { requirePermission } from '@/lib/auth/session';
import type { ActionResult } from '@/lib/errors';
import { rateLimit } from '@/lib/rate-limit';
import { phoneSchema } from '@/lib/validations/auth';
import * as customers from '@/services/admin-customer.service';

const field = (f: FormData, k: string) => String(f.get(k) ?? '');
const name = z.string().trim().min(1).max(80);

/** Correct a customer's contact details. Permission + reason + audit are enforced by the database function too. */
export async function updateCustomerAction(f: FormData): Promise<never> {
  const locale = (routing.locales as readonly string[]).includes(field(f, 'locale')) ? field(f, 'locale') : routing.defaultLocale;
  const id = field(f, 'customerId');
  if (!z.uuid().safeParse(id).success) return redirect({ href: '/admin/customers', locale });
  const here = `/admin/customers/${id}`;
  const user = await requirePermission('customer.edit', locale, `/${locale}${here}`);
  if (!rateLimit(`admin-customer:${user.id}`, 30, 10 * 60_000).ok) return redirect({ href: `${here}?error=RATE_LIMITED`, locale });

  const first = name.safeParse(field(f, 'firstName')); const last = name.safeParse(field(f, 'lastName'));
  const rawPhone = field(f, 'phone').trim();
  const phone = rawPhone === '' ? { success: true as const, data: '' } : phoneSchema.safeParse(rawPhone);
  const reason = z.string().trim().min(1).max(500).safeParse(field(f, 'reason'));
  let result: ActionResult;
  if (!reason.success) result = { ok: false, error: 'REASON_REQUIRED' };
  else if (!first.success || !last.success || !phone.success) result = { ok: false, error: 'VALIDATION_FAILED' };
  else {
    try { result = await customers.updateCustomer(id, { firstName: first.data, lastName: last.data, phone: phone.data, reason: reason.data }); }
    catch { result = { ok: false, error: 'UNKNOWN' }; }
  }
  revalidatePath(`/${locale}`, 'layout');
  return redirect({ href: `${here}?${result.ok ? 'ok=1' : `error=${result.error}`}`, locale });
}
