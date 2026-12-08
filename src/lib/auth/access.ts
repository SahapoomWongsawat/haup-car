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

/** Validates the JWT with Supabase Auth once per request (React cache); layout, page and header share the result. */
export const getAuthUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  return error ? null : data.user;
});

/** One round of checks per request (React cache). Session validated by Supabase Auth; role/permissions come from the DB. */
export const getAccess = cache(async (): Promise<Access> => {
  const user = await getAuthUser();
  if (!user) return { user: null, role: null, permissions: [], firstName: '', isStaffMember: false };
  const supabase = await createClient();
  const [{ data: role }, { data: perms }, { data: profile }] = await Promise.all([
    supabase.rpc('my_role'),
    supabase.rpc('my_permissions'),
    supabase.from('profiles').select('first_name').eq('id', user.id).maybeSingle(),
  ]);
  const r = (role as Role | null) ?? null;
  return {
    user: { id: user.id, email: user.email ?? null },
    role: r,
    permissions: ((perms as Permission[] | null) ?? []),
    firstName: (profile as { first_name?: string } | null)?.first_name ?? '',
    isStaffMember: r === 'staff' || r === 'admin' || r === 'super_admin',
  };
});
