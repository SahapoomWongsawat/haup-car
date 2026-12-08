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
function localeFrom(form: FormData) {
  const locale = field(form, 'locale');
  return (routing.locales as readonly string[]).includes(locale) ? locale : routing.defaultLocale;
}
function back(locale: string, result: string): never {
  return redirect({ href: `/admin/maintenance?${result}`, locale });
}

export async function createMaintenanceAction(form: FormData): Promise<never> {
  const locale = localeFrom(form);
  const user = await requirePermission('maintenance.manage', locale, `/${locale}/admin/maintenance`);
  if (!rateLimit(`maintenance:${user.id}`, 10, 10 * 60_000).ok) back(locale, 'error=RATE_LIMITED');

  const carId = z.uuid().safeParse(field(form, 'carId'));
  const startAt = bangkokLocalInputToUtc(field(form, 'startAt'));
  const endAt = bangkokLocalInputToUtc(field(form, 'endAt'));
  const description = z.string().trim().min(1).max(500).safeParse(field(form, 'description'));
  if (!carId.success || !startAt || !endAt || !description.success || endAt <= startAt) back(locale, 'error=INVALID_PERIOD');

  const supabase = await createClient();
  const { error } = await supabase.rpc('create_maintenance', {
    p_car_id: carId.data, p_start: startAt, p_end: endAt, p_description: description.data,
  });
  if (error) back(locale, `error=${mapDbError(error)}`);
  revalidatePath(`/${locale}`, 'layout');
  back(locale, 'ok=1');
}

export async function setMaintenanceStatusAction(form: FormData): Promise<never> {
  const locale = localeFrom(form);
  const user = await requirePermission('maintenance.manage', locale, `/${locale}/admin/maintenance`);
  if (!rateLimit(`maintenance:${user.id}`, 20, 10 * 60_000).ok) back(locale, 'error=RATE_LIMITED');

  const id = z.uuid().safeParse(field(form, 'id'));
  const status = z.enum(['in_progress', 'completed', 'cancelled']).safeParse(field(form, 'status'));
  if (!id.success || !status.success) back(locale, 'error=VALIDATION_FAILED');
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_maintenance_status', { p_id: id.data, p_status: status.data });
  if (error) back(locale, `error=${mapDbError(error)}`);
  revalidatePath(`/${locale}`, 'layout');
  back(locale, 'ok=1');
}
