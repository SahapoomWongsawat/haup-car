-- Anonymous quote/availability: correct, and leaks nothing.
do $$ declare q record; begin
  perform t_anon();
  select * into q from public_quote(t_car('Toyota Camry'), t_h(300), t_h(302));
  perform t_assert(q.out_available and q.out_reason is null, 'free window available');
  perform t_assert(q.out_days = 2 and q.out_total = 5600 and q.out_deposit = 1680 and q.out_buffer = 120, 'quote numbers');
  select * into q from public_quote(t_car('Toyota Camry'), t_h(5.5), t_h(5.8));          -- overlaps a pending booking (+buffer)
  perform t_assert(not q.out_available and q.out_reason = 'BOOKING_CONFLICT', 'booked window unavailable');
  select * into q from public_quote(t_car('Toyota Fortuner'), t_h(6.2), t_h(6.5));       -- maintenance window
  perform t_assert(not q.out_available and q.out_reason = 'BOOKING_CONFLICT', 'maintenance window unavailable');
  select * into q from public_quote(t_car('Toyota Camry'), now() + interval '5 minutes', t_h(302));
  perform t_assert(q.out_reason = 'PICKUP_TOO_SOON', 'lead time');
  select * into q from public_quote(t_car('Toyota Camry'), t_h(302), t_h(300));
  perform t_assert(q.out_reason = 'INVALID_PERIOD' and not q.out_available, 'invalid period');
  select * into q from public_quote(t_car('Toyota Camry'), t_h(300), t_h(500));
  perform t_assert(q.out_reason = 'PERIOD_TOO_LONG', 'too long');
  perform t_assert((select count(*) from public_quote(gen_random_uuid(), t_h(300), t_h(302))) = 0, 'unknown car => no rows');
  perform t_reset();
  update cars set status = 'inactive' where name = 'Toyota Alphard';
  perform t_anon();
  perform t_assert((select count(*) from public_quote(t_car('Toyota Alphard'), t_h(300), t_h(302))) = 0, 'inactive car not quotable');
  perform t_assert((select count(*) from public_cars where name = 'Toyota Alphard') = 0, 'inactive car hidden');
  perform t_reset();
  update cars set status = 'active' where name = 'Toyota Alphard';
end $$;
