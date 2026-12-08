'use server';

import { createClient } from '@/lib/supabase/server';
import { requirePermission } from '@/lib/auth/session';
import { revalidatePath } from 'next/cache';
import { mapDbError } from '@/lib/errors';
import type { ActionResult } from '@/lib/errors';
import { createServiceClient } from '@/lib/supabase/admin';
import { encryptDocumentNumber, maskDocumentNumber } from '@/lib/documents/encryption';

const MAX_SIZE = 5 * 1024 * 1024;
function detectedMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-') return 'application/pdf';
  return null;
}

export async function uploadIdentityDocument(form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'NOT_AUTHENTICATED' };
  const type = String(form.get('type'));
  const side = String(form.get('side'));
  const file = form.get('file');
  const expiry = String(form.get('expiry') ?? '');
  const documentNumber = String(form.get('documentNumber') ?? '').trim();
  const issuingCountry = String(form.get('issuingCountry') ?? '').trim().toUpperCase();
  const locale = String(form.get('locale') ?? 'th');
  const consentAccepted = form.get('consent') === 'yes';
  if (!['driving_license', 'identity', 'passport'].includes(type) || side !== 'front' || !(file instanceof File)) return { ok: false, error: 'VALIDATION_FAILED' };
  if (!consentAccepted) return { ok: false, error: 'DOCUMENT_CONSENT_REQUIRED' };
  if (!['th','en'].includes(locale) || documentNumber.length < 1 || documentNumber.length > 100) return { ok: false, error: 'INVALID_DOCUMENT_METADATA' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || Number.isNaN(Date.parse(`${expiry}T00:00:00Z`))) return { ok: false, error: 'VALIDATION_FAILED' };
  if (file.size < 1 || file.size > MAX_SIZE) return { ok: false, error: 'VALIDATION_FAILED' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectedMime(bytes);
  if (!mime) return { ok: false, error: 'VALIDATION_FAILED' };
  const { data: profile, error: profileError } = await supabase.from('profiles').select('customer_type').eq('id', user.id).single();
  if (profileError || !profile) return { ok: false, error: mapDbError(profileError) };
  if ((profile?.customer_type === 'thai' && type === 'passport') || (profile?.customer_type === 'foreign' && type === 'identity')) return { ok: false, error: 'VALIDATION_FAILED' };
  if (profile.customer_type === 'foreign' && (!['driving_license','passport'].includes(type) || !/^[A-Z]{2}$/.test(issuingCountry))) return { ok: false, error: 'INVALID_DOCUMENT_METADATA' };
  if (profile.customer_type === 'thai' && issuingCountry) return { ok: false, error: 'INVALID_DOCUMENT_METADATA' };
  const { data: outstanding, error: pendingError } = await supabase.from('customer_documents').select('id,status').eq('user_id', user.id).eq('type', type).eq('side', side).in('status', ['pending','approved']).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (pendingError) return { ok: false, error: mapDbError(pendingError) };
  if (outstanding?.status === 'approved') return { ok: false, error: 'DOCUMENT_LOCKED_AFTER_VERIFICATION' };
  if (outstanding?.status === 'pending') return { ok: false, error: 'DOCUMENT_ALREADY_PENDING' };
  let encryptedNumber: string;
  try { encryptedNumber = encryptDocumentNumber(documentNumber); }
  catch { return { ok: false, error: 'DOCUMENT_ENCRYPTION_NOT_CONFIGURED' }; }
  const ext = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg';
  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
  const { error: uploadError } = await supabase.storage.from('customer-documents').upload(path, bytes, { contentType: mime, upsert: false });
  if (uploadError) return { ok: false, error: 'UNKNOWN' };
  const trustedDb = createServiceClient();
  const { error } = await trustedDb.rpc('register_customer_document_for_user', {
    p_user_id: user.id,
    p_type: type,
    p_storage_path: path,
    p_mime_type: mime,
    p_size_bytes: file.size,
    p_expiry_date: expiry,
    p_issuing_country: issuingCountry || null,
    p_doc_number_ciphertext: encryptedNumber,
    p_doc_number_masked: maskDocumentNumber(documentNumber),
    p_consent_version: 'identity-docs-2026-12-08-v1',
    p_consent_locale: locale,
  });
  if (error) {
    await supabase.storage.from('customer-documents').remove([path]);
    return { ok: false, error: mapDbError(error) };
  }
  return { ok: true, data: undefined };
}

export async function setCustomerType(type: 'thai' | 'foreign'): Promise<ActionResult> {
  if (type !== 'thai' && type !== 'foreign') return { ok: false, error: 'VALIDATION_FAILED' };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'NOT_AUTHENTICATED' };
  const { count, error: countError } = await supabase.from('customer_documents').select('id', { count: 'exact', head: true }).eq('user_id', user.id);
  if (countError) return { ok: false, error: mapDbError(countError) };
  if (count === null) return { ok: false, error: 'UNKNOWN' };
  if (count > 0) return { ok: false, error: 'CUSTOMER_TYPE_LOCKED' };
  const { data, error } = await supabase.from('profiles').update({ customer_type: type }).eq('id', user.id).select('customer_type').maybeSingle();
  if (error) return { ok: false, error: mapDbError(error) };
  if (data?.customer_type !== type) return { ok: false, error: 'FORBIDDEN' };
  revalidatePath('/th/profile');
  revalidatePath('/en/profile');
  return { ok: true, data: undefined };
}

export async function reviewIdentityDocument(form: FormData): Promise<void> {
  const id = String(form.get('id') ?? '');
  const approved = form.get('decision') === 'approve';
  const reason = String(form.get('reason') ?? '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(id) || (!approved && !reason)) return;
  await requirePermission('document.review', 'th', '/th/admin/documents');
  const supabase = await createClient();
  const { error } = await supabase.rpc('review_customer_document', { p_id: id, p_approved: approved, p_reason: reason || null });
  if (error) throw new Error(`DOCUMENT_REVIEW_FAILED:${error.code ?? 'UNKNOWN'}`);
  revalidatePath('/th/admin/documents');
  revalidatePath('/en/admin/documents');
  revalidatePath('/th/profile');
  revalidatePath('/en/profile');
}
