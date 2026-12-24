#!/usr/bin/env bash
# Create (or update) the restricted database role the app can run as.
#
#   1. Put APP_DB_USER and APP_DB_PASSWORD in .env ON A COMMENTED LINE first, or
#      export them, so the running app is not switched yet:
#        APP_DB_USER=qmova_app APP_DB_PASSWORD="$(openssl rand -hex 24)" scripts/db-app-role.sh
#   2. Add the same two values to .env and restart the backends one at a time.
#
# Safe to run again (also after a restore). Migrations keep using DB_USER.
# To go back: remove the two values from .env and restart the backends.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

APP_DB_USER="${APP_DB_USER:-$(env_value APP_DB_USER)}"
APP_DB_PASSWORD="${APP_DB_PASSWORD:-$(env_value APP_DB_PASSWORD)}"
OWNER="$(env_value DB_USER postgres)"
DB="${DB_NAME_OVERRIDE:-$(env_value DB_NAME yq_queue)}"

[ -n "$APP_DB_USER" ] && [ -n "$APP_DB_PASSWORD" ] || { sed -n '2,12p' "$0"; exit 1; }
[ "$APP_DB_USER" != "$OWNER" ] || { echo "APP_DB_USER must differ from DB_USER" >&2; exit 1; }
# It is placed inside a connection URL, unescaped.
[[ "$APP_DB_PASSWORD" =~ ^[A-Za-z0-9_-]{20,}$ ]] || {
  echo "APP_DB_PASSWORD must be 20+ letters, digits, - or _ (try: openssl rand -hex 24)" >&2; exit 1; }

# Passed on stdin so the password never appears in the process list.
{
  printf "\\\\set app_user '%s'\n\\\\set app_password '%s'\n" "$APP_DB_USER" "$APP_DB_PASSWORD"
  cat "$APP_DIR/backend/prisma/app-role.sql"
} | docker exec -i "$PG_CONTAINER" psql -X -q -U "$OWNER" -d "$DB"
echo "Role $APP_DB_USER is ready on $DB. The app uses it once APP_DB_USER and APP_DB_PASSWORD are in .env."
