'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { requirePermission } from '@/lib/auth/session';
import { PERMISSIONS, ROLES, type Permission } from '@/lib/permissions/keys';
import type { ActionResult } from '@/lib/errors';
import * as staff from '@/services/staff.service';

const locale = (f: FormData) => ((routing.locales as readonly string[]).includes(String(f.get('locale'))) ? String(f.get('locale')) : 'th');
const roleSchema = z.enum(ROLES);

/** Forms post here; we redirect back with ?ok=1 or ?error=CODE so no client JS is needed for admin forms. */
async function done(f: FormData, res: ActionResult<unknown>, href: string): Promise<never> {
  revalidatePath('/', 'layout');
  const q = res.ok ? 'ok=1' : `error=${res.error}`;
  return redirect({ href: `${href}${href.includes('?') ? '&' : '?'}${q}`, locale: locale(f) }) as never;
}

export async function grantRoleAction(f: FormData) {
  await requirePermission('staff.manage', locale(f));
  const email = z.email().safeParse(String(f.get('email') ?? '').trim().toLowerCase());
  const role = roleSchema.safeParse(f.get('role'));
  if (!email.success || !role.success || role.data === 'customer') return done(f, { ok: false, error: 'VALIDATION_FAILED' }, '/admin/staff');
  return done(f, await staff.grantRoleByEmail(email.data, role.data), '/admin/staff');
}

export async function setRoleAction(f: FormData) {
  await requirePermission('staff.manage', locale(f));
  const id = z.uuid().safeParse(f.get('userId'));
  const role = roleSchema.safeParse(f.get('role'));
  if (!id.success || !role.success) return done(f, { ok: false, error: 'VALIDATION_FAILED' }, '/admin/staff');
  return done(f, await staff.setRole(id.data, role.data), `/admin/staff/${id.data}`);
}

export async function setActiveAction(f: FormData) {
  await requirePermission('staff.manage', locale(f));
  const id = z.uuid().safeParse(f.get('userId'));
  if (!id.success) return done(f, { ok: false, error: 'VALIDATION_FAILED' }, '/admin/staff');
  const active = f.get('active') === '1';
  const reason = String(f.get('reason') ?? '').trim().slice(0, 500);
  return done(f, await staff.setActive(id.data, active, reason), `/admin/staff/${id.data}`);
}

export async function savePermissionsAction(f: FormData) {
  await requirePermission('staff.manage', locale(f));
  const id = z.uuid().safeParse(f.get('userId'));
  if (!id.success) return done(f, { ok: false, error: 'VALIDATION_FAILED' }, '/admin/staff');
  const state = z.enum(['inherit', 'grant', 'deny']);
  const desired: Partial<Record<Permission, staff.OverrideState>> = {};
  for (const key of PERMISSIONS) {
    const v = state.safeParse(f.get(`perm.${key}`));
    if (v.success) desired[key] = v.data;
  }
  return done(f, await staff.savePermissionOverrides(id.data, desired), `/admin/staff/${id.data}`);
}
