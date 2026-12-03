import 'server-only';
import { redirect } from '@/i18n/navigation';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getAccess } from '@/lib/auth/access';
import type { Permission } from '@/lib/permissions/keys';

/** Validates the JWT with Supabase Auth (getUser), never trusts the cookie payload alone. */
export async function getCurrentUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  return error ? null : data.user;
}

export async function requireUser(locale: string, nextPath?: string) {
  const user = await getCurrentUser();
  if (!user) {
    const qs = nextPath ? `?next=${encodeURIComponent(nextPath)}` : '';
    redirect({ href: `/login${qs}`, locale });
  }
  return user!;
}

export async function hasPermission(permission: Permission): Promise<boolean> {
  const a = await getAccess();
  return a.permissions.includes(permission);
}

/** For admin pages/actions. Unauthenticated → login. Authenticated without permission → 404 (don't reveal /admin exists). */
export async function requirePermission(permission: Permission, locale: string, nextPath?: string) {
  const user = await requireUser(locale, nextPath);
  if (!(await hasPermission(permission))) notFound();
  return user;
}
