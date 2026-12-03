-- Phase 6: what the booking UI relies on. Reuses the helpers/users created by 01_booking_rules.sql (same database).
-- Far-future windows (day 300+) on a car so this file never collides with earlier scenarios.

-- A new customer whose profile has no phone number yet (the review page pre-checks this; the RPC is the authority).
insert into t_ids values ('grace', gen_random_uuid());
insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data)
select id, 'grace@example.com', now(), jsonb_build_object('first_name', 'Grace', 'last_name', 'Test') from t_ids where name = 'grace';

-- 1. no phone => PROFILE_INCOMPLETE; adding one unlocks booking
do $$ declare b bookings; begin
  update profiles set phone = null where id = t_id('grace');
  perform t_as(t_id('grace'));
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Yaris Ativ'), t_h(300), t_h(302)), 'PROFILE_INCOMPLETE');
  perform t_reset();
  perform t_assert((select count(*) from bookings where user_id = t_id('grace')) = 0, 'failed attempt created no booking');
  update profiles set phone = '0899999999' where id = t_id('grace');
  perform t_as(t_id('grace'));
  b := create_booking(t_car('Toyota Yaris Ativ'), t_h(300), t_h(302), 'first trip');
  perform t_reset();
  perform t_assert(b.status = 'pending' and b.payment_status = 'unpaid', 'new booking is pending/unpaid');
end $$;

-- 2. history, notifications (customer + admins), emails queued once per notification
do $$ declare b bookings; n int; begin
  select * into b from bookings where user_id = t_id('grace');
  perform t_assert((select count(*) from booking_status_history where booking_id = b.id and from_status is null and to_status = 'pending' and changed_by = t_id('grace')) = 1,
                   'status history row: null -> pending by the customer');
  perform t_assert((select count(*) from notifications where user_id = t_id('grace') and type = 'booking_created' and payload->>'booking_id' = b.id::text) = 1, 'customer notified');
  -- recipients == every active admin-level user (computed, not hard-coded: earlier files promote/demote users), each exactly once
  perform t_assert((select count(*) from notifications where type = 'admin_new_booking' and payload->>'booking_id' = b.id::text)
                 = (select count(*) from user_roles ur join profiles p on p.id = ur.user_id
                    where ur.role_key in ('super_admin','admin') and p.is_active and p.deleted_at is null), 'every active admin/super_admin notified once');
  perform t_assert((select count(distinct user_id) from notifications where type = 'admin_new_booking' and payload->>'booking_id' = b.id::text)
                 = (select count(*) from notifications where type = 'admin_new_booking' and payload->>'booking_id' = b.id::text), 'no admin notified twice');
  perform t_assert(not exists (select 1 from notifications x join user_roles ur on ur.user_id = x.user_id
                               where x.type = 'admin_new_booking' and x.payload->>'booking_id' = b.id::text and ur.role_key not in ('super_admin','admin')),
                   'staff and customers never receive the admin alert');
  perform t_assert((select count(*) from notifications where type = 'admin_new_booking' and payload->>'booking_id' = b.id::text and user_id = t_id('grace')) = 0, 'the booking customer does not get the admin alert');
  -- payload carries ids only: no name / phone / email of the customer
  perform t_assert((select bool_and(payload ?& array['booking_id','booking_number'] and (select count(*) from jsonb_object_keys(payload)) = 2)
                    from notifications where payload->>'booking_id' = b.id::text), 'notification payload has no personal data');
  select count(*) into n from notifications where payload->>'booking_id' = b.id::text;
  perform t_assert((select count(*) from notification_logs l join notifications x on x.id = l.notification_id where x.payload->>'booking_id' = b.id::text and l.channel = 'email') = n,
                   'exactly one email log row per notification (a retry reuses it, never duplicates)');
end $$;

-- 3. the confirmation page reads through RLS: owner sees it, everyone else gets nothing (=> 404, no leak)
do $$ declare b bookings; begin
  select * into b from bookings where user_id = t_id('grace');
  perform t_as(t_id('grace'));
  perform t_assert((select count(*) from bookings where id = b.id) = 1, 'owner reads own booking');
  perform t_assert((select name from my_booking_cars where id = b.car_id) = 'Toyota Yaris Ativ', 'owner gets the car name via my_booking_cars');
  perform t_reset();
  perform t_as(t_id('bob'));
  perform t_assert((select count(*) from bookings where id = b.id) = 0, 'another customer cannot read the booking by id');
  perform t_reset();
  perform t_anon();
  perform t_expect('select count(*) from bookings', '42501');   -- anon has no grant at all: denied outright, not merely filtered to 0 rows
  perform t_reset();
end $$;

-- 4. a customer cannot approve their own booking (status is changed only through the RPCs)
do $$ declare b bookings; st text; begin
  select * into b from bookings where user_id = t_id('grace');
  perform t_as(t_id('grace'));
  begin update bookings set status = 'approved', payment_status = 'paid' where id = b.id;
  exception when others then null; end;   -- either an error or 0 rows is fine; what matters is the outcome below
  perform t_reset();
  select status into st from bookings where id = b.id;
  perform t_assert(st = 'pending', 'customer cannot change booking status directly (still ' || st || ')');
  perform t_assert((select payment_status from bookings where id = b.id) = 'unpaid', 'customer cannot change payment status directly');
end $$;

-- 5. the held period stays locked for everyone else while pending
do $$ begin
  perform t_as(t_id('bob'));
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Yaris Ativ'), t_h(301), t_h(303)), 'BOOKING_CONFLICT');
  perform t_reset();
end $$;
