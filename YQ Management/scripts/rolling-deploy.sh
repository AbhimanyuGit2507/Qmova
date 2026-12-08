#!/usr/bin/env bash
# Rolling, digest-pinned deploy of the backend replicas (plain docker compose).
#
#   rolling-deploy.sh deploy <registry/repo@sha256:digest>
#   rolling-deploy.sh rollback          # restore the digests saved before the last deploy
#   rolling-deploy.sh status
#
# Flow for `deploy`:
#   1. Validate the reference is an immutable digest (never a tag).
#   2. Snapshot the current per-replica images (the rollback target).
#   3. Run `prisma migrate deploy` with the NEW image (migrations must be
#      backward compatible: old and new replicas run side by side mid-roll).
#   4. For each replica in turn: pin it to the new digest, recreate only that
#      service, wait for its container healthcheck (/health/ready), let the
#      proxy's active health check mark it up, then move to the next.
#   5. Any failure triggers an automatic rollback to the snapshot.
#
# Configuration (environment variables, all optional):
#   COMPOSE_FILE_PATH  compose file         (default: <repo app dir>/docker-compose.production.yml)
#   ENV_FILE           secrets env file path (default: <app dir>/.env). Referenced by path only.
#   STATE_DIR          where pinned digests are stored (default: /var/lib/qmova-deploy)
#   HEALTH_TIMEOUT     seconds to wait per replica   (default: 120)
#   SETTLE_SECONDS     pause so the proxy sees the replica healthy (default: 6)
#   RUN_MIGRATIONS     1 to run prisma migrate + blueprint seed (default: 1)
set -Eeuo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE_PATH="${COMPOSE_FILE_PATH:-$APP_DIR/docker-compose.production.yml}"
ENV_FILE="${ENV_FILE:-$APP_DIR/.env}"
STATE_DIR="${STATE_DIR:-/var/lib/qmova-deploy}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-120}"
SETTLE_SECONDS="${SETTLE_SECONDS:-6}"
RUN_MIGRATIONS="${RUN_MIGRATIONS:-1}"

STATE_FILE="$STATE_DIR/images.env"
PREVIOUS_FILE="$STATE_DIR/previous.env"
HISTORY_FILE="$STATE_DIR/history.log"
REPLICAS=(1 2)
DIGEST_RE='^(([a-z0-9./_:-]+@)?sha256:[0-9a-f]{64}|[a-z0-9./_:-]+:[a-zA-Z0-9._-]+)$'

log() { printf '[rolling-deploy] %s\n' "$*"; }
die() { printf '[rolling-deploy] ERROR: %s\n' "$*" >&2; exit 1; }

compose() {
  docker compose -f "$COMPOSE_FILE_PATH" --env-file "$ENV_FILE" --env-file "$STATE_FILE" "$@"
}

# Read BACKEND_IMAGE_<n> from a state file (empty if unset).
state_get() { # file n
  [ -f "$1" ] || return 0
  sed -n "s/^BACKEND_IMAGE_$2=//p" "$1" | tail -n 1
}

write_state() { # img1 img2
  local tmp
  tmp="$(mktemp "$STATE_DIR/images.XXXXXX")"
  printf 'BACKEND_IMAGE_1=%s\nBACKEND_IMAGE_2=%s\n' "$1" "$2" > "$tmp"
  mv "$tmp" "$STATE_FILE"
}

record() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >> "$HISTORY_FILE"; }

wait_healthy() { # service
  local svc="$1" cid status waited=0
  cid="$(compose ps -q "$svc")"
  [ -n "$cid" ] || { log "no container for $svc"; return 1; }
  while [ "$waited" -lt "$HEALTH_TIMEOUT" ]; do
    status="$(docker inspect --format '{{if .State.Running}}{{if .State.Health}}{{.State.Health.Status}}{{else}}nohealth{{end}}{{else}}stopped{{end}}' "$cid" 2>/dev/null || echo missing)"
    case "$status" in
      healthy) return 0 ;;
      stopped|missing) log "$svc is $status"; return 1 ;;
    esac
    sleep 2
    waited=$((waited + 2))
  done
  log "$svc not healthy after ${HEALTH_TIMEOUT}s (last status: $status)"
  return 1
}

# Pin one replica to an image and wait until it is healthy.
roll_replica() { # n image
  local n="$1" image="$2" cur1 cur2
  cur1="$(state_get "$STATE_FILE" 1)"
  cur2="$(state_get "$STATE_FILE" 2)"
  if [ "$n" = 1 ]; then write_state "$image" "$cur2"; else write_state "$cur1" "$image"; fi
  log "replica $n -> $image"
  # Explicit `|| return 1`: callers use this inside `if`, where set -e is off.
  compose up -d --no-deps --no-build "backend-$n" || return 1
  wait_healthy "backend-$n" || return 1
  sleep "$SETTLE_SECONDS"
}

rollback_to() { # img1 img2   (restores both replicas, one at a time)
  local i1="$1" i2="$2" n target
  if [ -z "$i1" ] || [ -z "$i2" ]; then
    log "no previous digests recorded (first deploy?): cannot roll back automatically"
    return 1
  fi
  log "ROLLING BACK to $i1 / $i2"
  for n in "${REPLICAS[@]}"; do
    if [ "$n" = 1 ]; then target="$i1"; else target="$i2"; fi
    roll_replica "$n" "$target" || { log "rollback of replica $n failed: manual action required"; return 1; }
  done
  record "rollback-ok $i1 $i2"
}

cmd_status() {
  log "state file: $STATE_FILE"
  [ -f "$STATE_FILE" ] && cat "$STATE_FILE" || log "(none)"
  [ -f "$HISTORY_FILE" ] && tail -n 10 "$HISTORY_FILE" || true
  compose ps backend-1 backend-2 || true
}

cmd_deploy() {
  local new="${1:-}" prev1 prev2 n
  [ -n "$new" ] || die "usage: $0 deploy <repo@sha256:digest>"
  [[ "$new" =~ $DIGEST_RE ]] || die "'$new' is not an immutable digest reference (expected name@sha256:<64 hex>)"

  prev1="$(state_get "$STATE_FILE" 1)"
  prev2="$(state_get "$STATE_FILE" 2)"
  if [ -n "$prev1" ] && [ -n "$prev2" ]; then
    printf 'BACKEND_IMAGE_1=%s\nBACKEND_IMAGE_2=%s\n' "$prev1" "$prev2" > "$PREVIOUS_FILE"
  fi
  # First deploy: seed both slots so compose can parse; nothing to roll back to.
  [ -f "$STATE_FILE" ] || write_state "${prev1:-$new}" "${prev2:-$new}"

  if [ "$RUN_MIGRATIONS" = 1 ]; then
    log "running migrations with the new image"
    BACKEND_IMAGE_1="$new" compose run --rm --no-deps -T backend-1 npx prisma migrate deploy \
      || die "migration failed; replicas untouched"
    BACKEND_IMAGE_1="$new" compose run --rm --no-deps -T backend-1 node dist/service-flow/seed-blueprints.js \
      || die "blueprint seed failed; replicas untouched"
  fi

  for n in "${REPLICAS[@]}"; do
    if ! roll_replica "$n" "$new"; then
      log "replica $n failed to become healthy on $new"
      record "deploy-failed $new"
      rollback_to "$prev1" "$prev2" || die "deploy AND rollback failed"
      die "deploy of $new failed; rolled back to previous digests"
    fi
  done
  record "deploy-ok $new"
  log "deploy complete: $new"
}

cmd_rollback() {
  [ -f "$PREVIOUS_FILE" ] || die "no $PREVIOUS_FILE: nothing to roll back to"
  rollback_to "$(state_get "$PREVIOUS_FILE" 1)" "$(state_get "$PREVIOUS_FILE" 2)" \
    || die "rollback failed"
}

command -v docker >/dev/null || die "docker not found"
[ -f "$COMPOSE_FILE_PATH" ] || die "compose file not found: $COMPOSE_FILE_PATH"
[ -f "$ENV_FILE" ] || die "env file not found: $ENV_FILE"
mkdir -p "$STATE_DIR"

case "${1:-}" in
  deploy)   shift; cmd_deploy "$@" ;;
  rollback) cmd_rollback ;;
  status)   [ -f "$STATE_FILE" ] || write_state "" ""; cmd_status ;;
  *) die "usage: $0 {deploy <repo@sha256:digest>|rollback|status}" ;;
esac
