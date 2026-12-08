'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { requirePermission } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';

export async function retryEmailAction(form: FormData): Promise<never> {
  const rawLocale = String(form.get('locale') ?? '');
  const locale = (routing.locales as readonly string[]).includes(rawLocale) ? rawLocale : routing.defaultLocale;
  await requirePermission('notification.manage', locale, `/${locale}/admin/notifications`);
  const id = z.uuid().safeParse(String(form.get('id') ?? ''));
  if (!id.success) return redirect({ href: '/admin/notifications?error=INVALID_INPUT', locale });
  const supabase = await createClient();
  const { error } = await supabase.rpc('retry_email_notification', { p_log_id: id.data });
  revalidatePath(`/${locale}/admin/notifications`);
  return redirect({ href: `/admin/notifications?${error ? 'error=RETRY_FAILED' : 'ok=1'}`, locale });
}
