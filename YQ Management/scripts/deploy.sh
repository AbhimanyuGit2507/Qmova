#!/usr/bin/env bash
# Build and deploy the checked-out commit on this server. The GitHub workflow
# (.github/workflows/deploy.yml) runs exactly this script, so a manual deploy
# behaves the same:
#
#   cd /var/www/yq && git fetch origin main && git reset --hard origin/main
#   "YQ Management/scripts/deploy.sh"
#
# Steps: checks -> build images for this commit -> verified database backup ->
# migrations -> roll backends, then frontend, with automatic rollback -> proxy
# -> server protections (scripts/secure-server.sh).
# Undo a finished deploy: scripts/rolling-deploy.sh rollback
#
# Settings: DEPLOY_ENV=staging refuses live payment keys and adds the staging
# compose file. BACKUP_DIR (default /var/backups/yq), KEEP_IMAGES (default 5).
set -Eeuo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ "${DEPLOY_ENV:-production}" = staging ]; then
  export COMPOSE_OVERRIDE_PATH="${COMPOSE_OVERRIDE_PATH:-$SCRIPT_DIR/../docker-compose.staging.yml}"
fi
. "$SCRIPT_DIR/lib.sh"
export ENV_FILE STATE_DIR
BACKUP_DIR="${BACKUP_DIR:-/var/backups/yq}"
KEEP_IMAGES="${KEEP_IMAGES:-5}"

step() { printf '\n====> %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

step "Checks"
[ -f "$ENV_FILE" ] || die "$ENV_FILE is missing"
mkdir -p "$STATE_DIR" "$BACKUP_DIR"
exec 9> "$STATE_DIR/deploy.lock"
flock -n 9 || die "another deploy is running"
for name in DOMAIN_BASE JWT_SECRET EVOLUTION_API_KEY; do
  [ -n "$(env_value "$name")" ] || die "$name is not set in $ENV_FILE"
done
[ -n "$(env_value DB_PASSWORD)" ] || echo "WARNING: DB_PASSWORD is not set, so the default is used. See docs/GO_LIVE_RUNBOOK.md."
if [ "${DEPLOY_ENV:-production}" = staging ] &&
  grep -Eq '^[A-Z_]*=["'\'']?(sk|pk|rk|rzp)_live_' "$ENV_FILE"; then
  die "staging must not use live payment keys"
fi
free_gb=$(df -Pk "$APP_DIR" | awk 'NR==2 {print int($4 / 1048576)}')
[ "$free_gb" -ge "${MIN_FREE_GB:-6}" ] || die "only ${free_gb} GB free: remove old images or backups first"
compose config --quiet || die "the compose file does not parse"

REPO_ROOT="$(git -C "$APP_DIR" rev-parse --show-toplevel)"
APP_PATH="$(git -C "$APP_DIR" rev-parse --show-prefix)"
COMMIT="$(git -C "$APP_DIR" rev-parse --short=12 HEAD)"
BACKEND_REF="yq-management-backend:$COMMIT"
FRONTEND_REF="yq-management-frontend:$COMMIT"
BUILD_DIR="$(mktemp -d)"
trap 'rm -rf "$BUILD_DIR"' EXIT

# Build from committed files only: nothing left lying in the checkout (an .env,
# a dump) can end up inside an image, and the checkout itself is not modified.
prepare_context() { # backend|frontend
  git -C "$REPO_ROOT" archive HEAD:"$APP_PATH$1" --prefix="$1/" | tar -x -C "$BUILD_DIR"
  git -C "$REPO_ROOT" archive HEAD:"${APP_PATH}shared" --prefix="$1/shared/" | tar -x -C "$BUILD_DIR"
  sed -i 's|"@yq/shared": "[^"]*"|"@yq/shared": "file:./shared"|' "$BUILD_DIR/$1/package.json"
}

step "Building $BACKEND_REF"
prepare_context backend
docker build -t "$BACKEND_REF" "$BUILD_DIR/backend"

step "Building $FRONTEND_REF"
prepare_context frontend
DOMAIN_BASE="$(env_value DOMAIN_BASE)"
build_args=()
# Every NEXT_PUBLIC_ setting the frontend Dockerfile declares, from .env. These
# are public values: they are compiled into the pages visitors download.
while read -r name; do
  case "$name" in
    NEXT_PUBLIC_API_URL | NEXT_PUBLIC_BACKEND_URL | NEXT_PUBLIC_WS_URL) value="https://api.$DOMAIN_BASE" ;;
    NEXT_PUBLIC_APP_URL) value="https://$DOMAIN_BASE" ;;
    NEXT_PUBLIC_DOMAIN_BASE | NEXT_PUBLIC_APP_DOMAIN) value="$DOMAIN_BASE" ;;
    *) value="$(env_value "$name" "$(env_value "${name#NEXT_PUBLIC_}")")" ;;
  esac
  build_args+=(--build-arg "$name=$value")
done < <(sed -n 's/^ARG \(NEXT_PUBLIC_[A-Z_]*\).*/\1/p' "$BUILD_DIR/frontend/Dockerfile")
docker build "${build_args[@]}" -t "$FRONTEND_REF" "$BUILD_DIR/frontend"

step "Starting database, cache and gateway"
services=(db redis db-backup)
# Staging leaves the WhatsApp gateway off unless its profile is chosen.
available=$(compose config --services)
case $'\n'"$available"$'\n' in *$'\nevolution\n'*) services+=(evolution) ;; esac
[ -n "$(env_value OFFSITE_BUCKET)" ] && services+=(backup-offsite)
compose up -d --no-deps "${services[@]}"

step "Backing up the database"
DB_USER="$(env_value DB_USER postgres)"
DB_NAME="$(env_value DB_NAME yq_queue)"
for _ in $(seq 30); do
  docker exec "$PG_CONTAINER" pg_isready -q -U "$DB_USER" -d "$DB_NAME" && break
  sleep 2
done
backup="$BACKUP_DIR/pre-deploy-$(date -u +%Y%m%d-%H%M%S)-$COMMIT.dump"
(umask 077; docker exec "$PG_CONTAINER" pg_dump -U "$DB_USER" -Fc "$DB_NAME" > "$backup")
# A cut-off dump still has a size; only its table of contents proves it is whole.
docker exec -i "$PG_CONTAINER" pg_restore --list < "$backup" > /dev/null || die "the backup is not readable; stopping before migrations"
echo "Saved $backup"
ls -1t "$BACKUP_DIR"/pre-deploy-*.dump | tail -n +11 | xargs -r rm -f

# A failed migration can leave the schema half-applied. Never delete its record
# to force a retry: resolve it by hand
# (npx prisma migrate resolve --applied|--rolled-back <name>).
psql_live() { docker exec "$PG_CONTAINER" psql -X -U "$DB_USER" -d "$DB_NAME" -tAc "$1"; }
if [ "$(psql_live "SELECT to_regclass('public._prisma_migrations') IS NOT NULL")" = t ]; then
  failed="$(psql_live "SELECT string_agg(migration_name, ', ') FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL")"
  [ -z "$failed" ] || die "unfinished migration(s): $failed. Resolve them first."
fi

step "Migrating and rolling the new version (automatic rollback on failure)"
# Migrations must be backward compatible (expand, then contract in a later
# release): old and new replicas serve traffic side by side during the roll.
bash "$SCRIPT_DIR/rolling-deploy.sh" deploy "$BACKEND_REF" "$FRONTEND_REF"

step "Updating the proxy"
compose up -d --no-deps --remove-orphans caddy
# The Caddyfile is mounted as one file and git replaces it, so the running
# container can still hold the old one; compare before trusting a reload.
if compose exec -T caddy cat /etc/caddy/Caddyfile | cmp -s - "$APP_DIR/Caddyfile"; then
  compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
else
  compose up -d --no-deps --force-recreate caddy
fi

step "Checking the public site"
ok=0
for _ in $(seq 15); do
  if curl -fsS -m 10 -o /dev/null "https://api.$DOMAIN_BASE/health/ready" &&
    curl -fsS -m 10 -o /dev/null "https://$DOMAIN_BASE/"; then ok=1; break; fi
  sleep 4
done
[ "$ok" = 1 ] || die "deployed, but the public address does not answer. Check 'docker logs yq-caddy'; to undo: scripts/rolling-deploy.sh rollback"

step "Server protections"
# Each one is switched on once, checked, and undone by itself if it does not
# work. AUTO_SECURE=0 in .env leaves them to you (docs/GO_LIVE_RUNBOOK.md).
secured=0
if [ "$(env_value AUTO_SECURE 1)" = 0 ]; then
  echo "AUTO_SECURE=0: skipped"
else
  bash "$SCRIPT_DIR/secure-server.sh" || secured=$?
fi

# Keep the last few versions so a rollback has something to go back to.
for repo in yq-management-backend yq-management-frontend; do
  docker images "$repo" --format '{{.Repository}}:{{.Tag}}' | tail -n +$((KEEP_IMAGES + 1)) | xargs -r docker rmi > /dev/null 2>&1 || true
done
docker image prune -f > /dev/null || true
step "Deployed $COMMIT"
[ "$secured" = 0 ] || die "the new version is live, but a server protection could not be switched on and was undone; see above"
