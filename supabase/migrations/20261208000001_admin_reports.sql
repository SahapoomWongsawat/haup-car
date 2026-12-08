-- Aggregate-only reporting with its own permission; it never exposes booking/customer details.
create or replace function public.admin_report_summary(p_from timestamptz,p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare
  v_tz constant text := 'Asia/Bangkok'; v_gran text; v_first date; v_last date; v_step interval; v_fmt text;
  v_money boolean; v_out jsonb;
begin
  perform public._require('report.view');
  if p_from is null or p_to is null or p_to <= p_from then raise exception 'INVALID_PERIOD' using errcode='HC422'; end if;
  if p_to-p_from > interval '400 days' then raise exception 'PERIOD_TOO_LONG' using errcode='HC422'; end if;
  v_money := public.has_permission('payment.view');
  v_gran := case when p_to-p_from > interval '62 days' then 'month' else 'day' end;
  v_step := case when v_gran='month' then interval '1 month' else interval '1 day' end;
  v_fmt := case when v_gran='month' then 'YYYY-MM' else 'YYYY-MM-DD' end;
  v_first := date_trunc(v_gran,p_from at time zone v_tz)::date;
  v_last := date_trunc(v_gran,(p_to-interval '1 second') at time zone v_tz)::date;

  select jsonb_build_object(
    'granularity',v_gran,'can_see_money',v_money,
    'bookings',jsonb_build_object(
      'total',count(*),'pending',count(*) filter(where status='pending'),'approved',count(*) filter(where status='approved'),
      'completed',count(*) filter(where status='completed'),'cancelled',count(*) filter(where status='cancelled'),
      'rejected',count(*) filter(where status='rejected')),
    'customers_new',(select count(*) from profiles p join user_roles r on r.user_id=p.id and r.role_key='customer'
      where p.deleted_at is null and p.created_at>=p_from and p.created_at<p_to),
    'money',case when v_money then jsonb_build_object(
      'received',(select coalesce(sum(amount),0) from payments where kind='payment' and review='confirmed' and paid_at>=p_from and paid_at<p_to),
      'refunded',(select coalesce(sum(amount),0) from payments where kind='refund' and review='confirmed' and paid_at>=p_from and paid_at<p_to),
      'outstanding',(select coalesce(sum(greatest(0,b.total_price-coalesce(p.net,0))),0)
        from bookings b left join lateral (select sum(case when x.kind='payment' then x.amount else -x.amount end) net
          from payments x where x.booking_id=b.id and x.review='confirmed') p on true
        where b.status in ('approved','completed') and b.created_at>=p_from and b.created_at<p_to)) end,
    'series',(select coalesce(jsonb_agg(jsonb_build_object(
      'label',to_char(g.d,v_fmt),
      'bookings',(select count(*) from bookings b where b.created_at>=p_from and b.created_at<p_to and date_trunc(v_gran,b.created_at at time zone v_tz)::date=g.d),
      'completed',(select count(*) from bookings b where b.status='completed' and b.updated_at>=p_from and b.updated_at<p_to and date_trunc(v_gran,b.updated_at at time zone v_tz)::date=g.d),
      'received',case when v_money then (select coalesce(sum(case when p.kind='payment' then p.amount else -p.amount end),0)
        from payments p where p.review='confirmed' and p.paid_at>=p_from and p.paid_at<p_to and date_trunc(v_gran,p.paid_at at time zone v_tz)::date=g.d) end
      ) order by g.d),'[]'::jsonb) from generate_series(v_first::timestamp,v_last::timestamp,v_step) as g(d)),
    'top_cars',(select coalesce(jsonb_agg(x order by x.bookings desc,x.name),'[]'::jsonb) from (
      select c.id,c.name,count(*) bookings from bookings b join cars c on c.id=b.car_id
      where b.created_at>=p_from and b.created_at<p_to and b.status in ('pending','approved','completed')
      group by c.id,c.name order by count(*) desc,c.name limit 10) x)
  ) into v_out from bookings where created_at>=p_from and created_at<p_to;
  return v_out;
end $$;

revoke all on function public.admin_report_summary(timestamptz,timestamptz) from public,anon;
grant execute on function public.admin_report_summary(timestamptz,timestamptz) to authenticated;
