#!/usr/bin/env bash
# Restore a Postgres dump made by the db-backup service (pg_dump -Fc).
#
#   scripts/restore-db.sh drill <dump-file>
#       Practice restore: loads the dump into a throw-away database
#       (yq_restore_drill), compares row counts with the live database,
#       then drops it. Touches nothing live. Run this monthly.
#
#   scripts/restore-db.sh live <dump-file>
#       Real restore: stops the backend, replaces the live database with the
#       dump, starts the backend again. Asks for confirmation first.
#
# Dumps live in the `dbbackups` volume (copy one out with:
#   docker cp yq-db-backup:/backups/<file> ./)
# and, if the offsite profile is enabled, in <OFFSITE_BUCKET>/db.
set -euo pipefail

MODE="${1:-}"
DUMP="${2:-}"
PG_CONTAINER="${PG_CONTAINER:-yq-postgres}"
PG_USER="${PG_USER:-postgres}"
LIVE_DB="${LIVE_DB:-yq_queue}"
DRILL_DB="yq_restore_drill"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.production.yml}"
STATE_DIR="${STATE_DIR:-/var/lib/yq-deploy}"
IMAGES_ENV="$STATE_DIR/images.env"
COMPOSE_ARGS=(-f "$COMPOSE_FILE")
if [[ -f "$IMAGES_ENV" ]]; then
  COMPOSE_ARGS+=(--env-file "$IMAGES_ENV")
fi
CHECK_TABLES=(Tenant "User" Customer Visit BookingPayment Subscription)

if [[ "$MODE" != "drill" && "$MODE" != "live" ]] || [[ ! -f "$DUMP" ]]; then
  sed -n '2,16p' "$0"
  exit 1
fi

psql_in() { docker exec -i "$PG_CONTAINER" psql -U "$PG_USER" -v ON_ERROR_STOP=1 "$@"; }

echo "==> Copying dump into $PG_CONTAINER"
docker cp "$DUMP" "$PG_CONTAINER:/tmp/restore.dump"

if [[ "$MODE" == "drill" ]]; then
  psql_in -d postgres -c "DROP DATABASE IF EXISTS $DRILL_DB;" >/dev/null
  psql_in -d postgres -c "CREATE DATABASE $DRILL_DB;" >/dev/null
  echo "==> Restoring into $DRILL_DB"
  docker exec "$PG_CONTAINER" pg_restore -U "$PG_USER" -d "$DRILL_DB" --no-owner --exit-on-error /tmp/restore.dump
  echo "==> Row counts (restored vs live)"
  for t in "${CHECK_TABLES[@]}"; do
    q="SELECT count(*) FROM \"${t//\"/}\";"
    r=$(psql_in -d "$DRILL_DB" -tAc "$q" 2>/dev/null || echo "?")
    l=$(psql_in -d "$LIVE_DB" -tAc "$q" 2>/dev/null || echo "?")
    printf '  %-16s restored=%-8s live=%s\n' "${t//\"/}" "$r" "$l"
  done
  psql_in -d postgres -c "DROP DATABASE $DRILL_DB;" >/dev/null
  docker exec "$PG_CONTAINER" rm -f /tmp/restore.dump
  echo "==> Drill OK: the dump restores cleanly. (Live counts may be higher: they include changes made since the dump.)"
  exit 0
fi

echo "This REPLACES the live database '$LIVE_DB' with $DUMP."
read -r -p "Type the database name to continue: " answer
[[ "$answer" == "$LIVE_DB" ]] || { echo "Aborted."; exit 1; }

echo "==> Safety dump of the current live database"
mkdir -p /var/backups/yq
docker exec "$PG_CONTAINER" pg_dump -U "$PG_USER" -Fc "$LIVE_DB" > "/var/backups/yq/pre-restore-$(date +%Y%m%d-%H%M%S).dump"

echo "==> Stopping the backend"
docker compose "${COMPOSE_ARGS[@]}" stop backend-1 backend-2

echo "==> Restoring"
psql_in -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$LIVE_DB' AND pid <> pg_backend_pid();" >/dev/null
docker exec "$PG_CONTAINER" pg_restore -U "$PG_USER" -d "$LIVE_DB" --clean --if-exists --no-owner --exit-on-error /tmp/restore.dump
docker exec "$PG_CONTAINER" rm -f /tmp/restore.dump

echo "==> Starting the backend"
docker compose "${COMPOSE_ARGS[@]}" start backend-1 backend-2
echo "==> Restore complete."
