#!/usr/bin/env bash
# Applies all migrations to a throwaway local Postgres and runs the RLS checks.
# Supabase-only pieces (auth schema, pgvector) are stubbed when missing.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | tail -1)}"
TMP="$(mktemp -d)"; chmod 777 "$TMP"
RUN="sudo -u postgres"; [ "$(id -u)" != "0" ] && RUN=""
$RUN "$PGBIN/initdb" -D "$TMP/db" -U postgres >/dev/null
$RUN "$PGBIN/pg_ctl" -D "$TMP/db" -o "-p 54329 -k $TMP" -l "$TMP/log" start >/dev/null
trap '$RUN "$PGBIN/pg_ctl" -D "$TMP/db" stop >/dev/null; rm -rf "$TMP"' EXIT
PSQL="$RUN psql -h $TMP -p 54329 -U postgres -v ON_ERROR_STOP=1 -q"

$PSQL <<'SQL'
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create role authenticated; create role anon;
SQL

HAS_VECTOR=$($PSQL -tAc "select count(*) from pg_available_extensions where name='vector'")
for f in "$ROOT"/supabase/migrations/*.sql; do
  if [ "$HAS_VECTOR" = "0" ]; then
    sed -e '/create extension if not exists vector/d' -e 's/vector(1024)/text/' "$f" | $PSQL
  else
    $PSQL -f "$f"
  fi
  echo "applied $(basename "$f")"
done

$PSQL -f "$ROOT/scripts/test-rls.sql" >/dev/null
echo "RLS checks passed"
DATABASE_URL="postgres://postgres@localhost:54329/postgres" npx tsx "$ROOT/engine/test/publish-check.ts"
echo "schema checks passed"
