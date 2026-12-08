'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { bangkokLocalInputToUtc } from '@/lib/admin-bookings';
import { requirePermission } from '@/lib/auth/session';
import { mapDbError } from '@/lib/errors';
import { rateLimit } from '@/lib/rate-limit';
import { createClient } from '@/lib/supabase/server';

const field = (form: FormData, key: string) => String(form.get(key) ?? '');
function localeOf(form: FormData) {
  const locale = field(form, 'locale');
  return (routing.locales as readonly string[]).includes(locale) ? locale : routing.defaultLocale;
}
function paymentAmount(form: FormData) {
  const raw = field(form, 'amount').trim();
  if (!/^(?:\d{1,8}|\d{1,3}(?:,\d{3}){1,2})(\.\d{1,2})?$/.test(raw)) return null;
  const amount = Number(raw.replaceAll(',', ''));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}
function dateValue(form: FormData) { return bangkokLocalInputToUtc(field(form, 'paidAt')); }
function noteValue(form: FormData) { return z.string().trim().max(500).safeParse(field(form, 'note')); }
function returnTo(locale: string, bookingId: string, result: string): never {
  return redirect({ href: `/admin/bookings/${bookingId}?${result}`, locale });
}

async function record(form: FormData, kind: 'payment' | 'refund'): Promise<never> {
  const locale = localeOf(form);
  const bookingId = z.uuid().safeParse(field(form, 'bookingId'));
  if (!bookingId.success) return redirect({ href: '/admin/bookings', locale });
  const permission = kind === 'refund' ? 'payment.refund' : 'payment.record';
  const user = await requirePermission(permission, locale, `/${locale}/admin/bookings/${bookingId.data}`);
  if (!rateLimit(`admin-payment:${user.id}`, 30, 10 * 60_000).ok) return returnTo(locale, bookingId.data, 'error=RATE_LIMITED');
  const amount = paymentAmount(form);
  const method = z.enum(['cash', 'bank_transfer', 'promptpay', 'other']).safeParse(field(form, 'method'));
  const paidAt = dateValue(form);
  const note = noteValue(form);
  if (amount === null) return returnTo(locale, bookingId.data, 'error=INVALID_AMOUNT');
  if (!method.success || !paidAt || !note.success) return returnTo(locale, bookingId.data, 'error=VALIDATION_FAILED');
  const supabase = await createClient();
  const { error } = await supabase.rpc('record_payment', {
    p_booking_id: bookingId.data, p_kind: kind, p_amount: amount, p_method: method.data,
    p_paid_at: paidAt, p_note: note.data || null, p_slip_path: null,
  });
  if (error) return returnTo(locale, bookingId.data, `error=${mapDbError(error)}`);
  revalidatePath(`/${locale}/admin/bookings/${bookingId.data}`);
  revalidatePath(`/${locale}/bookings/${bookingId.data}`);
  return returnTo(locale, bookingId.data, `ok=${kind === 'refund' ? 'refund_recorded' : 'payment_recorded'}`);
}

export async function recordStaffPaymentAction(form: FormData): Promise<never> { return record(form, 'payment'); }
export async function recordRefundAction(form: FormData): Promise<never> { return record(form, 'refund'); }

export async function reviewPaymentAction(form: FormData): Promise<never> {
  const locale = localeOf(form);
  const bookingId = z.uuid().safeParse(field(form, 'bookingId'));
  const paymentId = z.uuid().safeParse(field(form, 'paymentId'));
  if (!bookingId.success) return redirect({ href: '/admin/bookings', locale });
  if (!paymentId.success) return returnTo(locale, bookingId.data, 'error=VALIDATION_FAILED');
  const kind = field(form, 'kind') === 'refund' ? 'refund' : 'payment';
  const permission = kind === 'refund' ? 'payment.refund' : 'payment.review';
  await requirePermission(permission, locale, `/${locale}/admin/bookings/${bookingId.data}`);
  const decision = field(form, 'decision');
  const approve = decision === 'approve';
  const note = z.string().trim().max(500).safeParse(field(form, 'note'));
  if (!['approve', 'reject'].includes(decision) || !note.success || (!approve && !note.data)) return returnTo(locale, bookingId.data, 'error=REASON_REQUIRED');
  const supabase = await createClient();
  const { error } = await supabase.rpc('review_payment', { p_payment_id: paymentId.data, p_approve: approve, p_note: note.data || null });
  if (error) return returnTo(locale, bookingId.data, `error=${mapDbError(error)}`);
  revalidatePath(`/${locale}/admin/bookings/${bookingId.data}`);
  revalidatePath(`/${locale}/bookings/${bookingId.data}`);
  return returnTo(locale, bookingId.data, 'ok=payment_reviewed');
}

export async function amendPaymentAction(form: FormData): Promise<never> {
  const locale = localeOf(form);
  const bookingId = z.uuid().safeParse(field(form, 'bookingId'));
  const paymentId = z.uuid().safeParse(field(form, 'paymentId'));
  if (!bookingId.success) return redirect({ href: '/admin/bookings', locale });
  if (!paymentId.success) return returnTo(locale, bookingId.data, 'error=VALIDATION_FAILED');
  await requirePermission('payment.review', locale, `/${locale}/admin/bookings/${bookingId.data}`);
  const amount = paymentAmount(form);
  const reason = z.string().trim().min(1).max(500).safeParse(field(form, 'reason'));
  if (amount === null) return returnTo(locale, bookingId.data, 'error=INVALID_AMOUNT');
  if (!reason.success) return returnTo(locale, bookingId.data, 'error=VALIDATION_FAILED');
  const supabase = await createClient();
  const { error } = await supabase.rpc('amend_payment', { p_payment_id: paymentId.data, p_amount: amount, p_reason: reason.data });
  if (error) return returnTo(locale, bookingId.data, `error=${mapDbError(error)}`);
  revalidatePath(`/${locale}/admin/bookings/${bookingId.data}`);
  revalidatePath(`/${locale}/bookings/${bookingId.data}`);
  return returnTo(locale, bookingId.data, 'ok=payment_amended');
}
