-- Phase 8: admin back-office reads. Reuses users/helpers from 01/06/07 (same database).
-- Earlier files changed some roles (and suspended frank), so this file creates its own active staff user: sam = staff (no customer.edit, no booking.approve).
-- carol and dave = admin, erin = super_admin.
-- Expected values are computed as superuser (user_roles/profiles are RLS-filtered for the impersonated user).

insert into t_ids values ('sam', gen_random_uuid());
insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data)
select id, 'sam@example.com', now(), jsonb_build_object('first_name', 'Sam', 'last_name', 'Staff', 'phone', '0855555555') from t_ids where name = 'sam';
update user_roles set role_key = 'staff' where user_id = t_id('sam');

-- 1. nobody but back-office roles may call any of these; anon is denied outright
do $$ begin
  perform t_as(t_id('alice'));
  perform t_expect('select * from admin_list_bookings()', 'FORBIDDEN');
  perform t_expect(format('select admin_booking_detail(%L)', gen_random_uuid()), 'FORBIDDEN');
  perform t_expect(format('select * from admin_booking_timeline(%L)', gen_random_uuid()), 'FORBIDDEN');
  perform t_expect('select * from admin_list_customers()', 'FORBIDDEN');
  perform t_expect(format('select admin_update_customer(%L, %L, %L, %L, %L)', t_id('alice'), 'A', 'B', '0812345678', 'x'), 'FORBIDDEN');
  perform t_expect(format('select admin_dashboard(%L, %L)', now() - interval '7 days', now()), 'FORBIDDEN');
  perform t_reset();
  perform t_anon();
  perform t_expect('select * from admin_list_bookings()', '42501');
  perform t_expect(format('select admin_dashboard(%L, %L)', now() - interval '7 days', now()), '42501');
  perform t_reset();
end $$;

-- 2. booking list: counts, filters, sorting, paging, hostile search text
do $$ declare total bigint; n int; first_ids uuid[]; second_ids uuid[]; ok boolean; begin
  perform t_as(t_id('sam'));   -- staff can view bookings
  select max(total_count), count(*) into total, n from admin_list_bookings(p_limit => 500);
  perform t_assert(total = (select count(*) from bookings) and n = least(total, 200), 'total_count = all bookings; limit clamped to 200 (total ' || total || ', rows ' || n || ')');
  perform t_assert((select count(*) from admin_list_bookings(p_limit => 0)) = 1, 'limit below 1 is raised to 1');
  perform t_assert((select bool_and(customer_name is not null and email like '%@example.com' and car_name is not null) from admin_list_bookings(p_limit => 50)), 'rows carry customer + email + car');

  perform t_assert((select count(*) from admin_list_bookings(p_search => 'Grace', p_limit => 200)) = (select count(*) from bookings where user_id = t_id('grace')), 'search by customer name');
  perform t_assert((select count(*) from admin_list_bookings(p_search => 'heidi@example', p_limit => 200)) = (select count(*) from bookings where user_id = t_id('heidi')), 'search by email');
  perform t_assert((select count(*) from admin_list_bookings(p_search => (select booking_number from bookings order by created_at limit 1))) >= 1, 'search by booking number');
  perform t_assert((select count(*) from admin_list_bookings(p_search => '%')) = 0, 'a literal % is not a wildcard');
  perform t_assert((select count(*) from admin_list_bookings(p_search => '_')) = 0, 'a literal _ is not a wildcard');
  perform t_assert((select count(*) from admin_list_bookings(p_search => '\')) = 0, 'a lone backslash does not break the pattern');
  perform t_assert((select count(*) from admin_list_bookings(p_search => '''; drop table bookings; --')) = 0 and exists (select 1 from bookings), 'injection-looking text matches nothing and harms nothing');

  perform t_assert((select count(*) from admin_list_bookings(p_status => 'cancelled', p_limit => 200)) = (select count(*) from bookings where status = 'cancelled'), 'status filter');
  perform t_assert((select count(*) from admin_list_bookings(p_payment => 'deposit_paid', p_limit => 200)) = (select count(*) from bookings where payment_status = 'deposit_paid'), 'payment filter');
  perform t_assert((select count(*) from admin_list_bookings(p_car => t_car('Toyota Fortuner'), p_limit => 200)) = (select count(*) from bookings where car_id = t_car('Toyota Fortuner')), 'car filter');
  perform t_assert((select bool_and(user_id = t_id('grace')) from admin_list_bookings(p_user => t_id('grace'), p_limit => 200)), 'customer filter');
  perform t_assert((select count(*) from admin_list_bookings(p_from => t_h(299), p_to => t_h(305), p_limit => 200)) = (select count(*) from bookings where pickup_at >= t_h(299) and pickup_at < t_h(305)), 'pickup date range filter [from, to)');

  select bool_and(p <= n2) into ok from (select total_price p, lead(total_price) over (order by rn) n2 from (select total_price, row_number() over () rn from admin_list_bookings(p_sort => 'total_price', p_dir => 'asc', p_limit => 200)) x) y where n2 is not null;
  perform t_assert(coalesce(ok, true), 'sort by total_price asc is ordered');
  select bool_and(p >= n2) into ok from (select created_at p, lead(created_at) over (order by rn) n2 from (select created_at, row_number() over () rn from admin_list_bookings(p_sort => 'bogus; drop', p_dir => 'sideways', p_limit => 200)) x) y where n2 is not null;
  perform t_assert(coalesce(ok, true), 'unknown sort/dir falls back to created_at desc');

  select array_agg(id) into first_ids from admin_list_bookings(p_limit => 5, p_offset => 0);
  select array_agg(id) into second_ids from admin_list_bookings(p_limit => 5, p_offset => 5);
  perform t_assert(not (first_ids && second_ids), 'consecutive pages do not overlap');
  perform t_reset();
end $$;

-- 3. booking detail + timeline (who did what)
do $$ declare b bookings; d jsonb; r int; begin
  select * into b from bookings where user_id = t_id('grace') and status = 'pending' order by created_at limit 1;
  perform t_as(t_id('carol'));
  d := admin_booking_detail(b.id);
  perform t_assert(d->'booking'->>'booking_number' = b.booking_number and d->'customer'->>'email' = 'grace@example.com' and (d->'customer'->>'email_verified')::boolean and d->'car'->>'name' is not null, 'detail has booking, customer (verified) and car');
  perform t_expect(format('select admin_booking_detail(%L)', gen_random_uuid()), 'BOOKING_NOT_FOUND');
  perform t_reset();

  perform t_as(t_id('erin'));
  perform update_booking(b.id, 'customer asked for a later pickup', null, b.pickup_at + interval '1 hour', b.return_at + interval '1 hour', null, 'internal remark');
  perform approve_booking(b.id, 'looks good');
  perform t_reset();
  perform t_as(t_id('sam'));
  select count(*) into r from admin_booking_timeline(b.id);
  perform t_assert(r >= 3, 'timeline has created + revision + approval (' || r || ')');
  perform t_assert((select count(*) from admin_booking_timeline(b.id) where kind = 'revision' and reason = 'customer asked for a later pickup' and old_data ? 'pickup_at' and new_data ? 'pickup_at') = 1, 'revision keeps before/after + reason');
  perform t_assert((select count(*) from admin_booking_timeline(b.id) where kind = 'status' and to_status = 'approved' and actor_name = 'Erin Test') = 1, 'approval attributed to the approver');
  perform t_assert((select (admin_booking_detail(b.id)->>'approved_by_name') = 'Erin Test'), 'detail shows approver name');
  perform t_reset();
end $$;

-- 4. customers
do $$ declare c record; want_customers int := (select count(*) from user_roles where role_key = 'customer');
  want_paid numeric := (select coalesce(sum(case when p.kind = 'payment' then p.amount else -p.amount end), 0) from payments p join bookings b on b.id = p.booking_id where b.user_id = t_id('heidi') and p.review = 'confirmed'); begin
  perform t_as(t_id('sam'));
  perform t_assert((select count(*) from admin_list_customers(p_limit => 200)) = want_customers, 'lists every customer');
  perform t_assert(not exists (select 1 from admin_list_customers(p_limit => 200) where email in ('carol@example.com','dave@example.com','erin@example.com','sam@example.com','frank@example.com')), 'staff accounts are not listed as customers');
  perform t_assert((select count(*) from admin_list_customers(p_search => 'grace@')) = 1, 'search by email');
  perform t_assert((select count(*) from admin_list_customers(p_search => '%')) = 0, 'wildcard is literal');
  select * into c from admin_list_customers(p_id => t_id('heidi'));
  perform t_assert(c.bookings_count = (select count(*) from bookings where user_id = t_id('heidi')) and c.total_paid = want_paid and want_paid > 0, 'heidi: booking count and confirmed paid (deposit)  total_paid=' || coalesce(c.total_paid::text, 'null'));
  perform t_reset();

  -- staff lack customer.edit
  perform t_as(t_id('sam'));
  perform t_expect(format('select admin_update_customer(%L, %L, %L, %L, %L)', t_id('grace'), 'Grace', 'New', '0899999999', 'typo'), 'FORBIDDEN');
  perform t_reset();
  perform t_as(t_id('carol'));
  perform t_expect(format('select admin_update_customer(%L, %L, %L, %L, %L)', t_id('grace'), 'Grace', 'New', '0899999999', ''), 'REASON_REQUIRED');
  perform t_expect(format('select admin_update_customer(%L, %L, %L, %L, %L)', t_id('grace'), 'Grace', 'New', 'not-a-phone', 'fix'), 'VALIDATION_FAILED');
  perform t_expect(format('select admin_update_customer(%L, %L, %L, %L, %L)', t_id('grace'), '', 'New', '0899999999', 'fix'), 'VALIDATION_FAILED');
  perform t_expect(format('select admin_update_customer(%L, %L, %L, %L, %L)', t_id('erin'), 'Hax', 'Hax', '0899999999', 'try super admin'), 'NOT_FOUND');
  perform t_expect(format('select admin_update_customer(%L, %L, %L, %L, %L)', gen_random_uuid(), 'A', 'B', '0899999999', 'nobody'), 'NOT_FOUND');
  perform admin_update_customer(t_id('grace'), ' Grace ', 'Renamed', '081-234-5678', 'customer called to correct surname');
  perform t_reset();
  perform t_assert((select last_name || '|' || phone from profiles where id = t_id('grace')) = 'Renamed|081-234-5678', 'customer updated (trimmed)');
  perform t_assert((select last_name from profiles where id = t_id('erin')) = 'Test', 'super admin profile untouched');
  perform t_assert((select count(*) from admin_activity_logs where action = 'customer.update' and entity_id = t_id('grace')::text and user_id = t_id('carol')
                    and old_value->>'last_name' = 'Test' and new_value->>'last_name' = 'Renamed' and reason like 'customer called%') = 1, 'audit row with who/before/after/reason');
  update profiles set last_name = 'Test', phone = '0899999999' where id = t_id('grace');   -- restore for later files
end $$;

-- 5. dashboard
do $$ declare want_customers int := (select count(*) from user_roles where role_key = 'customer'); d jsonb; f timestamptz := now() - interval '10 days'; t timestamptz := now() + interval '1 day'; bk int; want numeric; avail_before int; avail_after int; begin
  perform t_as(t_id('carol'));
  perform t_expect(format('select admin_dashboard(%L, %L)', t, f), 'INVALID_PERIOD');
  perform t_expect(format('select admin_dashboard(%L, %L)', f, f + interval '500 days'), 'PERIOD_TOO_LONG');
  d := admin_dashboard(f, t);
  select count(*) into bk from bookings where created_at >= f and created_at < t;
  perform t_assert((d->'bookings'->>'total')::int = bk and bk > 0, 'bookings total matches a direct count (' || bk || ')');
  perform t_assert((d->'bookings'->>'pending')::int + (d->'bookings'->>'approved')::int + (d->'bookings'->>'rejected')::int + (d->'bookings'->>'cancelled')::int + (d->'bookings'->>'completed')::int = bk, 'status counts add up');
  perform t_assert((d->'cars'->>'total')::int = (select count(*) from cars where deleted_at is null) and (d->'cars'->>'available')::int + (d->'cars'->>'unavailable')::int = (d->'cars'->>'total')::int, 'car counts consistent');
  perform t_assert((d->'customers'->>'total')::int = want_customers, 'customer total');
  select coalesce(sum(case when kind = 'payment' then amount else -amount end), 0) into want from payments where review = 'confirmed' and paid_at >= f and paid_at < t;
  perform t_assert((d->'money'->>'received')::numeric = want and want > 0, 'received = confirmed payments - refunds (' || want || ')');
  select coalesce(sum(greatest(0, b.total_price - coalesce((select sum(case when p.kind = 'payment' then p.amount else -p.amount end) from payments p where p.booking_id = b.id and p.review = 'confirmed'), 0))), 0)
    into want from bookings b where b.status in ('approved','completed');
  perform t_assert((d->'money'->>'outstanding')::numeric = want, 'outstanding = unpaid part of approved/completed bookings (' || want || ')');
  perform t_assert(jsonb_array_length(d->'series') = 12 and d->>'granularity' = 'day', 'daily series: one point per day (11 days + today = 12)');
  perform t_assert((select sum((e->>'bookings')::int) from jsonb_array_elements(d->'series') e) = bk, 'series bookings sum to the total');
  perform t_assert((select sum((e->>'revenue')::numeric) from jsonb_array_elements(d->'series') e) = (d->'money'->>'received')::numeric, 'series revenue sums to received');
  perform t_assert((select coalesce(sum((e->>'count')::int), 0) from jsonb_array_elements(d->'categories') e) = (select count(*) from bookings where status in ('pending','approved','completed') and created_at >= f and created_at < t), 'category counts = non-rejected, non-cancelled bookings');
  perform t_assert((d->>'utilization_pct')::numeric between 0 and 100, 'utilization is a percentage');

  -- a car in maintenance right now moves from available to unavailable
  avail_before := (d->'cars'->>'available')::int;
  perform t_reset(); perform t_as(t_id('erin'));
  perform create_maintenance(t_car('Toyota Alphard'), now() - interval '1 hour', now() + interval '2 hours', 'brake check');
  perform t_reset(); perform t_as(t_id('carol'));
  avail_after := (admin_dashboard(f, t)->'cars'->>'available')::int;
  perform t_assert(avail_after <= avail_before, 'a car under maintenance is not counted as available (' || avail_before || ' -> ' || avail_after || ')');

  -- month granularity for long periods; labels are YYYY-MM
  d := admin_dashboard(now() - interval '100 days', now());
  perform t_assert(d->>'granularity' = 'month' and (d->'series'->0->>'label') ~ '^[0-9]{4}-[0-9]{2}$' and jsonb_array_length(d->'series') between 4 and 5, 'long period => monthly buckets');
  perform t_reset();

  -- without payment.view the money is withheld everywhere
  insert into user_permission_overrides(user_id, permission_key, granted) values (t_id('sam'), 'payment.view', false);
  perform t_as(t_id('sam'));
  d := admin_dashboard(f, t);
  perform t_assert((d->>'can_see_money')::boolean = false and d->'money' = 'null'::jsonb and not exists (select 1 from jsonb_array_elements(d->'series') e where (e->'revenue') <> 'null'::jsonb), 'no money without payment.view');
  perform t_assert((select total_paid from admin_list_customers(p_id => t_id('heidi'))) is null, 'customer total_paid hidden without payment.view');
  perform t_reset();
  delete from user_permission_overrides where user_id = t_id('sam') and permission_key = 'payment.view';
end $$;
