'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { bangkokLocalInputToUtc } from '@/lib/admin-bookings';
import { requireUser } from '@/lib/auth/session';
import { mapDbError } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';

const MAX_SLIP_SIZE = 5 * 1024 * 1024;
const field = (form: FormData, key: string) => String(form.get(key) ?? '');
function detectedMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-') return 'application/pdf';
  return null;
}

export async function submitPaymentSlipAction(form: FormData): Promise<never> {
  const locale = (routing.locales as readonly string[]).includes(field(form, 'locale')) ? field(form, 'locale') : routing.defaultLocale;
  const bookingId = z.uuid().safeParse(field(form, 'bookingId'));
  if (!bookingId.success) return redirect({ href: '/bookings', locale });
  const href = `/bookings/${bookingId.data}`;
  const user = await requireUser(locale, `/${locale}${href}`);
  const amountText = field(form, 'amount').trim();
  const amount = /^\d{1,8}(\.\d{1,2})?$/.test(amountText) ? Number(amountText) : NaN;
  const method = z.enum(['bank_transfer', 'promptpay']).safeParse(field(form, 'method'));
  const paidAt = bangkokLocalInputToUtc(field(form, 'paidAt'));
  const note = z.string().trim().max(500).safeParse(field(form, 'note'));
  const file = form.get('file');
  if (!Number.isFinite(amount) || amount <= 0 || !method.success || !paidAt || !note.success || !(file instanceof File) || file.size < 1 || file.size > MAX_SLIP_SIZE) {
    return redirect({ href: `${href}?error=VALIDATION_FAILED`, locale });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectedMime(bytes);
  if (!mime) return redirect({ href: `${href}?error=VALIDATION_FAILED`, locale });

  const supabase = await createClient();
  const extension = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg';
  const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from('payment-slips').upload(path, bytes, { contentType: mime, upsert: false });
  if (uploadError) return redirect({ href: `${href}?error=UNKNOWN`, locale });
  const { error } = await supabase.rpc('submit_payment_slip', {
    p_booking_id: bookingId.data, p_amount: amount, p_method: method.data, p_paid_at: paidAt,
    p_slip_path: path, p_note: note.data || null,
  });
  if (error) {
    await supabase.storage.from('payment-slips').remove([path]);
    return redirect({ href: `${href}?error=${mapDbError(error)}`, locale });
  }
  revalidatePath(`/${locale}${href}`);
  revalidatePath(`/${locale}/admin/bookings/${bookingId.data}`);
  return redirect({ href: `${href}?notice=payment_submitted`, locale });
}
