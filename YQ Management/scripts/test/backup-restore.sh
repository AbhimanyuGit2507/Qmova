#!/usr/bin/env bash
# Proves, with the real production compose file, that a backup is taken, that it
# restores with its rows, and that a damaged one is reported. Uses its own
# compose project and throw-away volumes, but the production container names:
# never run it on a server that runs Qmova.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

if [ -n "$(docker ps -aq --filter name='^yq-postgres$' --filter name='^yq-db-backup$')" ]; then
  echo "Qmova containers exist here; refusing to run." >&2
  exit 1
fi
work="$(mktemp -d)"
cat > "$work/.env" <<'ENV'
DOMAIN_BASE=example.test
DB_USER=postgres
DB_PASSWORD=backup-test
DB_NAME=yq_queue
JWT_SECRET=backup-test
EVOLUTION_API_KEY=backup-test
WEBHOOK_SECRET=backup-test
ENV
dc() { docker compose -p yq-backup-test -f docker-compose.production.yml --env-file "$work/.env" "$@"; }
trap 'dc down -v >/dev/null 2>&1; rm -rf "$work"' EXIT
sql() { docker exec yq-postgres psql -X -U postgres -d yq_queue -v ON_ERROR_STOP=1 -tAqc "$1"; }
backup() { docker exec yq-db-backup sh /ops/db-backup.sh "$@"; }

dc up -d --wait db
sql 'CREATE TABLE "Tenant" (id text); CREATE TABLE "Customer" (id text); CREATE TABLE "Visit" (id text);
     CREATE TABLE "User" (id text); CREATE TABLE _prisma_migrations (id text, finished_at timestamptz);
     INSERT INTO "Tenant" SELECT generate_series(1, 3)::text; INSERT INTO "Customer" SELECT generate_series(1, 500)::text;'
dc up -d --no-deps db-backup

echo "== a good backup restores"
backup once
backup restore-test
docker exec yq-db-backup cat /ops-status/restore-test.json
docker exec yq-db-backup grep -q '"ok":true' /ops-status/restore-test.json

echo "== a damaged backup is reported"
docker exec yq-db-backup sh -c 'head -c 1500 "$(ls -t /backups/yq-*.dump | head -n 1)" > /tmp/damaged.dump'
if backup restore-test /tmp/damaged.dump; then
  echo "a damaged backup passed the restore test" >&2
  exit 1
fi
docker exec yq-db-backup grep -q '"ok":false' /ops-status/restore-test.json
echo "OK"
