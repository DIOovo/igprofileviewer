#!/usr/bin/env bash
set -euo pipefail
# Local PostgreSQL only. Never reads .env or accepts a remote connection string.
ROOT_DIR=$(cd "$(dirname "$0")/.." && pwd)
PG_BIN=${PG_BIN:-/opt/homebrew/opt/libpq/bin}
TEST_DIR=$(mktemp -d /tmp/scaninsta-dodo-postgres.XXXXXX)
CONTAINER="scaninsta-dodo-test-$$"
cleanup() {
  if [[ -x "$PG_BIN/postgres" ]]; then
    "$PG_BIN/pg_ctl" -D "$TEST_DIR/data" -m immediate stop >/dev/null 2>&1 || true
  else
    docker rm -fv "$CONTAINER" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT
if [[ -x "$PG_BIN/postgres" ]]; then
  "$PG_BIN/initdb" -D "$TEST_DIR/data" -A trust -U postgres > "$TEST_DIR/init.log"
  "$PG_BIN/pg_ctl" -D "$TEST_DIR/data" -l "$TEST_DIR/server.log" -o "-F -h '' -k $TEST_DIR -p 55478" -w start >/dev/null
  PSQL=("$PG_BIN/psql" -X -v ON_ERROR_STOP=1 -h "$TEST_DIR" -p 55478 -U postgres -d postgres)
else
  docker run --name "$CONTAINER" -e POSTGRES_PASSWORD=isolated_test_only -d postgres:18-alpine >/dev/null
  for _ in $(seq 1 30); do
    if docker exec "$CONTAINER" pg_isready -U postgres >/dev/null 2>&1; then break; fi
    sleep 1
  done
  PSQL=(docker exec -i "$CONTAINER" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres)
fi
# Apply the actual historical schema rather than simplified mock tables.
for migration in "$ROOT_DIR"/db/migrations/*.sql; do
  "${PSQL[@]}" < "$migration" > "$TEST_DIR/$(basename "$migration").log"
done
# The new migration is deliberately repeatable.
"${PSQL[@]}" < "$ROOT_DIR/db/migrations/20261110000000_dodo_billing.sql" >/dev/null
"${PSQL[@]}" < "$ROOT_DIR/tests/dodo-postgres.sql"
# Same payment via different event IDs and separate connections.
pids=()
for event in race_a race_b; do
  "${PSQL[@]}" -Atc "select public.process_dodo_webhook_event('$event','payment.succeeded','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','pdt_pack','pay_race',null,null,null,null)" > "$TEST_DIR/$event.log" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
[[ $("${PSQL[@]}" -Atc "select count(*) from public.credit_grants where external_reference='dodo:pay_race'") == 1 ]]
[[ $("${PSQL[@]}" -Atc "select count(*) from public.dodo_payment_fulfillments where payment_id='pay_race'") == 1 ]]
pids=()
for event in same same; do
  "${PSQL[@]}" -Atc "select public.process_dodo_webhook_event('$event','payment.succeeded','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','pdt_pack','pay_same',null,null,null,null)" > "$TEST_DIR/$event.log" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
[[ $("${PSQL[@]}" -Atc "select count(*) from public.credit_grants where external_reference='dodo:pay_same'") == 1 ]]
echo "Dodo PostgreSQL: PASS (full historical schema, repeatable migration, rollback/retry, grants, yearly slices, two-connection event/payment races, permissions)."
echo "Local-only test logs: $TEST_DIR"
