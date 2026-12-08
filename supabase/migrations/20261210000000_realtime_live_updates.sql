-- Live UI updates: let the browser subscribe (Supabase Realtime) to tables that drive back-office and
-- customer screens. Row visibility is still decided by the existing RLS policies (a user only receives
-- changes for rows they may SELECT), so no new data is exposed. Anonymous visitors cannot read these
-- tables and therefore poll instead (see LiveRefresh pollMs).
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['bookings','payments','customer_documents','maintenance_periods','cars','notifications'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
