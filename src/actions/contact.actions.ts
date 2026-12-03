'use server';
import { createHash } from 'node:crypto';
import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { contactSchema, type ContactField } from '@/lib/validations/contact';

export type ContactState = {
  status: 'idle' | 'ok' | 'error';
  code?: 'invalid' | 'rate' | 'generic';
  fieldErrors?: Partial<Record<ContactField, string>>;
};

export async function submitContact(_prev: ContactState, fd: FormData): Promise<ContactState> {
  if (String(fd.get('website') ?? '') !== '') return { status: 'ok' }; // honeypot: pretend success

  const parsed = contactSchema.safeParse({
    name: fd.get('name') ?? '', email: fd.get('email') ?? '',
    phone: fd.get('phone') ?? '', message: fd.get('message') ?? '',
  });
  if (!parsed.success) {
    const fieldErrors: Partial<Record<ContactField, string>> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path[0] as ContactField] ??= i.message;
    return { status: 'error', code: 'invalid', fieldErrors };
  }

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || '';
  const ipHash = ip ? createHash('sha256').update(`haup-contact:${ip}`).digest('hex') : null;
  const locale = fd.get('locale') === 'en' ? 'en' : 'th';

  const supabase = await createClient();
  const { error } = await supabase.rpc('submit_contact_message', {
    p_name: parsed.data.name, p_email: parsed.data.email, p_phone: parsed.data.phone,
    p_message: parsed.data.message, p_locale: locale, p_ip_hash: ipHash,
  });
  if (error) return { status: 'error', code: error.message.includes('RATE_LIMITED') ? 'rate' : 'generic' };
  return { status: 'ok' };
}