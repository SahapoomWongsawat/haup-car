-- HAUP CAR :: atomic image ordering and primary-image management

drop policy if exists cars_sel on public.cars;
create policy cars_sel on public.cars for select to authenticated
  using (public.has_permission('car.view') or public.has_permission('car.manage'));

drop policy if exists categories_public on public.car_categories;
create policy categories_public on public.car_categories for select
  using (is_active or public.has_permission('car.manage') or public.has_permission('content.manage'));

drop policy if exists car_images_sel on public.car_images;
create policy car_images_sel on public.car_images for select
  using (public.is_car_public(car_id) or public.has_permission('car.view') or public.has_permission('car.manage'));

create or replace function public.set_primary_car_image(p_image_id uuid)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_car_id uuid;
begin
  if not public.has_permission('car.manage') then
    raise exception 'FORBIDDEN' using errcode = 'HC403';
  end if;

  select car_id into v_car_id
  from public.car_images
  where id = p_image_id;

  if v_car_id is null then
    raise exception 'NOT_FOUND' using errcode = 'HC404';
  end if;

  update public.car_images
  set is_primary = false
  where car_id = v_car_id and is_primary;

  update public.car_images
  set is_primary = true
  where id = p_image_id and car_id = v_car_id;
end;
$$;

create or replace function public.reorder_car_images(p_car_id uuid, p_image_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  if not public.has_permission('car.manage') then
    raise exception 'FORBIDDEN' using errcode = 'HC403';
  end if;

  select count(*) into v_count
  from public.car_images
  where car_id = p_car_id;

  if coalesce(cardinality(p_image_ids), 0) <> v_count
      or (select count(distinct requested.image_id) from unnest(p_image_ids) as requested(image_id)) <> v_count
     or exists (
       select 1
       from unnest(p_image_ids) as requested(image_id)
       where not exists (
         select 1 from public.car_images ci
         where ci.id = requested.image_id and ci.car_id = p_car_id
       )
     ) then
    raise exception 'VALIDATION_FAILED' using errcode = 'HC422';
  end if;

  update public.car_images ci
  set sort_order = requested.position::integer - 1
  from unnest(p_image_ids) with ordinality as requested(image_id, position)
  where ci.id = requested.image_id and ci.car_id = p_car_id
    and ci.sort_order is distinct from requested.position::integer - 1;
end;
$$;

create or replace function public.delete_car_image(p_image_id uuid)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_car_id uuid;
  v_storage_path text;
  v_was_primary boolean;
begin
  if not public.has_permission('car.manage') then
    raise exception 'FORBIDDEN' using errcode = 'HC403';
  end if;

  select car_id, storage_path, is_primary
  into v_car_id, v_storage_path, v_was_primary
  from public.car_images
  where id = p_image_id
  for update;

  if v_car_id is null then
    raise exception 'NOT_FOUND' using errcode = 'HC404';
  end if;

  delete from public.car_images where id = p_image_id;

  if v_was_primary then
    update public.car_images
    set is_primary = true
    where id = (
      select id from public.car_images
      where car_id = v_car_id
      order by sort_order, created_at
      limit 1
    );
  end if;

  return v_storage_path;
end;
$$;

revoke all on function public.set_primary_car_image(uuid) from public;
revoke all on function public.reorder_car_images(uuid, uuid[]) from public;
revoke all on function public.delete_car_image(uuid) from public;
grant execute on function public.set_primary_car_image(uuid) to authenticated;
grant execute on function public.reorder_car_images(uuid, uuid[]) to authenticated;
grant execute on function public.delete_car_image(uuid) to authenticated;

create or replace function public.audit_car_management_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    perform public._audit(tg_table_name || '.create', tg_table_name, new.id::text, null, to_jsonb(new), null);
    return new;
  elsif tg_op = 'UPDATE' then
    if to_jsonb(old) is distinct from to_jsonb(new) then
      perform public._audit(tg_table_name || '.update', tg_table_name, new.id::text, to_jsonb(old), to_jsonb(new), null);
    end if;
    return new;
  else
    perform public._audit(tg_table_name || '.delete', tg_table_name, old.id::text, to_jsonb(old), null, null);
    return old;
  end if;
end;
$$;

create trigger trg_audit_cars after insert or update or delete on public.cars
  for each row execute function public.audit_car_management_change();
create trigger trg_audit_car_categories after insert or update or delete on public.car_categories
  for each row execute function public.audit_car_management_change();
create trigger trg_audit_car_images after insert or update or delete on public.car_images
  for each row execute function public.audit_car_management_change();

revoke all on function public.audit_car_management_change() from public;
