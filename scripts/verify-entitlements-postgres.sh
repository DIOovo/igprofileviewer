#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR=$(cd "$(dirname "$0")/.." && pwd)
CONTAINER="scaninsta-entitlements-${$}"
IMAGE="postgres:16-alpine"

cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup EXIT

if grep -Eiq '^[[:space:]]*drop[[:space:]]' "$ROOT_DIR/db/migrations/20260925000000_freemium_entitlements_neon.sql"; then
  echo "Migration contains a DROP statement" >&2
  exit 1
fi

docker run --name "$CONTAINER" -e POSTGRES_PASSWORD=integration_test_only -d "$IMAGE" >/dev/null
for _ in $(seq 1 30); do
  if docker exec "$CONTAINER" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done

docker exec -i "$CONTAINER" psql -v ON_ERROR_STOP=1 -U postgres \
  < "$ROOT_DIR/db/migrations/20260925000000_freemium_entitlements_neon.sql" >/dev/null

cat <<'SQL' | docker exec -i "$CONTAINER" psql -v ON_ERROR_STOP=1 -U postgres >/dev/null
insert into public.app_users(id,auth_provider_user_id,email) values
('00000000-0000-4000-8000-000000000001','auth-one','one@example.test'),
('00000000-0000-4000-8000-000000000002','auth-twenty','twenty@example.test'),
('00000000-0000-4000-8000-000000000003','auth-release','release@example.test'),
('00000000-0000-4000-8000-000000000004','auth-ordering','ordering@example.test');
insert into public.credit_grants(id,account_id,source,credits_total,credits_remaining,expires_at,external_reference)
values
('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','pack_1000',1,1,now()+interval '1 month','one-credit'),
('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','pack_1000',10,10,now()+interval '1 month','ten-credits'),
('10000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000003','pack_1000',1,1,now()+interval '1 month','release-credit');
SQL

TMP_DIR=$(mktemp -d /tmp/scaninsta-postgres-integration.XXXXXX)
for suffix in 1 2; do
  operation=$(printf '20000000-0000-4000-8000-%012d' "$suffix")
  (docker exec "$CONTAINER" psql -v ON_ERROR_STOP=1 -U postgres -Atc \
    "select reservation_id from public.reserve_profile_credits('00000000-0000-4000-8000-000000000001','$operation',1);" \
    > "$TMP_DIR/one-$suffix.out" 2>&1; echo $? > "$TMP_DIR/one-$suffix.code") &
done
wait
ONE_SUCCESS=$(awk '{sum += ($1 == 0)} END {print sum}' "$TMP_DIR"/one-*.code)
[[ "$ONE_SUCCESS" = "1" ]]
[[ "$(docker exec "$CONTAINER" psql -U postgres -Atc "select credits_remaining from public.credit_grants where id='10000000-0000-4000-8000-000000000001'")" = "0" ]]
[[ "$(docker exec "$CONTAINER" psql -U postgres -Atc "select count(*) from public.credit_reservations where account_id='00000000-0000-4000-8000-000000000001'")" = "1" ]]

for suffix in $(seq 1 20); do
  operation=$(printf '30000000-0000-4000-8000-%012d' "$suffix")
  (docker exec "$CONTAINER" psql -v ON_ERROR_STOP=1 -U postgres -Atc \
    "select reservation_id from public.reserve_profile_credits('00000000-0000-4000-8000-000000000002','$operation',1);" \
    > "$TMP_DIR/twenty-$suffix.out" 2>&1; echo $? > "$TMP_DIR/twenty-$suffix.code") &
done
wait
TWENTY_SUCCESS=$(awk '{sum += ($1 == 0)} END {print sum}' "$TMP_DIR"/twenty-*.code)
[[ "$TWENTY_SUCCESS" = "10" ]]
[[ "$(docker exec "$CONTAINER" psql -U postgres -Atc "select credits_remaining from public.credit_grants where id='10000000-0000-4000-8000-000000000002'")" = "0" ]]
[[ "$(docker exec "$CONTAINER" psql -U postgres -Atc "select count(*) from public.credit_grants where credits_remaining < 0")" = "0" ]]
docker exec "$CONTAINER" psql -v ON_ERROR_STOP=1 -U postgres -Atc \
  "select public.commit_credit_reservation(id) from public.credit_reservations where account_id='00000000-0000-4000-8000-000000000002' and status='reserved';" >/dev/null
[[ "$(docker exec "$CONTAINER" psql -U postgres -Atc "select coalesce(sum(a.credits),0) from public.credit_reservation_allocations a join public.credit_reservations r on r.id=a.reservation_id where r.account_id='00000000-0000-4000-8000-000000000002' and r.status='committed'")" = "10" ]]

cat <<'SQL' | docker exec -i "$CONTAINER" psql -v ON_ERROR_STOP=1 -U postgres -At >/dev/null
select reservation_id from public.reserve_profile_credits('00000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000001',1) \gset
select public.release_credit_reservation(:'reservation_id');
insert into public.usage_ledger(request_id,account_id,username_hash,credits,operation,cache_hit,plan,grant_allocation,provider_call_performed,provider_credits_used,outcome)
values ('40000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','hash',0,'profile_lookup',false,'plus','[]',true,null,'provider_error');
SQL
[[ "$(docker exec "$CONTAINER" psql -U postgres -Atc "select credits_remaining from public.credit_grants where id='10000000-0000-4000-8000-000000000003'")" = "1" ]]
[[ "$(docker exec "$CONTAINER" psql -U postgres -Atc "select status from public.credit_reservations where operation_id='40000000-0000-4000-8000-000000000001'")" = "released" ]]
[[ "$(docker exec "$CONTAINER" psql -U postgres -Atc "select credits||':'||outcome from public.usage_ledger where request_id='40000000-0000-4000-8000-000000000001'")" = "0:provider_error" ]]

cat <<'SQL' | docker exec -i "$CONTAINER" psql -v ON_ERROR_STOP=1 -U postgres -At > "$TMP_DIR/ordering.out"
select public.create_credit_pack_grant('00000000-0000-4000-8000-000000000004','pack_1000',now(),'pack-ordering');
select public.create_monthly_credit_grant('00000000-0000-4000-8000-000000000004','plus',now()-interval '1 day',now()+interval '1 month','monthly-ordering');
select public.create_monthly_credit_grant('00000000-0000-4000-8000-000000000004','plus',now()-interval '1 day',now()+interval '1 month','monthly-ordering');
insert into public.credit_grants(id,account_id,source,credits_total,credits_remaining,expires_at,external_reference)
values ('10000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000004','pack_1000',100,100,now()-interval '1 day','expired-ordering');
select allocations from public.reserve_profile_credits('00000000-0000-4000-8000-000000000004','50000000-0000-4000-8000-000000000001',1001);
SQL
[[ "$(docker exec "$CONTAINER" psql -U postgres -Atc "select credits_remaining from public.credit_grants where id='10000000-0000-4000-8000-000000000004'")" = "100" ]]
[[ "$(docker exec "$CONTAINER" psql -U postgres -Atc "select count(*) from public.credit_grants where account_id='00000000-0000-4000-8000-000000000004' and source='monthly'")" = "1" ]]
grep -q '"credits": 1000' "$TMP_DIR/ordering.out"
grep -q '"credits": 1' "$TMP_DIR/ordering.out"

echo "PostgreSQL entitlement integration: PASS (2-connection 1-credit race; 20-connection 10-credit race; release; expiry; ordering; stacking)"
