#!/usr/bin/env bash
# Concurrency tests against a real PostgreSQL: N sessions race for the same slot; exactly one may win.
set -euo pipefail
DB=${1:-haupcar_test}
PSQL="psql -X -q -t -A -U postgres -h /var/run/postgresql -d $DB"
N=12
$PSQL -c "insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
          select gen_random_uuid(), 'race'||g||'@example.com', now(), '{\"phone\":\"0899999999\"}' from generate_series(1,$N) g"
CAR=$($PSQL -c "select id from cars where name='Toyota Alphard'")
mapfile -t USERS < <($PSQL -c "select id from auth.users where email like 'race%' order by email")

run() { # $1 user  $2 start-days  $3 end-days
  $PSQL -c "select set_config('request.jwt.claim.sub','$1',false)" -c "set role authenticated" \
    -c "select booking_number from create_booking('$CAR', date_trunc('hour',now()) + interval '$2 days', date_trunc('hour',now()) + interval '$3 days')" 2>&1 | grep -E '^HC-|BOOKING_CONFLICT' || echo "UNEXPECTED"
}

echo "== Scenario 1: $N users race for the SAME window"
out=$(for u in "${USERS[@]}"; do run "$u" 40 43 & done; wait)
wins=$(echo "$out" | grep -c '^HC-' || true); conflicts=$(echo "$out" | grep -c 'BOOKING_CONFLICT' || true)
echo "winners=$wins conflicts=$conflicts"
[[ "$wins" == "1" && "$conflicts" == "$((N-1))" ]] || { echo "FAIL: expected exactly 1 winner"; echo "$out"; exit 1; }
[[ "$($PSQL -c "select count(*) from car_blocks where car_id='$CAR' and active and kind='booking'")" == "1" ]] || { echo "FAIL: block count"; exit 1; }

echo "== Scenario 2: $N users race for OVERLAPPING (shifted) windows"
out=$(i=0; for u in "${USERS[@]}"; do run "$u" $((60+i)) $((62+i)) & i=$((i+1)); done; wait)
# windows [60+i, 62+i) incl. buffer: at most ceil(N/ (2 days + buffer)) winners and none may overlap
wins=$(echo "$out" | grep -c '^HC-' || true)
bad=$($PSQL -c "select count(*) from car_blocks a join car_blocks b on a.car_id=b.car_id and a.id<b.id and a.active and b.active and a.period && b.period")
echo "winners=$wins overlapping_pairs=$bad"
[[ "$bad" == "0" && "$wins" -ge 1 ]] || { echo "FAIL: overlap or no winner"; exit 1; }

echo "== Scenario 3: $N users book DIFFERENT non-overlapping windows concurrently -> all succeed, numbers unique"
out=$(i=0; for u in "${USERS[@]}"; do run "$u" $((100+i*5)) $((101+i*5)) & i=$((i+1)); done; wait)
wins=$(echo "$out" | grep -c '^HC-' || true)
echo "winners=$wins"
[[ "$wins" == "$N" ]] || { echo "FAIL: expected $N successes"; echo "$out"; exit 1; }
dups=$($PSQL -c "select count(*) - count(distinct booking_number) from bookings")
[[ "$dups" == "0" ]] || { echo "FAIL: duplicate booking numbers"; exit 1; }
echo "booking numbers unique: OK"
