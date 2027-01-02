#!/usr/bin/env bash
# Rolling, pinned deploy of the backend replicas and frontend (plain docker compose).
#
#   rolling-deploy.sh deploy <backend-image> [frontend-image]
#   rolling-deploy.sh rollback          # restore the images saved before the last deploy
#   rolling-deploy.sh restart           # same images, after a change in .env
#   rolling-deploy.sh status
#
# Flow for `deploy`:
#   1. Validate the reference: a digest, or the per-commit tag built on this
#      server by scripts/deploy.sh. Never `latest`.
#   2. Snapshot the current per-replica images (the rollback target).
#   3. Run `prisma migrate deploy` with the NEW image (migrations must be
#      backward compatible: old and new replicas run side by side mid-roll).
#   4. For each replica in turn: pin it to the new digest, recreate only that
#      service, wait for its container healthcheck (/health/ready), let the
#      proxy's active health check mark it up, then move to the next.
#   5. Do the same for the frontend, when an image is given.
#   6. Any failure triggers an automatic rollback to the snapshot.
#
# Configuration (environment variables, all optional):
#   COMPOSE_OVERRIDE_PATH  second compose file, e.g. staging (default: none)
#   COMPOSE_FILE_PATH  compose file         (default: <repo app dir>/docker-compose.production.yml)
#   ENV_FILE           secrets env file path (default: <app dir>/.env). Referenced by path only.
#   STATE_DIR          where pinned digests are stored (default: /var/lib/qmova-deploy)
#   HEALTH_TIMEOUT     seconds to wait per replica   (default: 120)
#   SETTLE_SECONDS     pause so the proxy sees the replica healthy (default: 6)
#   RUN_MIGRATIONS     1 to run prisma migrate + blueprint seed (default: 1)
set -Eeuo pipefail

. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-120}"
SETTLE_SECONDS="${SETTLE_SECONDS:-6}"
RUN_MIGRATIONS="${RUN_MIGRATIONS:-1}"

PREVIOUS_FILE="$STATE_DIR/previous.env"
HISTORY_FILE="$STATE_DIR/history.log"
DIGEST_RE='^(([a-z0-9./_:-]+@)?sha256:[0-9a-f]{64}|[a-z0-9./_:-]+:[a-zA-Z0-9._-]+)$'

log() { printf '[rolling-deploy] %s\n' "$*"; }
die() { printf '[rolling-deploy] ERROR: %s\n' "$*" >&2; exit 1; }

# Read one image variable from a state file (empty if unset).
state_get() { # file NAME
  [ -f "$1" ] || return 0
  sed -n "s/^$2=//p" "$1" | tail -n 1
}

# The state holds only what is pinned: compose needs a variable absent, not
# blank, to use its default image.
write_images() { # file backend1 backend2 frontend
  local tmp target="$1"
  shift
  tmp="$(mktemp "$STATE_DIR/images.XXXXXX")"
  {
    if [ -n "$1" ]; then printf 'BACKEND_IMAGE_1=%s\n' "$1"; fi
    if [ -n "$2" ]; then printf 'BACKEND_IMAGE_2=%s\n' "$2"; fi
    if [ -n "$3" ]; then printf 'FRONTEND_IMAGE=%s\n' "$3"; fi
  } > "$tmp"
  mv "$tmp" "$target"
}
write_state() { write_images "$STATE_FILE" "$@"; } # backend1 backend2 frontend

pin() { # NAME image
  local one two front
  one="$(state_get "$STATE_FILE" BACKEND_IMAGE_1)"
  two="$(state_get "$STATE_FILE" BACKEND_IMAGE_2)"
  front="$(state_get "$STATE_FILE" FRONTEND_IMAGE)"
  case "$1" in
    BACKEND_IMAGE_1) one="$2" ;;
    BACKEND_IMAGE_2) two="$2" ;;
    FRONTEND_IMAGE) front="$2" ;;
  esac
  write_state "$one" "$two" "$front"
}

record() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >> "$HISTORY_FILE"; }

# The app runs as a user without root rights, and files of older versions belong
# to root. Files already handed over are left alone, so this is quick.
hand_over_uploads() { # image
  MIGRATE_IMAGE="$1" compose run --rm --no-deps -T migrate \
    find /app/uploads ! -user node -exec chown -h node:node {} + < /dev/null
}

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

# Pin one service to an image and wait until it is healthy.
roll_service() { # service NAME image
  pin "$2" "$3"
  log "$1 -> ${3:-default image}"
  # Explicit `|| return 1`: callers use this inside `if`, where set -e is off.
  compose up -d --no-deps --no-build "$1" || return 1
  wait_healthy "$1" || return 1
  sleep "$SETTLE_SECONDS"
}

rollback_to() { # backend1 backend2 frontend
  if [ -z "$1" ] || [ -z "$2" ]; then
    log "no previous images recorded (first deploy?): cannot roll back automatically"
    return 1
  fi
  log "ROLLING BACK to $1 / $2 / ${3:-(default frontend)}"
  roll_service backend-1 BACKEND_IMAGE_1 "$1" || { log "rollback of backend-1 failed: manual action required"; return 1; }
  roll_service backend-2 BACKEND_IMAGE_2 "$2" || { log "rollback of backend-2 failed: manual action required"; return 1; }
  # An empty $3 means the frontend ran compose's default image before.
  if [ -n "$3" ] || [ -n "$(state_get "$STATE_FILE" FRONTEND_IMAGE)" ]; then
    roll_service frontend FRONTEND_IMAGE "$3" || { log "rollback of the frontend failed: manual action required"; return 1; }
  fi
  record "rollback-ok $1 $2 $3"
}

cmd_status() {
  log "state file: $STATE_FILE"
  [ -f "$STATE_FILE" ] && cat "$STATE_FILE" || log "(none)"
  [ -f "$HISTORY_FILE" ] && tail -n 10 "$HISTORY_FILE" || true
  compose ps backend-1 backend-2 frontend || true
}

# Nothing is recorded before the first deploy with this script. Gives the image a
# container runs now a name of its own, so it can be put back and is not pruned.
running_image() { # service
  local cid id name
  cid="$(compose ps -q "$1")" || return 0
  [ -n "$cid" ] || return 0
  id="$(docker inspect --format '{{.Image}}' "$cid")" || return 0
  name="qmova-before-first-deploy:$1"
  docker tag "$id" "$name" && printf '%s' "$name"
}

cmd_deploy() {
  local new="${1:-}" new_front="${2:-}" ref prev1 prev2 prev_front
  [ -n "$new" ] || die "usage: $0 deploy <backend-image> [frontend-image]"
  for ref in "$new" $new_front; do
    [[ "$ref" =~ $DIGEST_RE && "$ref" != *:latest ]] || die "'$ref' is not a pinned image (expected a digest or a per-commit tag)"
  done

  prev1="$(state_get "$STATE_FILE" BACKEND_IMAGE_1)"
  prev2="$(state_get "$STATE_FILE" BACKEND_IMAGE_2)"
  prev_front="$(state_get "$STATE_FILE" FRONTEND_IMAGE)"
  [ -n "$prev1" ] || prev1="$(running_image backend-1)"
  [ -n "$prev2" ] || prev2="$(running_image backend-2)"
  if [ -z "$prev_front" ] && [ -n "$new_front" ]; then prev_front="$(running_image frontend)"; fi
  write_images "$PREVIOUS_FILE.candidate" "$prev1" "$prev2" "$prev_front"

  if [ "$RUN_MIGRATIONS" = 1 ]; then
    log "running migrations with the new image"
    MIGRATE_IMAGE="$new" compose run --rm --no-deps -T migrate npx prisma migrate deploy < /dev/null \
      || die "migration failed; the running version is untouched"
    MIGRATE_IMAGE="$new" compose run --rm --no-deps -T migrate node dist/service-flow/seed-blueprints.js < /dev/null \
      || die "blueprint seed failed; the running version is untouched"
  fi
  hand_over_uploads "$new" || die "the uploads volume could not be handed over; the running version is untouched"

  if roll_service backend-1 BACKEND_IMAGE_1 "$new" &&
    roll_service backend-2 BACKEND_IMAGE_2 "$new" &&
    { [ -z "$new_front" ] || roll_service frontend FRONTEND_IMAGE "$new_front"; }; then
    # Only a finished deploy of another version moves the `rollback` target: a
    # failed one already returned to it, and a repeat would point at itself.
    if [ -n "$prev1" ] && [ -n "$prev2" ] && [ "$prev1" != "$new" ]; then
      mv "$PREVIOUS_FILE.candidate" "$PREVIOUS_FILE"
    fi
    # What the old version stored while it was being replaced.
    hand_over_uploads "$new" || log "WARNING: some uploads still belong to root"
    record "deploy-ok $new $new_front"
    log "deploy complete: $new $new_front"
    return 0
  fi
  record "deploy-failed $new $new_front"
  rollback_to "$prev1" "$prev2" "$prev_front" || die "deploy AND rollback failed"
  die "deploy of $new failed; rolled back to the previous images"
}

cmd_rollback() {
  [ -f "$PREVIOUS_FILE" ] || die "no $PREVIOUS_FILE: nothing to roll back to"
  rollback_to "$(state_get "$PREVIOUS_FILE" BACKEND_IMAGE_1)" "$(state_get "$PREVIOUS_FILE" BACKEND_IMAGE_2)" \
    "$(state_get "$PREVIOUS_FILE" FRONTEND_IMAGE)" || die "rollback failed"
}

# Recreates each service that .env changed, one at a time. A setting that breaks
# the start stops here with the second replica still serving.
cmd_restart() {
  local entry svc
  for entry in backend-1:BACKEND_IMAGE_1 backend-2:BACKEND_IMAGE_2 frontend:FRONTEND_IMAGE; do
    svc="${entry%%:*}"
    roll_service "$svc" "${entry#*:}" "$(state_get "$STATE_FILE" "${entry#*:}")" ||
      die "$svc did not come back. Undo the change in .env and run this again; check 'docker logs yq-$svc'"
  done
  record "restart-ok"
}

command -v docker >/dev/null || die "docker not found"
[ -f "$COMPOSE_FILE_PATH" ] || die "compose file not found: $COMPOSE_FILE_PATH"
[ -f "$ENV_FILE" ] || die "env file not found: $ENV_FILE"
mkdir -p "$STATE_DIR"

case "${1:-}" in
  deploy)   shift; cmd_deploy "$@" ;;
  rollback) cmd_rollback ;;
  restart)  cmd_restart ;;
  status)   cmd_status ;;
  *) die "usage: $0 {deploy <backend-image> [frontend-image]|rollback|restart|status}" ;;
esac
