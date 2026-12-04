#!/usr/bin/env bash
# Local DB test runner (requires a local PostgreSQL 16+). Usage: bash supabase/tests/run_tests.sh
set -euo pipefail
cd "$(dirname "$0")/.."
PSQL="psql -X -q -v ON_ERROR_STOP=1 -U postgres -h /var/run/postgresql"
DB=haupcar_test
$PSQL -d postgres -c "drop database if exists $DB" -c "create database $DB"
$PSQL -d $DB -f tests/00_supabase_stub.sql
for f in migrations/*.sql; do echo "apply $f"; $PSQL -d $DB -f "$f"; done
$PSQL -d $DB -f seed.sql
$PSQL -d $DB -f tests/01_booking_rules.sql
$PSQL -d $DB -f tests/02_privacy_rbac.sql
$PSQL -d $DB -f tests/04_auth_staff.sql
$PSQL -d $DB -f tests/05_public_quote.sql
$PSQL -d $DB -f tests/06_booking_flow.sql
$PSQL -d $DB -f tests/07_customer_dashboard.sql
$PSQL -d $DB -f tests/08_admin_dashboard.sql
bash tests/03_concurrency.sh $DB
echo "ALL DB TESTS PASSED"
