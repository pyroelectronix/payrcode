#!/usr/bin/env bash
# Tests supabase/schema.sql (tables, row level security) on a local PostgreSQL.
# Usage: PGHOST=/path/to/socket PGPORT=5599 PGUSER=postgres ./run.sh
set -euo pipefail
cd "$(dirname "$0")"
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists rls_test" -c "create database rls_test" 2>/dev/null
P="$P -d rls_test"
$P -f 00_supabase_stub.sql
$P -f "${SCHEMA:-../../supabase/schema.sql}" 2>&1 | grep -v NOTICE || true
$P -f "${SCHEMA:-../../supabase/schema.sql}" 2>&1 | grep -v NOTICE || true   # must be re-runnable
OUT=$($P -tA -f 10_rls_tests.sql 2>&1 | grep -o 'RESULT|.*' | sed 's/^RESULT|//' | awk -F'|' '{ printf "%-5s %s\n", $1, $2 }')
echo "$OUT"
PASS=$(echo "$OUT" | grep -c '^ok' || true); FAIL=$(echo "$OUT" | grep -c '^FAIL' || true)
echo; echo "$PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ] && [ "$PASS" -gt 20 ]
