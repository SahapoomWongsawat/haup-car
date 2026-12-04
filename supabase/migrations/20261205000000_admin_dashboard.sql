-- HAUP CAR :: Phase 8 admin back-office reads (bookings, customers, dashboard)
-- Every function re-checks permission with _require(); none is callable by anon. Money figures need payment.view.

-- ───────────── Bookings: search / filter / sort / paginate (one round trip, includes customer + car) ─────────────
create or replace function public.admin_list_bookings(
  p_search text default null, p_status booking_status default null, p_payment payment_status default null,
  p_car uuid default null, p_user uuid default null, p_from timestamptz default null, p_to timestamptz default null,
  p_sort text default 'created_at', p_dir text default 'desc', p_limit int default 20, p_offset int default 0)
returns table(id uuid, booking_number text, user_id uuid, customer_name text, phone text, email text, car_id uuid, car_name text,
  pickup_at timestamptz, return_at timestamptz, days int, total_price numeric, deposit_amount numeric,
  status booking_status, payment_status payment_status, created_at timestamptz, total_count bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_pat text; v_sort text; v_asc boolean; v_limit int; v_offset int;
begin
  perform _require('booking.view');
  v_sort := case when p_sort in ('created_at','pickup_at','return_at','total_price','booking_number','status') then p_sort else 'created_at' end;
  v_asc := lower(coalesce(p_dir, 'desc')) = 'asc';
  v_limit := least(greatest(coalesce(p_limit, 20), 1), 200);
  v_offset := greatest(coalesce(p_offset, 0), 0);
  -- user text is matched literally: escape LIKE wildcards
  v_pat := case when nullif(trim(coalesce(p_search, '')), '') is null then null
                else '%' || replace(replace(replace(trim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  return query
    select b.id, b.booking_number, b.user_id, nullif(trim(pr.first_name || ' ' || pr.last_name), ''), pr.phone, u.email::text,
           b.car_id, c.name, b.pickup_at, b.return_at, b.days, b.total_price, b.deposit_amount, b.status, b.payment_status, b.created_at,
           count(*) over()
    from bookings b
    join profiles pr on pr.id = b.user_id
    join auth.users u on u.id = b.user_id
    join cars c on c.id = b.car_id
    where (p_status is null or b.status = p_status)
      and (p_payment is null or b.payment_status = p_payment)
      and (p_car is null or b.car_id = p_car)
      and (p_user is null or b.user_id = p_user)
      and (p_from is null or b.pickup_at >= p_from)
      and (p_to is null or b.pickup_at < p_to)
      and (v_pat is null or b.booking_number ilike v_pat or (pr.first_name || ' ' || pr.last_name) ilike v_pat
           or coalesce(pr.phone, '') ilike v_pat or u.email ilike v_pat or c.name ilike v_pat)
    order by
      case when v_sort = 'created_at' and v_asc then b.created_at end asc,
      case when v_sort = 'created_at' and not v_asc then b.created_at end desc,
      case when v_sort = 'pickup_at' and v_asc then b.pickup_at end asc,
      case when v_sort = 'pickup_at' and not v_asc then b.pickup_at end desc,
      case when v_sort = 'return_at' and v_asc then b.return_at end asc,
      case when v_sort = 'return_at' and not v_asc then b.return_at end desc,
      case when v_sort = 'total_price' and v_asc then b.total_price end asc,
      case when v_sort = 'total_price' and not v_asc then b.total_price end desc,
      case when v_sort = 'booking_number' and v_asc then b.booking_number end asc,
      case when v_sort = 'booking_number' and not v_asc then b.booking_number end desc,
      case when v_sort = 'status' and v_asc then b.status::text end asc,
      case when v_sort = 'status' and not v_asc then b.status::text end desc,
      b.id
    limit v_limit offset v_offset;
end $$;

-- ───────────── One booking with customer + car + approver ─────────────
create or replace function public.admin_booking_detail(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b bookings; v_res jsonb;
begin
  perform _require('booking.view');
  select * into v_b from bookings where id = p_id;
  if not found then raise exception 'BOOKING_NOT_FOUND' using errcode = 'HC404'; end if;
  select jsonb_build_object(
    'booking', to_jsonb(v_b),
    'customer', (select jsonb_build_object('id', pr.id, 'first_name', pr.first_name, 'last_name', pr.last_name, 'phone', pr.phone,
                   'email', u.email, 'email_verified', u.email_confirmed_at is not null, 'is_active', pr.is_active)
                 from profiles pr join auth.users u on u.id = pr.id where pr.id = v_b.user_id),
    'car', (select jsonb_build_object('id', c.id, 'name', c.name, 'year', c.year, 'license_plate', c.license_plate, 'archived', c.deleted_at is not null)
            from cars c where c.id = v_b.car_id),
    'approved_by_name', (select nullif(trim(a.first_name || ' ' || a.last_name), '') from profiles a where a.id = v_b.approved_by)
  ) into v_res;
  return v_res;
end $$;

-- ───────────── Timeline: status changes + staff edits, with who did it ─────────────
create or replace function public.admin_booking_timeline(p_id uuid)
returns table(kind text, at timestamptz, actor_name text, from_status booking_status, to_status booking_status, reason text, old_data jsonb, new_data jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require('booking.view');
  return query
    select * from (
      select 'status'::text, h.created_at, nullif(trim(p.first_name || ' ' || p.last_name), ''), h.from_status, h.to_status, h.reason, null::jsonb, null::jsonb
        from booking_status_history h left join profiles p on p.id = h.changed_by where h.booking_id = p_id
      union all
      select 'revision'::text, r.created_at, nullif(trim(p.first_name || ' ' || p.last_name), ''), null::booking_status, null::booking_status, r.reason, r.old_data, r.new_data
        from booking_revisions r left join profiles p on p.id = r.changed_by where r.booking_id = p_id
    ) t order by 2, 1;
end $$;

-- ───────────── Customers ─────────────
create or replace function public.admin_list_customers(p_search text default null, p_limit int default 20, p_offset int default 0, p_id uuid default null)
returns table(id uuid, first_name text, last_name text, phone text, email text, email_verified boolean, is_active boolean, created_at timestamptz,
  bookings_count bigint, open_bookings bigint, last_booking_at timestamptz, total_paid numeric, total_count bigint)
language plpgsql stable security definer set search_path = public as $$
declare v_pat text; v_money boolean;
begin
  perform _require('customer.view');
  v_money := has_permission('payment.view');
  v_pat := case when nullif(trim(coalesce(p_search, '')), '') is null then null
                else '%' || replace(replace(replace(trim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  return query
    select pr.id, pr.first_name, pr.last_name, pr.phone, u.email::text, u.email_confirmed_at is not null, pr.is_active, pr.created_at,
           (select count(*) from bookings b where b.user_id = pr.id),
           (select count(*) from bookings b where b.user_id = pr.id and b.status in ('pending','approved')),
           (select max(b.created_at) from bookings b where b.user_id = pr.id),
           case when v_money then (select coalesce(sum(case when p.kind = 'payment' then p.amount else -p.amount end), 0)
                                   from payments p join bookings b on b.id = p.booking_id where b.user_id = pr.id and p.review = 'confirmed') end,
           count(*) over()
    from profiles pr
    join user_roles ur on ur.user_id = pr.id and ur.role_key = 'customer'
    join auth.users u on u.id = pr.id
    where pr.deleted_at is null and (p_id is null or pr.id = p_id)
      and (v_pat is null or (pr.first_name || ' ' || pr.last_name) ilike v_pat or coalesce(pr.phone, '') ilike v_pat or u.email ilike v_pat)
    order by pr.created_at desc, pr.id
    limit least(greatest(coalesce(p_limit, 20), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- Staff edit a CUSTOMER's contact details (never another staff member's); reason + before/after go to the audit log.
create or replace function public.admin_update_customer(p_id uuid, p_first_name text, p_last_name text, p_phone text, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v profiles; v_first text := trim(coalesce(p_first_name, '')); v_last text := trim(coalesce(p_last_name, '')); v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  perform _require('customer.edit');
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED' using errcode = 'HC422'; end if;
  if v_first = '' or v_last = '' or length(v_first) > 80 or length(v_last) > 80 then raise exception 'VALIDATION_FAILED' using errcode = 'HC422'; end if;
  if v_phone is not null and v_phone !~ '^(\+66|0)[0-9 -]{8,12}$' then raise exception 'VALIDATION_FAILED' using errcode = 'HC422'; end if;
  select pr.* into v from profiles pr join user_roles ur on ur.user_id = pr.id
    where pr.id = p_id and ur.role_key = 'customer' and pr.deleted_at is null for update of pr;
  if not found then raise exception 'NOT_FOUND' using errcode = 'HC404'; end if;
  update profiles set first_name = v_first, last_name = v_last, phone = v_phone where id = p_id;
  perform _audit('customer.update', 'customer', p_id::text,
    jsonb_build_object('first_name', v.first_name, 'last_name', v.last_name, 'phone', v.phone),
    jsonb_build_object('first_name', v_first, 'last_name', v_last, 'phone', v_phone), p_reason);
end $$;

-- ───────────── Dashboard ─────────────
-- Money definitions (kept apart on purpose):
--   received    = confirmed payments minus confirmed refunds whose paid_at falls in the period (cash actually in)
--   booked      = total_price of approved/completed bookings CREATED in the period (value agreed, not necessarily paid)
--   outstanding = for ALL approved/completed bookings: total_price minus net confirmed money, never below 0 (still to collect)
-- utilization   = hours that approved/completed rentals overlap the period / (active cars x period hours)
create or replace function public.admin_dashboard(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_money boolean; v_gran text; v_tz constant text := 'Asia/Bangkok'; v_range tstzrange;
  v_cars int; v_active int; v_avail int; v_hours numeric; v_used numeric; v_out jsonb;
  v_first date; v_last date; v_step interval; v_fmt text;
begin
  perform _require('booking.view');
  if p_from is null or p_to is null or p_to <= p_from then raise exception 'INVALID_PERIOD' using errcode = 'HC422'; end if;
  if p_to - p_from > interval '400 days' then raise exception 'PERIOD_TOO_LONG' using errcode = 'HC422'; end if;
  v_money := has_permission('payment.view');
  v_range := tstzrange(p_from, p_to, '[)');
  v_gran := case when p_to - p_from > interval '62 days' then 'month' else 'day' end;
  v_step := case when v_gran = 'month' then interval '1 month' else interval '1 day' end;
  v_fmt := case when v_gran = 'month' then 'YYYY-MM' else 'YYYY-MM-DD' end;
  v_first := date_trunc(v_gran, p_from at time zone v_tz)::date;
  v_last := date_trunc(v_gran, (p_to - interval '1 second') at time zone v_tz)::date;

  select count(*) filter (where deleted_at is null), count(*) filter (where deleted_at is null and status = 'active'),
         count(*) filter (where deleted_at is null and status = 'active' and not exists
           (select 1 from car_blocks k where k.car_id = cars.id and k.active and k.period @> now()))
    into v_cars, v_active, v_avail from cars;

  v_hours := extract(epoch from (p_to - p_from)) / 3600.0 * greatest(v_active, 0);
  select coalesce(sum(extract(epoch from (upper(x) - lower(x))) / 3600.0), 0) into v_used
    from (select tstzrange(b.pickup_at, b.return_at, '[)') * v_range as x from bookings b
          where b.status in ('approved','completed') and tstzrange(b.pickup_at, b.return_at, '[)') && v_range) o where not isempty(x);

  select jsonb_build_object(
    'granularity', v_gran,
    'can_see_money', v_money,
    'cars', jsonb_build_object('total', v_cars, 'available', v_avail, 'unavailable', v_cars - v_avail),
    'bookings', (select jsonb_build_object('total', count(*), 'pending', count(*) filter (where status = 'pending'),
                   'approved', count(*) filter (where status = 'approved'), 'rejected', count(*) filter (where status = 'rejected'),
                   'cancelled', count(*) filter (where status = 'cancelled'), 'completed', count(*) filter (where status = 'completed'))
                 from bookings where created_at >= p_from and created_at < p_to),
    'pending_all_time', (select count(*) from bookings where status = 'pending'),
    'customers', jsonb_build_object(
      'total', (select count(*) from profiles pr join user_roles ur on ur.user_id = pr.id and ur.role_key = 'customer' where pr.deleted_at is null),
      'new', (select count(*) from profiles pr join user_roles ur on ur.user_id = pr.id and ur.role_key = 'customer'
              where pr.deleted_at is null and pr.created_at >= p_from and pr.created_at < p_to)),
    'utilization_pct', case when v_hours > 0 then round(least(100, v_used / v_hours * 100)::numeric, 1) else 0 end,
    'money', case when v_money then jsonb_build_object(
      'received', (select coalesce(sum(case when kind = 'payment' then amount else -amount end), 0) from payments
                   where review = 'confirmed' and paid_at >= p_from and paid_at < p_to),
      'booked', (select coalesce(sum(total_price), 0) from bookings where status in ('approved','completed') and created_at >= p_from and created_at < p_to),
      'outstanding', (select coalesce(sum(greatest(0, b.total_price - coalesce(n.net, 0))), 0) from bookings b
                      left join lateral (select sum(case when p.kind = 'payment' then p.amount else -p.amount end) as net
                                         from payments p where p.booking_id = b.id and p.review = 'confirmed') n on true
                      where b.status in ('approved','completed'))) end,
    'series', (select coalesce(jsonb_agg(jsonb_build_object(
        'label', to_char(g.d, v_fmt),
        'bookings', (select count(*) from bookings b where b.created_at >= p_from and b.created_at < p_to
                       and date_trunc(v_gran, b.created_at at time zone v_tz)::date = g.d),
        'revenue', case when v_money then (select coalesce(sum(case when p.kind = 'payment' then p.amount else -p.amount end), 0) from payments p
                       where p.review = 'confirmed' and p.paid_at >= p_from and p.paid_at < p_to
                         and date_trunc(v_gran, p.paid_at at time zone v_tz)::date = g.d) end
      ) order by g.d), '[]'::jsonb)
      from generate_series(v_first::timestamp, v_last::timestamp, v_step) as g(d)),
    'categories', (select coalesce(jsonb_agg(t order by t.count desc, t.slug), '[]'::jsonb) from (
        select cc.slug, cc.name_th, cc.name_en, count(*) as count from bookings b
          join cars c on c.id = b.car_id join car_categories cc on cc.id = c.category_id
         where b.status in ('pending','approved','completed') and b.created_at >= p_from and b.created_at < p_to
         group by cc.slug, cc.name_th, cc.name_en) t),
    'top_cars', (select coalesce(jsonb_agg(t order by t.count desc, t.name), '[]'::jsonb) from (
        select c.id, c.name, count(*) as count from bookings b join cars c on c.id = b.car_id
         where b.status in ('pending','approved','completed') and b.created_at >= p_from and b.created_at < p_to
         group by c.id, c.name order by count(*) desc, c.name limit 5) t)
  ) into v_out;
  return v_out;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'admin_list_bookings(text, booking_status, payment_status, uuid, uuid, timestamptz, timestamptz, text, text, integer, integer)',
    'admin_booking_detail(uuid)', 'admin_booking_timeline(uuid)', 'admin_list_customers(text, integer, integer, uuid)',
    'admin_update_customer(uuid, text, text, text, text)', 'admin_dashboard(timestamptz, timestamptz)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
