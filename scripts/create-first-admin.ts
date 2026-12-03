/**
 * One-time bootstrap of the first Super Admin. Run locally or in CI with the service role key:
 *   FIRST_ADMIN_EMAIL=owner@example.com npm run admin:create-first
 * Sends an invite email (user sets their own password). No password is ever stored in code or env.
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.FIRST_ADMIN_EMAIL?.trim().toLowerCase();
if (!url || !key || !email) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or FIRST_ADMIN_EMAIL');
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: existing } = await supabase.from('user_roles').select('user_id').eq('role_key', 'super_admin').limit(1);
if (existing && existing.length > 0) {
  console.error('A super_admin already exists. Manage admins from /admin/staff instead.');
  process.exit(1);
}

const { data, error } = await supabase.auth.admin.inviteUserByEmail(email, {
  data: { first_name: process.env.FIRST_ADMIN_FIRST_NAME ?? '', last_name: process.env.FIRST_ADMIN_LAST_NAME ?? '' },
  redirectTo: process.env.NEXT_PUBLIC_SITE_URL ? `${process.env.NEXT_PUBLIC_SITE_URL}/th/reset-password` : undefined,
});
if (error || !data.user) {
  console.error('Invite failed:', error?.message);
  process.exit(1);
}

// handle_new_user() created profile + customer role; service role has no JWT so the role-change guard allows this.
const { error: roleErr } = await supabase.from('user_roles').update({ role_key: 'super_admin' }).eq('user_id', data.user.id);
if (roleErr) {
  console.error('Role assignment failed:', roleErr.message);
  process.exit(1);
}
console.log(`Invited ${email} as super_admin. They must accept the invite email to set a password.`);
