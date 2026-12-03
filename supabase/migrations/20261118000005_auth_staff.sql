-- HAUP CAR :: 0005 auth helpers + staff management RPCs

-- Current user's role / permissions (empty when suspended or signed out). Used by route guards & nav.
create function my_role() returns text language sql stable security definer set search_path = public as $$
  select ur.role_key from user_roles ur join profiles p on p.id = ur.user_id
  where ur.user_id = auth.uid() and p.is_active and p.deleted_at is null
$$;

create function my_permissions() returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(k.key order by k.key), '{}') from permissions k where has_permission(k.key)
$$;

-- Admin user lookup (needs auth.users email, which RLS-bound clients cannot read)
create function admin_find_user(p_email text default null, p_id uuid default null)
returns table(user_id uuid, email text, first_name text, last_name text, role_key text, is_active boolean, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require('staff.manage');
  return query
    select p.id, u.email::text, p.first_name, p.last_name, ur.role_key, p.is_active, u.last_sign_in_at
    from profiles p join user_roles ur on ur.user_id = p.id join auth.users u on u.id = p.id
    where (p_id is not null and p.id = p_id) or (p_email is not null and lower(u.email) = lower(trim(p_email)));
end $$;

create function list_staff()
returns table(user_id uuid, email text, first_name text, last_name text, role_key text, is_active boolean, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require('staff.manage');
  return query
    select p.id, u.email::text, p.first_name, p.last_name, ur.role_key, p.is_active, u.last_sign_in_at
    from profiles p join user_roles ur on ur.user_id = p.id join auth.users u on u.id = p.id
    where ur.role_key <> 'customer'
    order by case ur.role_key when 'super_admin' then 0 when 'admin' then 1 else 2 end, p.first_name;
end $$;

create function set_user_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  perform _require('staff.manage');
  if p_user = auth.uid() then raise exception 'CANNOT_CHANGE_OWN_ROLE' using errcode = 'HC403'; end if;
  if not exists (select 1 from roles where key = p_role) then raise exception 'INVALID_ROLE' using errcode = 'HC422'; end if;
  select role_key into v_old from user_roles where user_id = p_user for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'HC404'; end if;
  if (p_role = 'super_admin' or v_old = 'super_admin') and not is_super_admin() then
    raise exception 'ONLY_SUPER_ADMIN_CAN_MANAGE_SUPER_ADMIN' using errcode = 'HC403'; end if;
  update user_roles set role_key = p_role where user_id = p_user;   -- trigger audits + last-super-admin guard
end $$;

create function set_user_active(p_user uuid, p_active boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_role text;
begin
  perform _require('staff.manage');
  if p_user = auth.uid() then raise exception 'CANNOT_MODIFY_SELF' using errcode = 'HC403'; end if;
  select role_key into v_role from user_roles where user_id = p_user;
  if not found then raise exception 'NOT_FOUND' using errcode = 'HC404'; end if;
  if v_role = 'super_admin' and not is_super_admin() then raise exception 'ONLY_SUPER_ADMIN_CAN_MANAGE_SUPER_ADMIN' using errcode = 'HC403'; end if;
  if not p_active and coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED' using errcode = 'HC422'; end if;
  if not p_active and v_role = 'super_admin' and
     (select count(*) from user_roles ur join profiles p on p.id = ur.user_id where ur.role_key = 'super_admin' and p.is_active) <= 1 then
    raise exception 'LAST_SUPER_ADMIN' using errcode = 'HC422'; end if;
  update profiles set is_active = p_active where id = p_user;
  perform _audit(case when p_active then 'user.activate' else 'user.suspend' end, 'user', p_user::text,
                 jsonb_build_object('is_active', not p_active), jsonb_build_object('is_active', p_active), p_reason);
end $$;

-- Replace guard: never allow the last active super admin to be demoted (even via service role / direct SQL)
create or replace function guard_role_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.role_key = 'super_admin' and new.role_key <> 'super_admin' and
     (select count(*) from user_roles ur join profiles p on p.id = ur.user_id where ur.role_key = 'super_admin' and p.is_active) <= 1 then
    raise exception 'LAST_SUPER_ADMIN' using errcode = 'HC422'; end if;
  if tg_op = 'DELETE' and old.role_key = 'super_admin' and auth.uid() is not null then
    raise exception 'FORBIDDEN' using errcode = 'HC403'; end if;
  if auth.uid() is null then return coalesce(new, old); end if;      -- service role / migrations
  if tg_op = 'DELETE' then raise exception 'FORBIDDEN' using errcode = 'HC403'; end if;
  if new.user_id = auth.uid() then raise exception 'CANNOT_CHANGE_OWN_ROLE' using errcode = 'HC403'; end if;
  if not has_permission('staff.manage') then raise exception 'FORBIDDEN' using errcode = 'HC403'; end if;
  if (new.role_key = 'super_admin' or (tg_op = 'UPDATE' and old.role_key = 'super_admin')) and not is_super_admin() then
    raise exception 'ONLY_SUPER_ADMIN_CAN_MANAGE_SUPER_ADMIN' using errcode = 'HC403'; end if;
  new.assigned_by := auth.uid(); new.updated_at := now();
  perform _audit('role.change', 'user_role', new.user_id::text,
                 case when tg_op = 'UPDATE' then jsonb_build_object('role', old.role_key) end,
                 jsonb_build_object('role', new.role_key), null);
  return new;
end $$;

-- Audit per-user permission overrides
create function audit_permission_override() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform _audit('permission.override', 'user_permission',
    coalesce(new.user_id, old.user_id)::text || ':' || coalesce(new.permission_key, old.permission_key),
    case when tg_op <> 'INSERT' then jsonb_build_object('granted', old.granted) end,
    case when tg_op <> 'DELETE' then jsonb_build_object('granted', new.granted) end, null);
  return coalesce(new, old);
end $$;
create trigger trg_audit_overrides after insert or update or delete on user_permission_overrides
  for each row execute function audit_permission_override();

revoke all on function my_role(), my_permissions(), admin_find_user(text, uuid), list_staff(),
  set_user_role(uuid, text), set_user_active(uuid, boolean, text), audit_permission_override()
  from public, anon, authenticated;
grant execute on function my_role(), my_permissions(), admin_find_user(text, uuid), list_staff(),
  set_user_role(uuid, text), set_user_active(uuid, boolean, text) to authenticated;
