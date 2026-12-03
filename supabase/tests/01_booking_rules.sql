-- Booking, conflict, payments, maintenance, audit rules. Runs as superuser, impersonating users via SET ROLE.
create function t_as(p_uid uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), false); execute 'set role authenticated'; end $$;
create function t_anon() returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '', false); execute 'set role anon'; end $$;
create function t_reset() returns void language plpgsql as $$ begin execute 'reset role'; end $$;
create function t_assert(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin if p_ok is not true then raise exception 'ASSERT FAILED: %', p_msg; end if; end $$;
-- run SQL, require it to fail with message OR sqlstate = p_expected
create function t_expect(p_sql text, p_expected text) returns void language plpgsql as $$
begin
  begin execute p_sql;
  exception when others then
    if sqlerrm = p_expected or sqlstate = p_expected then return; end if;
    raise exception 'ASSERT FAILED: expected [%] got [% / %] for: %', p_expected, sqlstate, sqlerrm, p_sql;
  end;
  raise exception 'ASSERT FAILED: expected [%] but statement succeeded: %', p_expected, p_sql;
end $$;
create function t_h(n numeric) returns timestamptz language sql stable as $$
  select date_trunc('hour', now()) + make_interval(hours => (n * 24)::int) $$;   -- n days from now, on the hour

create table t_ids (name text primary key, id uuid);
insert into t_ids select n, gen_random_uuid() from unnest(array['alice','bob','carol','dave','erin','frank']) n;
insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data)
select id, name || '@example.com', case when name = 'frank' then null else now() end,
       jsonb_build_object('first_name', initcap(name), 'last_name', 'Test', 'phone', '0812345678', 'role', 'super_admin')  -- hostile metadata must be ignored
from t_ids;
update user_roles set role_key = 'admin'       where user_id = (select id from t_ids where name = 'carol');
update user_roles set role_key = 'staff'       where user_id = (select id from t_ids where name = 'dave');
update user_roles set role_key = 'super_admin' where user_id = (select id from t_ids where name = 'erin');
create function t_id(p text) returns uuid language sql stable as $$ select id from t_ids where name = p $$;
create function t_car(p text) returns uuid language sql stable security definer as $$ select id from cars where name = p $$;

-- 0. signup trigger: role never comes from client metadata
do $$ begin
  perform t_assert((select role_key from user_roles where user_id = t_id('alice')) = 'customer', 'metadata role must be ignored');
  perform t_assert((select phone from profiles where id = t_id('alice')) = '0812345678', 'phone copied');
end $$;

-- 1. create booking, number format, pricing
do $$ declare b bookings; begin
  perform t_as(t_id('alice'));
  b := create_booking(t_car('Toyota Camry'), t_h(2), t_h(5), 'hello');
  perform t_reset();
  perform t_assert(b.booking_number ~ '^HC-[0-9]{8}-[0-9]{6}$', 'booking number format: ' || b.booking_number);
  perform t_assert(b.status = 'pending' and b.payment_status = 'unpaid', 'pending/unpaid');
  perform t_assert(b.days = 3 and b.total_price = 8400 and b.deposit_amount = 2520, 'price 3d x 2800, deposit 30%');
  perform t_assert(b.booking_number like 'HC-' || to_char(now() at time zone 'Asia/Bangkok', 'YYYYMMDD') || '-%', 'Bangkok date in number');
end $$;

-- 2. pending locks; buffer enforced; adjacent after buffer OK
do $$ declare b bookings; begin
  perform t_as(t_id('bob'));
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Camry'), t_h(3), t_h(4)), 'BOOKING_CONFLICT');
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Camry'), t_h(1), t_h(3)), 'BOOKING_CONFLICT');
  -- alice returns at t_h(5); 120-min buffer => bob at +60min conflicts
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Camry'), t_h(5) + interval '60 minutes', t_h(6)), 'BOOKING_CONFLICT');
  b := create_booking(t_car('Toyota Camry'), t_h(5) + interval '120 minutes', t_h(6));   -- exactly at buffer end: allowed
  perform t_reset();
  perform t_assert(b.status = 'pending', 'adjacent booking allowed after buffer');
  perform t_assert((select count(distinct booking_number) from bookings) = 2, 'unique numbers');
end $$;

-- 3. validation + auth
do $$ begin
  perform t_as(t_id('bob'));
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Camry'), t_h(9), t_h(8)), 'INVALID_PERIOD');
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Camry'), now() + interval '10 minutes', t_h(8)), 'PICKUP_TOO_SOON');
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Camry'), t_h(20), t_h(200)), 'PERIOD_TOO_LONG');
  perform t_expect(format('select create_booking(%L, %L, %L)', gen_random_uuid(), t_h(9), t_h(10)), 'CAR_NOT_FOUND');
  perform t_as(t_id('frank'));
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Camry'), t_h(30), t_h(31)), 'EMAIL_NOT_VERIFIED');
  perform t_anon();
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Camry'), t_h(30), t_h(31)), '42501');  -- anon has no EXECUTE
  perform t_reset();
end $$;

-- 4. approval permissions; approve keeps lock; reject releases
do $$ declare a uuid; b uuid; begin
  select id into a from bookings where user_id = t_id('alice');
  select id into b from bookings where user_id = t_id('bob') and pickup_at = t_h(5) + interval '120 minutes';
  perform t_as(t_id('alice'));  perform t_expect(format('select approve_booking(%L)', a), 'FORBIDDEN');
  perform t_as(t_id('dave'));   perform t_expect(format('select approve_booking(%L)', a), 'FORBIDDEN');   -- staff
  perform t_as(t_id('carol'));
  perform approve_booking(a, 'ok');
  perform t_assert((select status from bookings where id = a) = 'approved', 'approved');
  perform t_assert((select approved_by from bookings where id = a) = t_id('carol'), 'approver saved');
  perform t_expect(format('select approve_booking(%L)', a), 'INVALID_STATUS');
  perform t_expect(format('select reject_booking(%L, %L)', b, ''), 'REASON_REQUIRED');
  perform t_as(t_id('bob'));    -- approved still locks the days
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Camry'), t_h(3), t_h(4)), 'BOOKING_CONFLICT');
  perform t_as(t_id('carol'));
  perform reject_booking(b, 'documents missing');
  perform t_reset();
  perform t_assert((select count(*) from booking_status_history where booking_id = b) = 2, 'status history rows');
  perform t_assert((select count(*) from admin_activity_logs where action in ('booking.approve','booking.reject')) = 2, 'audit rows');
  perform t_assert((select count(*) from car_blocks where active) = 1, 'rejected booking released its lock');
end $$;

do $$ begin  -- slot after rejection is free again (bob's own old window is released)
  perform t_as(t_id('bob'));
  perform create_booking(t_car('Toyota Camry'), t_h(5) + interval '120 minutes', t_h(6));
  perform t_reset();
end $$;

-- 5. cancel rules
do $$ declare a uuid; x bookings; begin
  select id into a from bookings where user_id = t_id('alice');
  perform t_as(t_id('bob'));
  perform t_expect(format('select cancel_booking(%L)', a), 'BOOKING_NOT_FOUND');          -- other customer's booking: no leak
  perform t_as(t_id('alice'));
  x := create_booking(t_car('Toyota Yaris Ativ'), now() + interval '3 hours', now() + interval '2 days', null);
  perform t_expect(format('select cancel_booking(%L)', x.id), 'CANCEL_WINDOW_PASSED');
  x := cancel_booking(a, 'change of plan');                                              -- >24h away: ok
  perform t_reset();
  perform t_assert(x.status = 'cancelled' and x.cancelled_by = t_id('alice'), 'customer cancel');
  perform t_as(t_id('carol'));
  perform t_expect(format('select cancel_booking(%L)', (select id from bookings where user_id = t_id('alice') and car_id = t_car('Toyota Yaris Ativ'))), 'REASON_REQUIRED');
  perform cancel_booking((select id from bookings where user_id = t_id('alice') and car_id = t_car('Toyota Yaris Ativ')), 'customer called');
  perform t_reset();
  perform t_assert((select count(*) from car_blocks where active) = 1, 'only bob''s booking holds a lock now');
end $$;

-- 6. admin update: conflict rejected + unchanged; success writes revision & audit
do $$ declare a uuid; bk bookings; begin
  perform t_as(t_id('alice'));
  perform create_booking(t_car('Toyota Fortuner'), t_h(2), t_h(4));
  perform create_booking(t_car('Toyota Fortuner'), t_h(10), t_h(12));
  perform t_reset();
  select id into a from bookings where user_id = t_id('alice') and car_id = t_car('Toyota Fortuner') and pickup_at = t_h(10);
  perform t_as(t_id('dave'));
  perform t_expect(format('select update_booking(%L, %L)', a, 'x'), 'FORBIDDEN');
  perform t_as(t_id('carol'));
  perform t_expect(format('select update_booking(%L, %L, null, %L, %L)', a, 'move', t_h(3), t_h(11)), 'BOOKING_CONFLICT');
  perform t_expect(format('select update_booking(%L, %L, null, %L, %L)', a, '', t_h(10), t_h(13)), 'REASON_REQUIRED');
  perform t_assert((select pickup_at from bookings where id = a) = t_h(10), 'failed edit left booking unchanged');
  bk := update_booking(a, 'customer asked to extend', null, t_h(10), t_h(13));
  perform t_reset();
  perform t_assert(bk.days = 3 and bk.total_price = 9600, 'repriced 3d x 3200');
  perform t_assert((select count(*) from booking_revisions where booking_id = a) = 1, 'revision stored');
  perform t_assert((select old_data ->> 'total_price' from booking_revisions where booking_id = a)::numeric = 6400, 'old value kept');
  perform t_assert((select count(*) from admin_activity_logs where action = 'booking.update' and reason = 'customer asked to extend') = 1, 'audit');
end $$;

-- 7. maintenance blocking (both directions) + public availability kinds
do $$ declare m maintenance_periods; begin
  perform t_as(t_id('dave'));
  perform t_expect(format('select create_maintenance(%L, %L, %L, %L)', t_car('Toyota Fortuner'), t_h(20), t_h(21), 'x'), 'FORBIDDEN');
  perform t_as(t_id('carol'));
  perform t_expect(format('select create_maintenance(%L, %L, %L, %L)', t_car('Toyota Fortuner'), t_h(1), t_h(3), 'oil'), 'MAINTENANCE_CONFLICT');  -- hits pending booking
  m := create_maintenance(t_car('Toyota Fortuner'), t_h(6), t_h(8), 'brakes');
  perform t_assert((select count(*) from find_block_conflicts(t_car('Toyota Fortuner'), t_h(1), t_h(3))) = 1, 'conflict finder works for admin');
  perform t_as(t_id('alice'));
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Fortuner'), t_h(7), t_h(9)), 'BOOKING_CONFLICT');   -- maintenance blocks booking
  perform t_anon();
  perform t_assert((select count(*) from get_car_availability(t_car('Toyota Fortuner'), t_h(0), t_h(30)) where kind = 'maintenance') = 1, 'public sees maintenance kind');
  perform t_assert((select count(*) from get_car_availability(t_car('Toyota Fortuner'), t_h(0), t_h(30)) where kind = 'pending') = 2, 'public sees pending kind');
  perform t_assert(not exists (select 1 from search_available_cars(t_h(7), t_h(8)) where name = 'Toyota Fortuner'), 'search excludes blocked car');
  perform t_assert(exists (select 1 from search_available_cars(t_h(7), t_h(8)) where name = 'Toyota Alphard'), 'search includes free car');
  perform t_reset();
end $$;

-- 8. payments
do $$ declare a uuid; p payments; begin
  select id into a from bookings where user_id = t_id('alice') and car_id = t_car('Toyota Fortuner') and pickup_at = t_h(10);  -- total 9600, deposit 2880
  perform t_as(t_id('alice'));
  perform t_expect(format('select record_payment(%L, ''payment'', 100, ''cash'')', a), 'FORBIDDEN');
  p := submit_payment_slip(a, 2880, 'promptpay', now(), t_id('alice')::text || '/slip1.jpg');
  perform t_expect(format('select submit_payment_slip(%L, 1, ''cash'', now(), %L)', a, t_id('bob')::text || '/evil.jpg'), 'INVALID_SLIP_PATH');
  perform t_reset();
  perform t_assert((select payment_status from bookings where id = a) = 'unpaid', 'unconfirmed slip does not count');
  perform t_as(t_id('dave'));                       -- staff: may record, may not review/refund
  perform t_expect(format('select review_payment(%L, true)', p.id), 'FORBIDDEN');
  perform record_payment(a, 'payment', 100, 'cash');
  perform t_expect(format('select record_payment(%L, ''refund'', 50, ''cash'')', a), 'FORBIDDEN');
  perform t_as(t_id('carol'));
  perform review_payment(p.id, true);
  perform t_reset();
  perform t_assert((select payment_status from bookings where id = a) = 'deposit_paid', 'deposit_paid (2980 >= 2880)');
  perform t_as(t_id('carol'));
  perform t_expect(format('select record_payment(%L, ''payment'', 7000, ''cash'')', a), 'OVERPAYMENT');
  perform amend_payment((select id from payments where amount = 100), 80, 'typo');
  perform t_assert((select count(*) from payment_history where action = 'amended' and old_data ->> 'amount' = '100.00' and new_data ->> 'amount' = '80.00' and reason = 'typo') = 1, 'amend history keeps old value');
  perform record_payment(a, 'payment', 6640, 'bank_transfer');
  perform t_reset();
  perform t_assert((select payment_status from bookings where id = a) = 'paid', 'paid (2880+80+6640 = 9600)');
  perform t_as(t_id('carol'));
  perform t_expect(format('select record_payment(%L, ''refund'', 99999, ''cash'')', a), 'REFUND_EXCEEDS_PAID');
  p := record_payment(a, 'refund', 9600, 'bank_transfer', now(), 'cancelled trip');
  perform t_reset();
  perform t_assert((select payment_status from bookings where id = a) = 'refund_pending', 'refund_pending');
  perform t_as(t_id('carol')); perform review_payment(p.id, true); perform t_reset();
  perform t_assert((select payment_status from bookings where id = a) = 'refunded', 'refunded');
  perform t_expect('delete from payments', 'HC403');   -- append-only (superuser too)
  perform t_expect('update payment_history set reason = ''x''', 'HC403');
end $$;

-- 9. audit immutability + complete
do $$ begin
  perform t_expect('delete from admin_activity_logs', 'HC403');
  perform t_expect('update admin_activity_logs set action = ''x''', 'HC403');
  perform t_expect('delete from booking_status_history', 'HC403');
  perform t_assert((select count(*) from admin_activity_logs) >= 10, 'audit rows exist');
end $$;
