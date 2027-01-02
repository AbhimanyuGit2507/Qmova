#!/usr/bin/env bash
# Switches on the server's own protections, each one once:
#
#   1. Database: the app signs in as a user that cannot change or skip the rules
#      that keep businesses apart (scripts/db-app-role.sh).
#   2. Redis: a password.
#   3. Encryption of provider keys, clinical notes and prescriptions.
#
# scripts/deploy.sh runs this after every deploy; what is on already is left
# alone, so it is safe to run again. Every step changes .env, restarts one copy
# of the app at a time and checks it. A step that fails puts .env back and
# restarts again, and the steps after it wait for the next run.
#
# Passwords and keys are made here and only written to .env. The encryption key
# is also kept in $KEY_COPY: WITHOUT IT THE ENCRYPTED DATA IS LOST, so copy that
# file to a password manager too. This prints no value: deploy logs are public.
set -Eeuo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$SCRIPT_DIR/lib.sh"
export ENV_FILE STATE_DIR
BACKUP_DIR="${BACKUP_DIR:-/var/backups/yq}"
KEY_COPY="${KEY_COPY:-$BACKUP_DIR/encryption-key.txt}"
umask 077

log() { printf '[secure-server] %s\n' "$*"; }
die() { printf '[secure-server] ERROR: %s\n' "$*" >&2; exit 1; }
random() { openssl rand -hex 24; }

# Sets or, with an empty value, removes settings. Keeps the file itself, so its
# owner and rights stay as they are.
set_env() { # NAME=value...
  local pair tmp
  tmp="$(mktemp "$STATE_DIR/env.XXXXXX")"
  cat "$ENV_FILE" > "$tmp"
  [ -z "$(tail -c 1 "$tmp")" ] || echo >> "$tmp"
  for pair in "$@"; do
    sed -i "/^${pair%%=*}=/d" "$tmp"
    [ -z "${pair#*=}" ] || printf '%s\n' "$pair" >> "$tmp"
  done
  cat "$tmp" > "$ENV_FILE"
  rm -f "$tmp"
}

BEFORE="$STATE_DIR/env.before-step"
restart() { bash "$SCRIPT_DIR/rolling-deploy.sh" restart > /dev/null; }
save() { cat "$ENV_FILE" > "$BEFORE"; }
undo() { # what
  log "$1 did not work: going back to the settings of before"
  cat "$BEFORE" > "$ENV_FILE"
  [ -z "${2:-}" ] || "$2" || true
  restart || die "the app did not come back after the undo: look at 'scripts/rolling-deploy.sh status'"
  die "$1 is still off. The site runs as before."
}

# A label of the image that one copy of the app runs, or a rollback returns to.
label() { # file label
  local image
  image="$(sed -n 's/^BACKEND_IMAGE_1=//p' "$1" 2>/dev/null | tail -n 1)"
  [ -n "$image" ] || return 0
  docker image inspect --format "{{index .Config.Labels \"$2\"}}" "$image" 2>/dev/null || true
}

secure_database() {
  if [ -n "$(env_value APP_DB_USER)" ]; then log "database user: on"; return; fi
  log "database user: switching on"
  local user=qmova_app password
  password="$(random)"
  APP_DB_USER="$user" APP_DB_PASSWORD="$password" bash "$SCRIPT_DIR/db-app-role.sh" > /dev/null
  # Over the network, as the app does: a local connection asks no password.
  PGPASSWORD="$password" docker exec -e PGPASSWORD "$PG_CONTAINER" sh -c \
    'psql -X -q -h "$(hostname -i | cut -d" " -f1)" -U "$1" -d "$2" -c "SELECT 1 FROM \"Tenant\" LIMIT 1"' \
    sh "$user" "$(env_value DB_NAME yq_queue)" > /dev/null || die "the new database user cannot sign in; nothing was changed"
  save
  set_env "APP_DB_USER=$user" "APP_DB_PASSWORD=$password"
  restart || undo "the database user"
  log "database user: on"
}

restart_redis() {
  local services=(redis) up
  up="$(compose ps --services)"
  case $'\n'"$up"$'\n' in *$'\nevolution\n'*) services+=(evolution) ;; esac
  compose up -d --no-deps --wait --wait-timeout 60 "${services[@]}" > /dev/null 2>&1
}
redis_says() { compose exec -T -e "REDISCLI_AUTH=$1" redis redis-cli ping 2>/dev/null < /dev/null; }
app_ready() {
  local svc
  for svc in backend-1 backend-2; do
    for _ in $(seq 20); do
      compose exec -T "$svc" wget -qO- http://127.0.0.1:3000/health/ready > /dev/null 2>&1 < /dev/null && continue 2
      sleep 2
    done
    return 1
  done
}

secure_redis() {
  if [ -n "$(env_value REDIS_PASSWORD)" ]; then log "Redis password: on"; return; fi
  # `rolling-deploy.sh rollback` must keep working: wait until the version it
  # returns to can use a password as well.
  if [ "$(label "$STATE_FILE" qmova.redis-password)" != 1 ] ||
    [ "$(label "$STATE_DIR/previous.env" qmova.redis-password)" != 1 ]; then
    log "Redis password: waits for the next deploy, so that a rollback stays possible"
    return
  fi
  log "Redis password: switching on"
  save
  set_env "REDIS_PASSWORD=$(random)"
  # First the app, which also works while Redis asks for nothing; then Redis.
  restart || undo "the Redis password"
  if ! restart_redis || [ "$(redis_says "$(env_value REDIS_PASSWORD)")" != PONG ] ||
    [ "$(redis_says '')" = PONG ] || ! app_ready; then
    undo "the Redis password" restart_redis
  fi
  log "Redis password: on"
}

convert() { compose exec -T backend-1 node dist/ops/encrypt-existing-fields.js "$@" >> "$STATE_DIR/encryption.log" 2>&1 < /dev/null; }

secure_fields() {
  if [ "$(env_value REQUIRE_FIELD_ENCRYPTION)" = true ]; then log "encryption: on"; return; fi
  if [ "$(label "$STATE_FILE" qmova.encryption-read-first)" != 1 ]; then log "encryption: needs a newer version"; return; fi

  if [ -z "$(env_value FIELD_ENCRYPTION_KEYS)$(env_value FIELD_ENCRYPTION_KEY)" ]; then
    log "encryption: making the key"
    # A key that was made before, and may have been used, is used again.
    if [ ! -s "$KEY_COPY" ]; then
      printf 'k1:%s\n' "$(openssl rand -base64 32)" > "$KEY_COPY.new"
      mv "$KEY_COPY.new" "$KEY_COPY"
    fi
    save
    # Both copies of the app can read encrypted values before one writes them.
    set_env "FIELD_ENCRYPTION_KEYS=$(tail -n 1 "$KEY_COPY")" FIELD_ENCRYPTION_WRITES=off
    restart || undo "encryption"
  fi
  # From here on values may be encrypted: no undo may take the key away.
  if [ "$(env_value FIELD_ENCRYPTION_WRITES)" = off ]; then
    save
    set_env FIELD_ENCRYPTION_WRITES=
    restart || undo "encryption"
  fi
  log "encryption: encrypting what is stored"
  local left=1
  for _ in 1 2 3; do
    convert --yes || true
    if convert --dry-run && ! tail -n 40 "$STATE_DIR/encryption.log" |
      sed -n '/DRY RUN/,$p' | grep -Eq 'needsWork=[1-9]|failed=[1-9]'; then left=0; break; fi
  done
  [ "$left" = 0 ] || die "some values are not encrypted yet; the app works. See $STATE_DIR/encryption.log"
  save
  set_env REQUIRE_FIELD_ENCRYPTION=true
  restart || undo "requiring encryption"
  log "encryption: on. COPY $KEY_COPY TO YOUR PASSWORD MANAGER."
}

command -v openssl > /dev/null || die "openssl not found"
mkdir -p "$STATE_DIR" "$BACKUP_DIR"
trap 'rm -f "$BEFORE"' EXIT
secure_database
secure_redis
secure_fields
