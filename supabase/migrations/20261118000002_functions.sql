-- HAUP CAR :: 0002 business logic (single source of truth for booking integrity)
-- Error contract: RAISE EXCEPTION '<CODE>' USING ERRCODE = 'HCxxx'
--   HC401 not authenticated | HC403 forbidden | HC404 not found
--   HC409 conflict          | HC422 validation / invalid state

alter table profiles add constraint profiles_phone_format
  check (phone is null or phone ~ '^[0-9+() -]{8,20}$');

-- ───────────── Internal helpers ─────────────
create function setting_numeric(p_key text, p_default numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::numeric from system_settings where key = p_key), p_default)
$$;

create function has_permission(p_perm text, p_uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  with r as (
    select ur.role_key from user_roles ur join profiles p on p.id = ur.user_id
    where ur.user_id = p_uid and p.is_active and p.deleted_at is null
  )
  select case
    when not exists (select 1 from r) then false
    when (select role_key from r) = 'super_admin' then true
    when exists (select 1 from user_permission_overrides o where o.user_id = p_uid and o.permission_key = p_perm)
      then (select o.granted from user_permission_overrides o where o.user_id = p_uid and o.permission_key = p_perm)
    else exists (select 1 from role_permissions rp, r where rp.role_key = r.role_key and rp.permission_key = p_perm)
  end
$$;

create function is_super_admin(p_uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_roles ur join profiles p on p.id = ur.user_id
                 where ur.user_id = p_uid and ur.role_key = 'super_admin' and p.is_active)
$$;

create function is_car_public(p_car_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from cars where id = p_car_id and status = 'active' and deleted_at is null)
$$;

create function owns_booking(p_booking_id uuid, p_uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from bookings where id = p_booking_id and user_id = p_uid)
$$;

create function _require(p_perm text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = 'HC401'; end if;
  if not has_permission(p_perm) then raise exception 'FORBIDDEN' using errcode = 'HC403'; end if;
end $$;

create function _audit(p_action text, p_entity text, p_entity_id text, p_old jsonb, p_new jsonb, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into admin_activity_logs(user_id, role_key, action, entity_type, entity_id, old_value, new_value, reason)
  values (auth.uid(), (select role_key from user_roles where user_id = auth.uid()),
          p_action, p_entity, p_entity_id, p_old, p_new, p_reason);
end $$;

create function _notify(p_user uuid, p_type text, p_payload jsonb, p_email boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into notifications(user_id, type, payload) values (p_user, p_type, p_payload) returning id into v_id;
  if p_email then
    -- one log row per notification; the worker retries THIS row (never inserts another) => no duplicate emails
    insert into notification_logs(notification_id, channel, recipient_user_id, template, idempotency_key)
    values (v_id, 'email', p_user, p_type, 'email:' || v_id) on conflict do nothing;
  end if;
end $$;

create function _notify_admins(p_type text, p_payload jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select ur.user_id from user_roles ur join profiles p on p.id = ur.user_id
           where ur.role_key in ('super_admin','admin') and p.is_active and p.deleted_at is null
  loop perform _notify(r.user_id, p_type, p_payload, true); end loop;
end $$;

-- ───────────── New auth user => profile + customer role (role is NEVER taken from client metadata) ─────────────
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_phone text := nullif(trim(new.raw_user_meta_data ->> 'phone'), '');
begin
  if v_phone is not null and v_phone !~ '^[0-9+() -]{8,20}$' then v_phone := null; end if;
  insert into profiles(id, first_name, last_name, phone, locale)
  values (new.id,
          left(coalesce(trim(new.raw_user_meta_data ->> 'first_name'), ''), 100),
          left(coalesce(trim(new.raw_user_meta_data ->> 'last_name'), ''), 100),
          v_phone,
          case when new.raw_user_meta_data ->> 'locale' = 'en' then 'en' else 'th' end);
  insert into user_roles(user_id, role_key) values (new.id, 'customer');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ───────────── Role-change guard (defence in depth on top of RLS) ─────────────
create function guard_role_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;          -- service role / migrations only
  if tg_op = 'DELETE' then raise exception 'FORBIDDEN' using errcode = 'HC403'; end if;
  if new.user_id = auth.uid() then raise exception 'CANNOT_CHANGE_OWN_ROLE' using errcode = 'HC403'; end if;
  if not has_permission('staff.manage') then raise exception 'FORBIDDEN' using errcode = 'HC403'; end if;
  if (new.role_key = 'super_admin' or (tg_op = 'UPDATE' and old.role_key = 'super_admin'))
     and not is_super_admin() then
    raise exception 'ONLY_SUPER_ADMIN_CAN_MANAGE_SUPER_ADMIN' using errcode = 'HC403';
  end if;
  new.assigned_by := auth.uid(); new.updated_at := now();
  perform _audit('role.change', 'user_role', new.user_id::text,
                 case when tg_op = 'UPDATE' then jsonb_build_object('role', old.role_key) end,
                 jsonb_build_object('role', new.role_key), null);
  return new;
end $$;
create trigger trg_guard_role before insert or update or delete on user_roles
  for each row execute function guard_role_change();

-- ───────────── Locks: bookings/maintenance => car_blocks (exclusion constraint lives there) ─────────────
create function sync_booking_block() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_period tstzrange := tstzrange(new.pickup_at, new.return_at + make_interval(mins => new.buffer_minutes), '[)');
        v_active boolean := new.status in ('pending','approved');
begin
  if tg_op = 'INSERT' then
    insert into car_blocks(car_id, kind, booking_id, period, active) values (new.car_id, 'booking', new.id, v_period, v_active);
  else
    update car_blocks set car_id = new.car_id, period = v_period, active = v_active where booking_id = new.id;
  end if;
  return new;
end $$;
create trigger trg_booking_block after insert or update of car_id, pickup_at, return_at, buffer_minutes, status
  on bookings for each row execute function sync_booking_block();

create function sync_maintenance_block() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_period tstzrange := tstzrange(new.start_at, new.end_at, '[)');
        v_active boolean := new.status in ('scheduled','in_progress');
begin
  if tg_op = 'INSERT' then
    insert into car_blocks(car_id, kind, maintenance_id, period, active) values (new.car_id, 'maintenance', new.id, v_period, v_active);
  else
    update car_blocks set car_id = new.car_id, period = v_period, active = v_active where maintenance_id = new.id;
  end if;
  return new;
end $$;
create trigger trg_maint_block after insert or update of car_id, start_at, end_at, status
  on maintenance_periods for each row execute function sync_maintenance_block();

-- ───────────── Booking number: HC-YYYYMMDD-000001 (Asia/Bangkok date) ─────────────
create function next_booking_number() returns text
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Bangkok')::date; n int;
begin
  insert into booking_counters(counter_date, last_value) values (d, 1)
  on conflict (counter_date) do update set last_value = booking_counters.last_value + 1
  returning last_value into n;
  return 'HC-' || to_char(d, 'YYYYMMDD') || '-' || lpad(n::text, 6, '0');
end $$;

-- ───────────── Pricing ─────────────
-- v1: price = daily_price x ceil(hours/24). pricing_rules table is reserved for later.
create function calc_booking_price(p_car_id uuid, p_pickup timestamptz, p_return timestamptz)
returns table(out_days int, out_price_per_day numeric, out_total numeric, out_deposit numeric, out_buffer int)
language plpgsql stable security definer set search_path = public as $$
declare c cars%rowtype;
begin
  select * into c from cars where id = p_car_id and deleted_at is null;
  if not found then raise exception 'CAR_NOT_FOUND' using errcode = 'HC404'; end if;
  if p_return <= p_pickup then raise exception 'INVALID_PERIOD' using errcode = 'HC422'; end if;
  out_days := greatest(1, ceil(extract(epoch from (p_return - p_pickup)) / 86400.0))::int;
  out_price_per_day := c.daily_price;
  out_total := round(c.daily_price * out_days, 2);
  out_deposit := round(out_total * setting_numeric('booking.deposit_percent', 30) / 100, 2);
  out_buffer := coalesce(c.buffer_minutes, setting_numeric('booking.buffer_minutes', 120)::int);
  return next;
end $$;

-- ───────────── Public, privacy-safe reads ─────────────
create view public_cars as
  select id, brand, model, name, year, category_id, transmission, fuel_type, seats, color, daily_price,
         description_th, description_en, features_th, features_en, conditions_th, conditions_en, created_at
  from cars where status = 'active' and deleted_at is null;

-- a signed-in customer may see basic car info for cars they booked (even if car later archived); no plate
create view my_booking_cars as
  select id, brand, model, name, year, category_id from cars
  where exists (select 1 from bookings b where b.car_id = cars.id and b.user_id = auth.uid());

-- Public availability: ranges + coarse kind only. NO user, booking number, or any booking detail.
create function get_car_availability(p_car_id uuid, p_from timestamptz, p_to timestamptz)
returns table(start_at timestamptz, end_at timestamptz, kind text)
language sql stable security definer set search_path = public as $$
  select lower(b.period), upper(b.period),
         case when b.kind = 'maintenance' then 'maintenance'
              when bk.status = 'pending' then 'pending' else 'booked' end
  from car_blocks b left join bookings bk on bk.id = b.booking_id
  where b.car_id = p_car_id and b.active and is_car_public(p_car_id)
    and b.period && tstzrange(p_from, p_to, '[)')
  order by lower(b.period)
$$;

create function search_available_cars(p_pickup timestamptz, p_return timestamptz, p_category_slug text default null)
returns setof public_cars
language sql stable security definer set search_path = public as $$
  select pc.* from public_cars pc
  join cars c on c.id = pc.id
  where p_return > p_pickup
    and (p_category_slug is null or pc.category_id = (select id from car_categories where slug = p_category_slug))
    and not exists (
      select 1 from car_blocks b
      where b.car_id = pc.id and b.active
        and b.period && tstzrange(p_pickup,
              p_return + make_interval(mins => coalesce(c.buffer_minutes, setting_numeric('booking.buffer_minutes', 120)::int)), '[)'))
  order by pc.daily_price
$$;

-- ───────────── Booking RPCs ─────────────
create function create_booking(p_car_id uuid, p_pickup timestamptz, p_return timestamptz, p_note text default null)
returns bookings language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_prof profiles%rowtype; v_calc record; v_b bookings;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = 'HC401'; end if;
  select * into v_prof from profiles where id = v_uid and is_active and deleted_at is null;
  if not found then raise exception 'ACCOUNT_DISABLED' using errcode = 'HC403'; end if;
  if not exists (select 1 from auth.users where id = v_uid and email_confirmed_at is not null) then
    raise exception 'EMAIL_NOT_VERIFIED' using errcode = 'HC403'; end if;
  if coalesce(trim(v_prof.phone), '') = '' then raise exception 'PROFILE_INCOMPLETE' using errcode = 'HC422'; end if;
  if not is_car_public(p_car_id) then raise exception 'CAR_NOT_FOUND' using errcode = 'HC404'; end if;
  if p_return <= p_pickup then raise exception 'INVALID_PERIOD' using errcode = 'HC422'; end if;
  if p_pickup < now() + make_interval(mins => setting_numeric('booking.min_lead_minutes', 60)::int) then
    raise exception 'PICKUP_TOO_SOON' using errcode = 'HC422'; end if;
  if p_return - p_pickup > interval '90 days' then raise exception 'PERIOD_TOO_LONG' using errcode = 'HC422'; end if;

  select * into v_calc from calc_booking_price(p_car_id, p_pickup, p_return);

  begin
    insert into bookings(booking_number, user_id, car_id, pickup_at, return_at, buffer_minutes, days,
                         price_per_day, total_price, deposit_amount, customer_note)
    values (next_booking_number(), v_uid, p_car_id, p_pickup, p_return, v_calc.out_buffer, v_calc.out_days,
            v_calc.out_price_per_day, v_calc.out_total, v_calc.out_deposit, left(p_note, 1000))
    returning * into v_b;
  exception when exclusion_violation then
    raise exception 'BOOKING_CONFLICT' using errcode = 'HC409';
  end;

  insert into booking_status_history(booking_id, from_status, to_status, changed_by) values (v_b.id, null, 'pending', v_uid);
  perform _notify(v_uid, 'booking_created', jsonb_build_object('booking_id', v_b.id, 'booking_number', v_b.booking_number));
  perform _notify_admins('admin_new_booking', jsonb_build_object('booking_id', v_b.id, 'booking_number', v_b.booking_number));
  return v_b;
end $$;

create function approve_booking(p_id uuid, p_note text default null)
returns bookings language plpgsql security definer set search_path = public as $$
declare v bookings; v_new bookings;
begin
  perform _require('booking.approve');
  select * into v from bookings where id = p_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND' using errcode = 'HC404'; end if;
  if v.status <> 'pending' then raise exception 'INVALID_STATUS' using errcode = 'HC422'; end if;
  -- re-verify the lock still holds before approving (exclusion constraint guarantees no overlap)
  if not exists (select 1 from car_blocks where booking_id = v.id and active) then
    raise exception 'BOOKING_CONFLICT' using errcode = 'HC409'; end if;
  update bookings set status = 'approved', approved_by = auth.uid(), approved_at = now(),
         admin_note = coalesce(p_note, admin_note) where id = p_id returning * into v_new;
  insert into booking_status_history(booking_id, from_status, to_status, changed_by, reason)
    values (p_id, 'pending', 'approved', auth.uid(), p_note);
  perform _audit('booking.approve', 'booking', p_id::text, jsonb_build_object('status', 'pending'), jsonb_build_object('status', 'approved'), p_note);
  perform _notify(v.user_id, 'booking_approved', jsonb_build_object('booking_id', p_id, 'booking_number', v.booking_number));
  return v_new;
end $$;

create function reject_booking(p_id uuid, p_reason text)
returns bookings language plpgsql security definer set search_path = public as $$
declare v bookings; v_new bookings;
begin
  perform _require('booking.approve');
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED' using errcode = 'HC422'; end if;
  select * into v from bookings where id = p_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND' using errcode = 'HC404'; end if;
  if v.status <> 'pending' then raise exception 'INVALID_STATUS' using errcode = 'HC422'; end if;
  update bookings set status = 'rejected', rejection_reason = p_reason where id = p_id returning * into v_new;  -- trigger releases lock
  insert into booking_status_history(booking_id, from_status, to_status, changed_by, reason)
    values (p_id, 'pending', 'rejected', auth.uid(), p_reason);
  perform _audit('booking.reject', 'booking', p_id::text, jsonb_build_object('status', 'pending'), jsonb_build_object('status', 'rejected'), p_reason);
  perform _notify(v.user_id, 'booking_rejected', jsonb_build_object('booking_id', p_id, 'booking_number', v.booking_number));
  return v_new;
end $$;

create function cancel_booking(p_id uuid, p_reason text default null)
returns bookings language plpgsql security definer set search_path = public as $$
declare v bookings; v_new bookings; v_uid uuid := auth.uid(); v_owner boolean; v_staff boolean;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = 'HC401'; end if;
  select * into v from bookings where id = p_id for update;
  v_owner := found and v.user_id = v_uid;
  v_staff := has_permission('booking.cancel');
  if not found or not (v_owner or v_staff) then raise exception 'BOOKING_NOT_FOUND' using errcode = 'HC404'; end if;  -- never leak existence
  if v.status not in ('pending','approved') then raise exception 'INVALID_STATUS' using errcode = 'HC422'; end if;
  if not v_staff and v.pickup_at - now() < make_interval(hours => setting_numeric('booking.customer_cancel_hours_before', 24)::int) then
    raise exception 'CANCEL_WINDOW_PASSED' using errcode = 'HC422'; end if;
  if v_staff and not v_owner and coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED' using errcode = 'HC422'; end if;

  update bookings set status = 'cancelled', cancellation_reason = p_reason, cancelled_by = v_uid where id = p_id returning * into v_new;
  insert into booking_status_history(booking_id, from_status, to_status, changed_by, reason) values (p_id, v.status, 'cancelled', v_uid, p_reason);
  if v_staff and not v_owner then
    perform _audit('booking.cancel', 'booking', p_id::text, jsonb_build_object('status', v.status), jsonb_build_object('status', 'cancelled'), p_reason);
    perform _notify(v.user_id, 'booking_cancelled', jsonb_build_object('booking_id', p_id, 'booking_number', v.booking_number));
  else
    perform _notify_admins('admin_booking_cancelled', jsonb_build_object('booking_id', p_id, 'booking_number', v.booking_number));
  end if;
  return v_new;
end $$;

create function complete_booking(p_id uuid)
returns bookings language plpgsql security definer set search_path = public as $$
declare v bookings; v_new bookings;
begin
  perform _require('booking.handover');
  select * into v from bookings where id = p_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND' using errcode = 'HC404'; end if;
  if v.status <> 'approved' then raise exception 'INVALID_STATUS' using errcode = 'HC422'; end if;
  if now() < v.pickup_at then raise exception 'RENTAL_NOT_STARTED' using errcode = 'HC422'; end if;
  update bookings set status = 'completed' where id = p_id returning * into v_new;
  insert into booking_status_history(booking_id, from_status, to_status, changed_by) values (p_id, 'approved', 'completed', auth.uid());
  perform _audit('booking.complete', 'booking', p_id::text, jsonb_build_object('status', 'approved'), jsonb_build_object('status', 'completed'), null);
  return v_new;
end $$;

-- Admin edit: re-validates availability (exclusion constraint) and stores before/after.
create function update_booking(p_id uuid, p_reason text, p_car_id uuid default null,
  p_pickup timestamptz default null, p_return timestamptz default null,
  p_total_price numeric default null, p_admin_note text default null)
returns bookings language plpgsql security definer set search_path = public as $$
declare v bookings; v_new bookings; v_car uuid; v_pick timestamptz; v_ret timestamptz; v_calc record;
        v_ppd numeric; v_buf int; v_total numeric; v_dep numeric; v_days int;
begin
  perform _require('booking.edit');
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED' using errcode = 'HC422'; end if;
  select * into v from bookings where id = p_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND' using errcode = 'HC404'; end if;
  if v.status not in ('pending','approved') then raise exception 'INVALID_STATUS' using errcode = 'HC422'; end if;

  v_car := coalesce(p_car_id, v.car_id); v_pick := coalesce(p_pickup, v.pickup_at); v_ret := coalesce(p_return, v.return_at);
  if v_ret <= v_pick then raise exception 'INVALID_PERIOD' using errcode = 'HC422'; end if;
  select * into v_calc from calc_booking_price(v_car, v_pick, v_ret);
  v_days := v_calc.out_days;
  v_ppd := case when v_car <> v.car_id then v_calc.out_price_per_day else v.price_per_day end;  -- keep agreed rate unless car changes
  v_buf := case when v_car <> v.car_id then v_calc.out_buffer else v.buffer_minutes end;
  v_total := coalesce(p_total_price, round(v_ppd * v_days, 2));
  v_dep := least(v_total, round(v_total * setting_numeric('booking.deposit_percent', 30) / 100, 2));

  begin
    update bookings set car_id = v_car, pickup_at = v_pick, return_at = v_ret, days = v_days,
           price_per_day = v_ppd, buffer_minutes = v_buf, total_price = v_total, deposit_amount = v_dep,
           admin_note = coalesce(p_admin_note, admin_note)
    where id = p_id returning * into v_new;
  exception when exclusion_violation then
    raise exception 'BOOKING_CONFLICT' using errcode = 'HC409';
  end;

  insert into booking_revisions(booking_id, changed_by, old_data, new_data, reason)
  values (p_id, auth.uid(),
    jsonb_build_object('car_id', v.car_id, 'pickup_at', v.pickup_at, 'return_at', v.return_at, 'total_price', v.total_price, 'deposit_amount', v.deposit_amount, 'admin_note', v.admin_note),
    jsonb_build_object('car_id', v_new.car_id, 'pickup_at', v_new.pickup_at, 'return_at', v_new.return_at, 'total_price', v_new.total_price, 'deposit_amount', v_new.deposit_amount, 'admin_note', v_new.admin_note),
    p_reason);
  perform _audit('booking.update', 'booking', p_id::text,
    jsonb_build_object('car_id', v.car_id, 'pickup_at', v.pickup_at, 'return_at', v.return_at, 'total_price', v.total_price),
    jsonb_build_object('car_id', v_new.car_id, 'pickup_at', v_new.pickup_at, 'return_at', v_new.return_at, 'total_price', v_new.total_price), p_reason);
  perform _notify(v.user_id, 'booking_updated', jsonb_build_object('booking_id', p_id, 'booking_number', v.booking_number));
  perform recompute_payment_status(p_id);
  return v_new;
end $$;

-- ───────────── Payments ─────────────
create function recompute_payment_status(p_booking_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; v_paid numeric; v_ref numeric; v_ref_pending boolean; v_net numeric; v_status payment_status;
begin
  select * into b from bookings where id = p_booking_id;
  select coalesce(sum(amount) filter (where kind = 'payment' and review = 'confirmed'), 0),
         coalesce(sum(amount) filter (where kind = 'refund'  and review = 'confirmed'), 0),
         coalesce(bool_or(kind = 'refund' and review = 'pending'), false)
    into v_paid, v_ref, v_ref_pending from payments where booking_id = p_booking_id;
  v_net := v_paid - v_ref;
  v_status := case
    when v_ref_pending then 'refund_pending'
    when v_ref > 0 and v_net <= 0 then 'refunded'
    when b.total_price > 0 and v_net >= b.total_price then 'paid'
    when b.deposit_amount > 0 and v_net >= b.deposit_amount then 'deposit_paid'
    when v_net > 0 then 'partially_paid'
    else 'unpaid' end;
  update bookings set payment_status = v_status where id = p_booking_id and payment_status is distinct from v_status;
end $$;

create function _payment_snapshot(p payments) returns jsonb language sql immutable as $$
  select jsonb_build_object('kind', p.kind, 'amount', p.amount, 'method', p.method, 'paid_at', p.paid_at, 'review', p.review, 'note', p.note)
$$;

-- guards total confirmed net <= total price, and refunds <= confirmed paid
create function _check_payment_limits(p_booking_id uuid, p_kind payment_kind, p_amount numeric, p_exclude uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare b bookings; v_paid numeric; v_ref numeric;
begin
  select * into b from bookings where id = p_booking_id;
  select coalesce(sum(amount) filter (where kind = 'payment' and review = 'confirmed'), 0),
         coalesce(sum(amount) filter (where kind = 'refund'  and review in ('confirmed','pending')), 0)
    into v_paid, v_ref from payments where booking_id = p_booking_id and id is distinct from p_exclude;
  if p_kind = 'payment' and (v_paid - v_ref + p_amount) > b.total_price then raise exception 'OVERPAYMENT' using errcode = 'HC422'; end if;
  if p_kind = 'refund' and (v_ref + p_amount) > v_paid then raise exception 'REFUND_EXCEEDS_PAID' using errcode = 'HC422'; end if;
end $$;

create function record_payment(p_booking_id uuid, p_kind payment_kind, p_amount numeric, p_method payment_method,
  p_paid_at timestamptz default now(), p_note text default null, p_slip_path text default null)
returns payments language plpgsql security definer set search_path = public as $$
declare b bookings; v_p payments;
begin
  perform _require(case when p_kind = 'refund' then 'payment.refund' else 'payment.record' end);
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT' using errcode = 'HC422'; end if;
  select * into b from bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND' using errcode = 'HC404'; end if;
  if p_kind = 'payment' and b.status in ('rejected','cancelled') then raise exception 'BOOKING_NOT_PAYABLE' using errcode = 'HC422'; end if;
  perform _check_payment_limits(p_booking_id, p_kind, p_amount);

  insert into payments(booking_id, kind, amount, method, paid_at, note, slip_path, review, recorded_by, reviewed_by, reviewed_at)
  values (p_booking_id, p_kind, p_amount, p_method, p_paid_at, p_note, p_slip_path,
          case when p_kind = 'refund' then 'pending'::review_status else 'confirmed'::review_status end,
          auth.uid(), case when p_kind = 'payment' then auth.uid() end, case when p_kind = 'payment' then now() end)
  returning * into v_p;
  insert into payment_history(payment_id, action, new_data, changed_by) values (v_p.id, 'created', _payment_snapshot(v_p), auth.uid());
  perform _audit('payment.' || p_kind::text || '.record', 'payment', v_p.id::text, null, _payment_snapshot(v_p), p_note);
  perform recompute_payment_status(p_booking_id);
  perform _notify(b.user_id, 'payment_updated', jsonb_build_object('booking_id', b.id, 'booking_number', b.booking_number));
  return v_p;
end $$;

create function submit_payment_slip(p_booking_id uuid, p_amount numeric, p_method payment_method,
  p_paid_at timestamptz, p_slip_path text, p_note text default null)
returns payments language plpgsql security definer set search_path = public as $$
declare b bookings; v_p payments; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = 'HC401'; end if;
  select * into b from bookings where id = p_booking_id and user_id = v_uid for update;
  if not found then raise exception 'BOOKING_NOT_FOUND' using errcode = 'HC404'; end if;
  if b.status not in ('pending','approved') then raise exception 'BOOKING_NOT_PAYABLE' using errcode = 'HC422'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT' using errcode = 'HC422'; end if;
  if p_slip_path is null or p_slip_path not like v_uid::text || '/%' then raise exception 'INVALID_SLIP_PATH' using errcode = 'HC422'; end if;
  insert into payments(booking_id, amount, method, paid_at, note, slip_path, review, submitted_by_customer)
  values (p_booking_id, p_amount, p_method, p_paid_at, left(p_note, 500), p_slip_path, 'pending', true) returning * into v_p;
  insert into payment_history(payment_id, action, new_data, changed_by) values (v_p.id, 'slip_submitted', _payment_snapshot(v_p), v_uid);
  perform _notify_admins('admin_payment_submitted', jsonb_build_object('booking_id', b.id, 'booking_number', b.booking_number));
  return v_p;
end $$;

create function review_payment(p_payment_id uuid, p_approve boolean, p_note text default null)
returns payments language plpgsql security definer set search_path = public as $$
declare v_p payments; v_new payments; b bookings;
begin
  select * into v_p from payments where id = p_payment_id;
  if not found then raise exception 'PAYMENT_NOT_FOUND' using errcode = 'HC404'; end if;
  perform _require(case when v_p.kind = 'refund' then 'payment.refund' else 'payment.review' end);
  select * into b from bookings where id = v_p.booking_id for update;       -- lock order: booking, then payment
  select * into v_p from payments where id = p_payment_id for update;
  if v_p.review <> 'pending' then raise exception 'INVALID_STATUS' using errcode = 'HC422'; end if;
  if not p_approve and coalesce(trim(p_note), '') = '' then raise exception 'REASON_REQUIRED' using errcode = 'HC422'; end if;
  if p_approve then perform _check_payment_limits(v_p.booking_id, v_p.kind, v_p.amount, v_p.id); end if;
  update payments set review = case when p_approve then 'confirmed'::review_status else 'rejected'::review_status end,
         reviewed_by = auth.uid(), reviewed_at = now(), note = coalesce(p_note, note)
  where id = p_payment_id returning * into v_new;
  insert into payment_history(payment_id, action, old_data, new_data, reason, changed_by)
    values (p_payment_id, case when p_approve then 'confirmed' else 'rejected' end, _payment_snapshot(v_p), _payment_snapshot(v_new), p_note, auth.uid());
  perform _audit('payment.review', 'payment', p_payment_id::text, _payment_snapshot(v_p), _payment_snapshot(v_new), p_note);
  perform recompute_payment_status(v_p.booking_id);
  perform _notify(b.user_id, 'payment_updated', jsonb_build_object('booking_id', b.id, 'booking_number', b.booking_number));
  return v_new;
end $$;

create function amend_payment(p_payment_id uuid, p_amount numeric, p_reason text)
returns payments language plpgsql security definer set search_path = public as $$
declare v_p payments; v_new payments; b bookings;
begin
  perform _require('payment.review');
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED' using errcode = 'HC422'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT' using errcode = 'HC422'; end if;
  select booking_id into v_p.booking_id from payments where id = p_payment_id;
  if not found then raise exception 'PAYMENT_NOT_FOUND' using errcode = 'HC404'; end if;
  select * into b from bookings where id = v_p.booking_id for update;
  select * into v_p from payments where id = p_payment_id for update;
  if v_p.review = 'rejected' then raise exception 'INVALID_STATUS' using errcode = 'HC422'; end if;
  perform _check_payment_limits(v_p.booking_id, v_p.kind, p_amount, v_p.id);
  update payments set amount = p_amount where id = p_payment_id returning * into v_new;
  insert into payment_history(payment_id, action, old_data, new_data, reason, changed_by)
    values (p_payment_id, 'amended', _payment_snapshot(v_p), _payment_snapshot(v_new), p_reason, auth.uid());
  perform _audit('payment.amend', 'payment', p_payment_id::text, _payment_snapshot(v_p), _payment_snapshot(v_new), p_reason);
  perform recompute_payment_status(v_p.booking_id);
  return v_new;
end $$;

-- ───────────── Maintenance ─────────────
create function create_maintenance(p_car_id uuid, p_start timestamptz, p_end timestamptz, p_description text)
returns maintenance_periods language plpgsql security definer set search_path = public as $$
declare v_m maintenance_periods;
begin
  perform _require('maintenance.manage');
  if p_end <= p_start then raise exception 'INVALID_PERIOD' using errcode = 'HC422'; end if;
  if coalesce(trim(p_description), '') = '' then raise exception 'DESCRIPTION_REQUIRED' using errcode = 'HC422'; end if;
  begin
    insert into maintenance_periods(car_id, start_at, end_at, description, created_by)
    values (p_car_id, p_start, p_end, p_description, auth.uid()) returning * into v_m;
  exception when exclusion_violation then
    raise exception 'MAINTENANCE_CONFLICT' using errcode = 'HC409';   -- overlaps a pending/approved booking or other maintenance
  end;
  perform _audit('maintenance.create', 'maintenance', v_m.id::text, null, to_jsonb(v_m), null);
  return v_m;
end $$;

create function set_maintenance_status(p_id uuid, p_status maintenance_status)
returns maintenance_periods language plpgsql security definer set search_path = public as $$
declare v_old maintenance_periods; v_m maintenance_periods;
begin
  perform _require('maintenance.manage');
  select * into v_old from maintenance_periods where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'HC404'; end if;
  update maintenance_periods set status = p_status where id = p_id returning * into v_m;
  perform _audit('maintenance.status', 'maintenance', p_id::text, jsonb_build_object('status', v_old.status), jsonb_build_object('status', p_status), null);
  return v_m;
end $$;

-- Admin: which bookings block a proposed window (to show WHY a maintenance/edit was refused)
create function find_block_conflicts(p_car_id uuid, p_from timestamptz, p_to timestamptz)
returns table(kind block_kind, booking_number text, status booking_status, start_at timestamptz, end_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require('booking.view');
  return query
    select b.kind, bk.booking_number, bk.status, lower(b.period), upper(b.period)
    from car_blocks b left join bookings bk on bk.id = b.booking_id
    where b.car_id = p_car_id and b.active and b.period && tstzrange(p_from, p_to, '[)');
end $$;

-- Admin calendar feed (permission-gated; contains customer name)
create function admin_calendar_events(p_from timestamptz, p_to timestamptz, p_car_id uuid default null)
returns table(block_id uuid, car_id uuid, kind block_kind, booking_id uuid, booking_number text,
              status booking_status, customer_name text, start_at timestamptz, end_at timestamptz, note text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require('calendar.view');
  return query
    select b.id, b.car_id, b.kind, bk.id, bk.booking_number, bk.status,
           nullif(trim(pr.first_name || ' ' || pr.last_name), ''), lower(b.period), upper(b.period), m.description
    from car_blocks b
    left join bookings bk on bk.id = b.booking_id
    left join profiles pr on pr.id = bk.user_id
    left join maintenance_periods m on m.id = b.maintenance_id
    where b.active and b.period && tstzrange(p_from, p_to, '[)') and (p_car_id is null or b.car_id = p_car_id);
end $$;

-- ───────────── Function privileges (deny by default, then allow-list) ─────────────
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;

-- public (anon + authenticated)
grant execute on function get_car_availability(uuid, timestamptz, timestamptz) to anon, authenticated;
grant execute on function search_available_cars(timestamptz, timestamptz, text) to anon, authenticated;
-- RLS helpers (must be callable by roles evaluating policies)
grant execute on function has_permission(text, uuid), is_super_admin(uuid), is_car_public(uuid), owns_booking(uuid, uuid) to anon, authenticated;
-- signed-in RPCs (each re-checks auth/permission internally)
grant execute on function
  create_booking(uuid, timestamptz, timestamptz, text),
  cancel_booking(uuid, text),
  submit_payment_slip(uuid, numeric, payment_method, timestamptz, text, text),
  calc_booking_price(uuid, timestamptz, timestamptz),
  approve_booking(uuid, text), reject_booking(uuid, text), complete_booking(uuid),
  update_booking(uuid, text, uuid, timestamptz, timestamptz, numeric, text),
  record_payment(uuid, payment_kind, numeric, payment_method, timestamptz, text, text),
  review_payment(uuid, boolean, text), amend_payment(uuid, numeric, text),
  create_maintenance(uuid, timestamptz, timestamptz, text), set_maintenance_status(uuid, maintenance_status),
  find_block_conflicts(uuid, timestamptz, timestamptz), admin_calendar_events(timestamptz, timestamptz, uuid)
to authenticated;

-- NOTE: view grants (public_cars, my_booking_cars) are in 0003 because it resets table privileges.
