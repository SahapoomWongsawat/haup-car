-- Phase 7: what My Bookings / Booking Detail / Notifications rely on. Reuses helpers + users from 01 and 06 (same database).
-- Windows use day 400+ on Fortuner / Alphard so nothing collides with earlier scenarios.

-- 0. a second customer (heidi) with her own booking, so isolation can be checked in both directions
insert into t_ids values ('heidi', gen_random_uuid());
insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data)
select id, 'heidi@example.com', now(), jsonb_build_object('first_name', 'Heidi', 'last_name', 'Test', 'phone', '0877777777') from t_ids where name = 'heidi';

do $$ declare b bookings; begin
  perform t_as(t_id('heidi'));
  b := create_booking(t_car('Toyota Fortuner'), t_h(400), t_h(403), 'heidi trip');
  perform t_reset();
  perform t_assert(b.status = 'pending', 'heidi booking created');
end $$;

-- 1. cancel-window setting is exposed to signed-in users only, as a single number; raw settings stay private
do $$ declare denied boolean := false; rows_seen int := 0; begin
  perform t_as(t_id('heidi'));
  perform t_assert(customer_cancel_hours() = 24, 'customer reads the self-cancel window (default 24h)');
  begin select count(*) into rows_seen from system_settings;
  exception when insufficient_privilege then denied := true; end;
  perform t_reset();
  perform t_assert(denied or rows_seen = 0, 'customer cannot read system_settings rows (rows=' || rows_seen || ')');
end $$;
do $$ begin
  perform t_anon();
  perform t_expect('select customer_cancel_hours()', '42501');
  perform t_expect('select my_unread_notification_count()', '42501');
  perform t_expect('select mark_all_notifications_read()', '42501');
  perform t_reset();
end $$;

-- 2. My Bookings isolation: each customer lists only their own bookings; by-id probing of others returns nothing
do $$ declare hb bookings; gb bookings; begin
  select * into hb from bookings where user_id = t_id('heidi');
  select * into gb from bookings where user_id = t_id('grace');
  perform t_as(t_id('heidi'));
  perform t_assert((select count(*) from bookings) = (select count(*) from bookings where user_id = t_id('heidi')) and (select count(*) from bookings) = 1, 'heidi lists exactly her booking');
  perform t_assert((select count(*) from bookings where id = gb.id) = 0, 'heidi cannot read grace booking by id');
  perform t_assert((select count(*) from booking_status_history where booking_id = gb.id) = 0, 'heidi cannot read grace status history');
  perform t_assert((select count(*) from booking_status_history where booking_id = hb.id) >= 1, 'heidi reads her own status history');
  perform t_assert((select count(*) from booking_revisions) = 0, 'customers never read internal booking revisions');
  perform t_assert((select count(*) from payments where booking_id = gb.id) = 0, 'heidi cannot read grace payments');
  perform t_assert((select count(*) from my_booking_cars) = 1, 'my_booking_cars only lists cars heidi booked');
  perform t_reset();
end $$;

-- 3. payments: staff records a deposit; the owner sees it, others do not; balance fields are consistent
do $$ declare hb bookings; p payments; begin
  select * into hb from bookings where user_id = t_id('heidi');
  perform t_as(t_id('erin'));
  p := record_payment(hb.id, 'payment', hb.deposit_amount, 'cash', now(), 'deposit received');
  perform t_reset();
  perform t_as(t_id('heidi'));
  perform t_assert((select count(*) from payments where booking_id = hb.id and review = 'confirmed') = 1, 'owner sees the confirmed payment');
  perform t_assert((select payment_status from bookings where id = hb.id) = 'deposit_paid', 'payment status moved to deposit_paid');
  perform t_assert((select count(*) from notifications where user_id = t_id('heidi') and type = 'payment_updated' and payload->>'booking_id' = hb.id::text) = 1, 'owner notified of payment update');
  perform t_reset();
  perform t_as(t_id('grace'));
  perform t_assert((select count(*) from payments where booking_id = hb.id) = 0, 'another customer cannot see the payment');
  perform t_reset();
end $$;

-- 4. notifications: own only; mark one; cannot tamper with other columns or other users' rows; mark all; unread badge
do $$ declare n_id uuid; other_id uuid; before_unread int; changed int; begin
  perform t_as(t_id('heidi'));
  perform t_assert((select count(*) from notifications where user_id <> t_id('heidi')) = 0, 'heidi sees only her own notifications');
  before_unread := my_unread_notification_count();
  perform t_assert(before_unread >= 2, 'heidi has unread notifications (created + payment) : ' || before_unread);
  select id into n_id from notifications where user_id = t_id('heidi') and read_at is null order by created_at limit 1;
  update notifications set read_at = now() where id = n_id;
  perform t_assert(my_unread_notification_count() = before_unread - 1, 'marking one read lowers the badge by one');
  -- cannot rewrite the content of a notification (only read_at is granted)
  perform t_expect(format('update notifications set type = %L where id = %L', 'booking_approved', n_id), '42501');
  perform t_reset();

  select id into other_id from notifications where user_id = t_id('grace') limit 1;
  perform t_as(t_id('heidi'));
  update notifications set read_at = now() where id = other_id;
  get diagnostics changed = row_count;
  perform t_assert(changed = 0, 'cannot mark another customer notification as read');
  perform t_reset();
  perform t_assert((select read_at from notifications where id = other_id) is null, 'grace notification still unread');

  perform t_as(t_id('heidi'));
  perform mark_all_notifications_read();
  perform t_assert(my_unread_notification_count() = 0, 'mark all read clears the badge');
  perform t_reset();
  perform t_assert((select count(*) from notifications where user_id = t_id('grace') and read_at is null) >= 1, 'mark all read left other users untouched');
end $$;

-- 5. cancel: a stranger cannot (looks like not-found), the owner can, history + admin alert are written, slot is released
do $$ declare hb bookings; c bookings; begin
  select * into hb from bookings where user_id = t_id('heidi');
  perform t_as(t_id('grace'));
  perform t_expect(format('select cancel_booking(%L)', hb.id), 'BOOKING_NOT_FOUND');
  perform t_reset();

  -- the window is still held for others while pending
  perform t_as(t_id('grace'));
  perform t_expect(format('select create_booking(%L, %L, %L)', t_car('Toyota Fortuner'), t_h(401), t_h(402)), 'BOOKING_CONFLICT');
  perform t_reset();

  perform t_as(t_id('heidi'));
  c := cancel_booking(hb.id, 'plans changed');
  perform t_reset();
  perform t_assert(c.status = 'cancelled' and c.cancellation_reason = 'plans changed' and c.cancelled_by = t_id('heidi'), 'owner cancel recorded');
  perform t_assert((select count(*) from booking_status_history where booking_id = hb.id and from_status = 'pending' and to_status = 'cancelled' and changed_by = t_id('heidi')) = 1, 'cancel written to status history');
  perform t_assert((select count(*) from notifications n join user_roles ur on ur.user_id = n.user_id
                    where n.type = 'admin_booking_cancelled' and n.payload->>'booking_id' = hb.id::text and ur.role_key in ('super_admin','admin')) >= 1, 'admins alerted about the cancellation');

  -- slot released: grace can now take it
  perform t_as(t_id('grace'));
  perform t_assert((create_booking(t_car('Toyota Fortuner'), t_h(401), t_h(402))).status = 'pending', 'cancelled window can be booked again');
  perform t_reset();

  -- cancelling twice is rejected, status unchanged
  perform t_as(t_id('heidi'));
  perform t_expect(format('select cancel_booking(%L)', hb.id), 'INVALID_STATUS');
  perform t_reset();
end $$;

-- 6. self-cancel window: pickup inside the window cannot be cancelled by the customer (staff still can, with a reason)
do $$ declare b bookings; begin
  perform t_as(t_id('heidi'));
  b := create_booking(t_car('Toyota Alphard'), now() + interval '3 hours', now() + interval '2 days');
  perform t_expect(format('select cancel_booking(%L)', b.id), 'CANCEL_WINDOW_PASSED');
  perform t_reset();
  perform t_assert((select status from bookings where id = b.id) = 'pending', 'booking inside the window stays pending');
  perform t_as(t_id('erin'));
  perform t_expect(format('select cancel_booking(%L)', b.id), 'REASON_REQUIRED');
  perform t_assert((cancel_booking(b.id, 'customer phoned')).status = 'cancelled', 'staff can cancel with a reason');
  perform t_reset();
end $$;
