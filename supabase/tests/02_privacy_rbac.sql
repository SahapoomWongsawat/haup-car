-- Privacy (RLS) and RBAC tests. Depends on data from 01.
do $$ begin
  -- customer sees only own bookings
  perform t_as(t_id('alice'));
  perform t_assert((select count(*) from bookings where user_id <> t_id('alice')) = 0, 'alice sees no foreign bookings');
  perform t_assert((select count(*) from bookings) >= 1, 'alice sees own');
  perform t_assert((select count(*) from payments p join bookings b on b.id = p.booking_id where b.user_id <> t_id('alice')) = 0, 'no foreign payments');
  perform t_assert((select count(*) from profiles where id <> t_id('alice')) = 0, 'alice sees only her profile');
  perform t_assert((select count(*) from notifications where user_id <> t_id('alice')) = 0, 'only own notifications');
  perform t_assert((select count(*) from admin_activity_logs) = 0, 'customers cannot read audit logs');
  perform t_assert((select count(*) from booking_revisions) = 0, 'customers cannot read revisions');
  perform t_assert((select count(*) from my_booking_cars) >= 1, 'my_booking_cars shows own booked cars');
  perform t_expect('select count(*) from car_blocks', '42501');
  perform t_assert((select count(*) from cars) = 0, 'customers cannot read base cars table');
end $$;

do $$ begin
  -- bob (customer) cannot see alice's data
  perform t_as(t_id('bob'));
  perform t_assert((select count(*) from bookings where user_id = t_id('alice')) = 0, 'bob cannot read alice bookings');
  perform t_assert((select count(*) from cars) = 0, 'base cars table hidden from customers (plate privacy)');
  perform t_assert((select count(*) from public_cars) = 4, 'public_cars visible');
  perform t_assert((select count(*) from information_schema.columns where table_name = 'public_cars' and column_name = 'license_plate') = 0, 'no plate in public view');
  -- direct writes are denied
  perform t_expect(format('insert into bookings(booking_number,user_id,car_id,pickup_at,return_at,days,price_per_day,total_price) values (''X'',%L,%L,now(),now()+interval ''1 day'',1,1,1)', t_id('bob'), t_car('Toyota Camry')), '42501');
  perform t_expect(format('update bookings set status = ''approved'' where user_id = %L', t_id('bob')), '42501');
  perform t_expect('update profiles set is_active = false', '42501');
  perform t_expect('insert into payments(booking_id,amount,method,paid_at) select id,1,''cash'',now() from bookings', '42501');
  perform t_expect('delete from admin_activity_logs', '42501');
  -- cannot change own role / escalate (RLS filters to zero rows)
  update user_roles set role_key = 'super_admin' where user_id = t_id('bob');
  perform t_assert((select role_key from user_roles where user_id = t_id('bob')) = 'customer', 'role unchanged');
  perform t_expect(format('insert into user_roles(user_id, role_key) values (%L, ''admin'') on conflict (user_id) do update set role_key = ''admin''', t_id('bob')), 'CANNOT_CHANGE_OWN_ROLE');  -- trigger fires before RLS: both layers deny
  perform t_expect(format('insert into user_permission_overrides values (%L, ''booking.approve'', true)', t_id('bob')), '42501');
  -- own profile edits allowed
  update profiles set first_name = 'Robert' where id = t_id('bob');
  perform t_assert((select first_name from profiles where id = t_id('bob')) = 'Robert', 'can edit own name');
  -- notifications: may mark read, nothing else
  update notifications set read_at = now() where user_id = t_id('bob');
  perform t_expect('update notifications set type = ''x''', '42501');
  perform t_reset();
end $$;

do $$ begin
  -- anon: only public data
  perform t_anon();
  perform t_assert((select count(*) from public_cars) = 4, 'anon sees public cars');
  perform t_expect('select * from bookings', '42501');
  perform t_expect('select * from profiles', '42501');
  perform t_expect('select * from cars', '42501');
  perform t_expect('select * from notifications', '42501');
  perform t_assert((select count(*) from car_categories) = 7, 'anon sees categories');
  perform t_reset();
  -- availability rows expose ONLY time range + kind (no PII columns)
  perform t_assert((select pg_get_function_result(p.oid) from pg_proc p where proname = 'get_car_availability') = 'TABLE(start_at timestamp with time zone, end_at timestamp with time zone, kind text)', 'availability result shape has no PII');
end $$;

-- staff / admin / super admin
do $$ begin
  perform t_as(t_id('dave'));   -- staff
  perform t_assert((select count(*) from bookings) >= 3, 'staff can view bookings');
  perform t_assert((select count(*) from cars) = 4, 'staff can view cars');
  perform t_expect(format('insert into cars(brand,model,name,year,license_plate,category_id,transmission,fuel_type,seats,daily_price) values (''a'',''b'',''c'',2024,''ZZ-1'',%L,''auto'',''petrol'',5,1)', (select id from car_categories limit 1)), '42501');
  update cars set daily_price = 1;   -- RLS: no update policy match
  perform t_assert((select min(daily_price) from cars) > 1, 'staff cannot change prices');
  perform t_assert((select count(*) from admin_activity_logs) = 0, 'staff cannot read audit');
  update user_roles set role_key = 'admin' where user_id = t_id('dave');
  perform t_assert((select role_key from user_roles where user_id = t_id('dave')) = 'staff', 'staff cannot self-promote');
  perform t_assert((select count(*) from admin_calendar_events(t_h(0), t_h(30))) >= 3, 'staff calendar feed');
  perform t_reset();

  perform t_as(t_id('carol'));  -- admin
  perform t_assert((select count(*) from bookings) >= 3, 'admin sees all bookings');
  update cars set daily_price = daily_price + 100 where name = 'Toyota Yaris Ativ';
  perform t_assert((select daily_price from cars where name = 'Toyota Yaris Ativ') = 1300, 'admin can edit cars');
  update user_roles set role_key = 'admin' where user_id = t_id('dave');
  perform t_assert((select count(*) from admin_activity_logs) = 0, 'admin w/o audit.view cannot read logs');
  perform t_reset();
  perform t_assert((select role_key from user_roles where user_id = t_id('dave')) = 'staff', 'admin cannot change roles');

  perform t_as(t_id('erin'));   -- super admin
  perform t_assert((select count(*) from admin_activity_logs) > 5, 'super admin reads audit');
  update user_roles set role_key = 'admin' where user_id = t_id('dave');
  perform t_assert((select role_key from user_roles where user_id = t_id('dave')) = 'admin', 'super admin changes roles');
  update user_roles set role_key = 'staff' where user_id = t_id('erin');   -- RLS: no self-change (0 rows)
  perform t_assert((select role_key from user_roles where user_id = t_id('erin')) = 'super_admin', 'super admin cannot demote self');
  insert into user_permission_overrides values (t_id('dave'), 'audit.view', true);   -- per-user override works
  perform t_reset();
  perform t_assert((select count(*) from admin_activity_logs where action = 'role.change') = 1, 'role change audited');
  perform t_assert(has_permission('audit.view', t_id('dave')), 'override grants permission');
  perform t_assert(not has_permission('staff.manage', t_id('dave')), 'admin lacks staff.manage');
  -- suspended account loses everything
  update profiles set is_active = false where id = t_id('carol');
  perform t_assert(not has_permission('booking.approve', t_id('carol')), 'suspended admin has no permissions');
  update profiles set is_active = true where id = t_id('carol');
end $$;
