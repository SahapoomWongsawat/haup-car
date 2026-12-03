-- Phase 3: staff management, my_permissions, last-super-admin guard. Depends on 01/02 data.
do $$ declare n int; begin
  -- my_role / my_permissions
  perform t_as(t_id('frank'));
  perform t_assert(my_role() = 'customer' and cardinality(my_permissions()) = 0, 'customer has no permissions');
  perform t_as(t_id('carol'));
  perform t_assert(my_role() = 'admin' and 'booking.approve' = any (my_permissions()) and not ('staff.manage' = any (my_permissions())), 'admin perms');
  perform t_anon(); perform t_expect('select my_role()', '42501');
  perform t_reset();

  -- staff mgmt is super-admin only by default
  perform t_as(t_id('carol'));
  perform t_expect('select * from list_staff()', 'FORBIDDEN');
  perform t_expect(format('select set_user_role(%L, ''admin'')', t_id('frank')), 'FORBIDDEN');
  perform t_as(t_id('erin'));
  perform t_assert((select count(*) from list_staff()) = 3, 'list_staff returns carol, dave, erin only (no customers)');
  perform t_assert((select email from admin_find_user('FRANK@example.com')) = 'frank@example.com', 'find user by email (case-insens)');
  perform t_expect(format('select set_user_role(%L, ''staff'')', t_id('erin')), 'CANNOT_CHANGE_OWN_ROLE');
  perform t_expect(format('select set_user_role(%L, ''hacker'')', t_id('frank')), 'INVALID_ROLE');
  perform set_user_role(t_id('frank'), 'staff');
  perform t_expect(format('select set_user_active(%L, false)', t_id('frank')), 'REASON_REQUIRED');
  perform t_expect(format('select set_user_active(%L, false, ''x'')', t_id('erin')), 'CANNOT_MODIFY_SELF');
  perform set_user_active(t_id('frank'), false, 'left company');
  perform t_reset();
  perform t_assert((select role_key from user_roles where user_id = t_id('frank')) = 'staff', 'role set');
  perform t_assert(not has_permission('booking.view', t_id('frank')), 'suspended user has no permissions');
  perform t_as(t_id('frank'));
  perform t_assert(my_role() is null and cardinality(my_permissions()) = 0, 'suspended: my_role null');
  perform t_reset();
  perform t_assert((select count(*) from admin_activity_logs where action = 'user.suspend' and reason = 'left company') = 1, 'suspend audited');

  -- delegated staff.manage (override) cannot touch super admins or create them
  insert into user_permission_overrides values (t_id('carol'), 'staff.manage', true);
  perform t_as(t_id('carol'));
  perform t_expect(format('select set_user_role(%L, ''staff'')', t_id('erin')), 'ONLY_SUPER_ADMIN_CAN_MANAGE_SUPER_ADMIN');
  perform t_expect(format('select set_user_role(%L, ''super_admin'')', t_id('bob')), 'ONLY_SUPER_ADMIN_CAN_MANAGE_SUPER_ADMIN');
  perform t_expect(format('select set_user_active(%L, false, ''x'')', t_id('erin')), 'ONLY_SUPER_ADMIN_CAN_MANAGE_SUPER_ADMIN');
  perform t_reset();
  perform t_assert((select count(*) from admin_activity_logs where action = 'permission.override') >= 1, 'override audited');

  -- last active super admin can never be demoted, even by superuser SQL
  perform t_expect(format('update user_roles set role_key = ''admin'' where user_id = %L', t_id('erin')), 'LAST_SUPER_ADMIN');
  perform t_expect(format('select set_user_active(%L, false, ''x'')', t_id('erin')), 'HC403');   -- no auth.uid(): not authenticated path
end $$;
