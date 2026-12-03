-- HAUP CAR :: 0006 public availability + price quote (callable by anonymous visitors)
-- Returns NO booking/customer data: only whether the window is free and the price breakdown.
-- Returns zero rows when the car does not exist / is not public.
create function public_quote(p_car_id uuid, p_pickup timestamptz, p_return timestamptz)
returns table(out_available boolean, out_reason text, out_days int, out_price_per_day numeric,
              out_total numeric, out_deposit numeric, out_buffer int)
language plpgsql stable security definer set search_path = public as $$
declare c cars%rowtype; v_reason text; v_days int; v_total numeric; v_buf int;
begin
  select * into c from cars where id = p_car_id and status = 'active' and deleted_at is null;
  if not found then return; end if;

  if p_return <= p_pickup then
    return query select false, 'INVALID_PERIOD'::text, null::int, c.daily_price, null::numeric, null::numeric, null::int;
    return;
  end if;
  v_buf := coalesce(c.buffer_minutes, setting_numeric('booking.buffer_minutes', 120)::int);
  v_days := greatest(1, ceil(extract(epoch from (p_return - p_pickup)) / 86400.0))::int;
  v_total := round(c.daily_price * v_days, 2);

  if p_pickup < now() + make_interval(mins => setting_numeric('booking.min_lead_minutes', 60)::int) then
    v_reason := 'PICKUP_TOO_SOON';
  elsif p_return - p_pickup > interval '90 days' then
    v_reason := 'PERIOD_TOO_LONG';
  elsif exists (select 1 from car_blocks b where b.car_id = c.id and b.active
                and b.period && tstzrange(p_pickup, p_return + make_interval(mins => v_buf), '[)')) then
    v_reason := 'BOOKING_CONFLICT';
  end if;

  return query select v_reason is null, v_reason, v_days, c.daily_price, v_total,
                      round(v_total * setting_numeric('booking.deposit_percent', 30) / 100, 2), v_buf;
end $$;

revoke all on function public_quote(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public_quote(uuid, timestamptz, timestamptz) to anon, authenticated;
