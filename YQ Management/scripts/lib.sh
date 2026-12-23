# shellcheck shell=bash
# Shared settings for the server scripts. Source it; do not run it.
APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
COMPOSE_FILE_PATH="${COMPOSE_FILE_PATH:-$APP_DIR/docker-compose.production.yml}"
# Optional second file, e.g. docker-compose.staging.yml.
COMPOSE_OVERRIDE_PATH="${COMPOSE_OVERRIDE_PATH:-}"
ENV_FILE="${ENV_FILE:-$APP_DIR/.env}"
STATE_DIR="${STATE_DIR:-/var/lib/qmova-deploy}"
STATE_FILE="$STATE_DIR/images.env"
PG_CONTAINER="${PG_CONTAINER:-yq-postgres}"

# One value from the env file, without surrounding quotes. Empty when unset.
env_value() { # NAME [default]
  local value
  value="$(sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | sed -E "s/^\"(.*)\"\$/\1/; s/^'(.*)'\$/\1/")"
  printf '%s' "${value:-${2:-}}"
}

# Always passes both env files: with only images.env, compose would start
# containers with every secret blank; without it, with the wrong images.
compose() {
  local args=(-f "$COMPOSE_FILE_PATH")
  [ -n "$COMPOSE_OVERRIDE_PATH" ] && args+=(-f "$COMPOSE_OVERRIDE_PATH")
  args+=(--env-file "$ENV_FILE")
  [ -f "$STATE_FILE" ] && args+=(--env-file "$STATE_FILE")
  docker compose "${args[@]}" "$@"
}
