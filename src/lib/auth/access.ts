import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { Permission, Role } from '@/lib/permissions/keys';

export type Access = {
  user: { id: string; email: string | null } | null;
  role: Role | null;
  permissions: Permission[];
  firstName: string;
  isStaffMember: boolean; // any back-office role
};

/** One round of checks per request (React cache). Session validated by Supabase Auth; role/permissions come from the DB. */
export const getAccess = cache(async (): Promise<Access> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { user: null, role: null, permissions: [], firstName: '', isStaffMember: false };
  const [{ data: role }, { data: perms }, { data: profile }] = await Promise.all([
    supabase.rpc('my_role'),
    supabase.rpc('my_permissions'),
    supabase.from('profiles').select('first_name').eq('id', data.user.id).maybeSingle(),
  ]);
  const r = (role as Role | null) ?? null;
  return {
    user: { id: data.user.id, email: data.user.email ?? null },
    role: r,
    permissions: ((perms as Permission[] | null) ?? []),
    firstName: (profile as { first_name?: string } | null)?.first_name ?? '',
    isStaffMember: r === 'staff' || r === 'admin' || r === 'super_admin',
  };
});
