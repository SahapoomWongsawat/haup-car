-- HAUP CAR :: Phase 7 customer dashboard support
-- Customers cannot read system_settings (RLS), but the UI must know the self-cancel window to show/hide the cancel button.
-- This exposes ONLY that single number. cancel_booking() remains the authority and re-checks it.
create or replace function public.customer_cancel_hours()
returns integer language sql stable security definer set search_path = public as $$
  select setting_numeric('booking.customer_cancel_hours_before', 24)::int
$$;
revoke all on function public.customer_cancel_hours() from public, anon;
grant execute on function public.customer_cancel_hours() to authenticated;

-- Unread badge: cheap count that uses the partial index (user_id) where read_at is null.
create or replace function public.my_unread_notification_count()
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from notifications where user_id = auth.uid() and read_at is null
$$;
revoke all on function public.my_unread_notification_count() from public, anon;
grant execute on function public.my_unread_notification_count() to authenticated;

-- Mark everything read for the caller only (one statement; never touches other users' rows).
create or replace function public.mark_all_notifications_read()
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = 'HC401'; end if;
  update notifications set read_at = now() where user_id = auth.uid() and read_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;
