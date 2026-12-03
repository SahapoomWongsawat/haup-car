import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/admin';
import { getPublicEnv } from '@/lib/env';
import { mapDbError, type ActionResult, type AppErrorCode } from '@/lib/errors';
import { PERMISSIONS, type Permission } from '@/lib/permissions/keys';

export type StaffRow = {
  user_id: string; email: string; first_name: string; last_name: string;
  role_key: string; is_active: boolean; last_sign_in_at: string | null;
};
export type OverrideState = 'inherit' | 'grant' | 'deny';

const ok = <T,>(data: T): ActionResult<T> => ({ ok: true, data });
const fail = (error: AppErrorCode): ActionResult<never> => ({ ok: false, error });

export async function listStaff(): Promise<StaffRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('list_staff');
  if (error) throw new Error(mapDbError(error));
  return (data ?? []) as StaffRow[];
}

export async function getUserById(id: string): Promise<StaffRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_find_user', { p_id: id });
  if (error) throw new Error(mapDbError(error));
  return ((data ?? []) as StaffRow[])[0] ?? null;
}

export async function getOverrides(userId: string): Promise<Partial<Record<Permission, boolean>>> {
  const supabase = await createClient();
  const { data } = await supabase.from('user_permission_overrides').select('permission_key, granted').eq('user_id', userId);
  return Object.fromEntries((data ?? []).map((r: { permission_key: string; granted: boolean }) => [r.permission_key, r.granted]));
}

export async function getRoleDefaults(roleKey: string): Promise<Set<string>> {
  const supabase = await createClient();
  const { data } = await supabase.from('role_permissions').select('permission_key').eq('role_key', roleKey);
  return new Set((data ?? []).map((r: { permission_key: string }) => r.permission_key));
}

/** Give an existing user (found by email) a back-office role, or invite a new person by email first. */
export async function grantRoleByEmail(email: string, role: string): Promise<ActionResult> {
  const supabase = await createClient();
  // This RPC enforces staff.manage: nothing below runs for unauthorized callers.
  const found = await supabase.rpc('admin_find_user', { p_email: email });
  if (found.error) return fail(mapDbError(found.error));
  let target = ((found.data ?? []) as StaffRow[])[0];

  if (!target) {
    const service = createServiceClient();
    const invited = await service.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${getPublicEnv().NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent('/th/reset-password')}`,
    });
    if (invited.error) return fail('UNKNOWN');
    const again = await supabase.rpc('admin_find_user', { p_id: invited.data.user.id });
    target = ((again.data ?? []) as StaffRow[])[0];
    if (!target) return fail('UNKNOWN');
  }
  return setRole(target.user_id, role);
}

export async function setRole(userId: string, role: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_user_role', { p_user: userId, p_role: role });
  return error ? fail(mapDbError(error)) : ok(undefined);
}

export async function setActive(userId: string, active: boolean, reason?: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_user_active', { p_user: userId, p_active: active, p_reason: reason ?? null });
  return error ? fail(mapDbError(error)) : ok(undefined);
}

/** Apply only the CHANGED overrides so the audit log stays clean. */
export async function savePermissionOverrides(userId: string, desired: Partial<Record<Permission, OverrideState>>): Promise<ActionResult<{ changed: number }>> {
  const supabase = await createClient();
  const current = await getOverrides(userId);
  let changed = 0;
  for (const key of PERMISSIONS) {
    const want = desired[key] ?? 'inherit';
    const have: OverrideState = current[key] === undefined ? 'inherit' : current[key] ? 'grant' : 'deny';
    if (want === have) continue;
    const res =
      want === 'inherit'
        ? await supabase.from('user_permission_overrides').delete().eq('user_id', userId).eq('permission_key', key)
        : await supabase.from('user_permission_overrides').upsert({ user_id: userId, permission_key: key, granted: want === 'grant' }, { onConflict: 'user_id,permission_key' });
    if (res.error) return fail(mapDbError(res.error));
    changed++;
  }
  return ok({ changed });
}
