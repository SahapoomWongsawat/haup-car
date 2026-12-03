-- HAUP CAR :: public popularity ranking
-- Aggregates booking counts and exposes only public car fields.

create or replace function public.popular_cars(p_limit integer default 6)
returns setof public.public_cars
language sql
stable
security definer
set search_path = public
as $$
  select pc.*
  from public.public_cars pc
  left join (
    select car_id, count(*)::bigint as rental_count
    from public.bookings
    where status in ('approved', 'completed')
    group by car_id
  ) counts on counts.car_id = pc.id
  order by coalesce(counts.rental_count, 0) desc, pc.created_at desc
  limit greatest(least(coalesce(p_limit, 6), 12), 1)
$$;

revoke all on function public.popular_cars(integer) from public;
grant execute on function public.popular_cars(integer) to anon, authenticated;
