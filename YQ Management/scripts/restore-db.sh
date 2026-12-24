#!/usr/bin/env bash
# Restore a database dump (pg_dump -Fc) made by the db-backup service.
#
#   scripts/restore-db.sh drill [dump-file]
#       Practice restore into a throw-away database, compared with the live
#       one, then dropped. Touches nothing live. Without a file: newest dump.
#       (db-backup already does this weekly by itself.)
#
#   scripts/restore-db.sh live <dump-file>
#       Real restore. Loads the dump into a NEW database first; only when that
#       succeeds are the apps stopped and the databases swapped. The replaced
#       database is kept under another name, so the swap can be undone.
#
#   scripts/restore-db.sh undo <kept-database>
#       Swap back to the database a `live` restore replaced.
#
# Where dumps are:
#   on this server:  docker exec yq-db-backup ls -lt /backups
#                    docker cp yq-db-backup:/backups/<file> .
#   off-site:        docker exec yq-backup-offsite sh /ops/offsite.sh list
#                    docker exec yq-backup-offsite sh /ops/offsite.sh fetch <file> /tmp/restore
#                    docker cp yq-backup-offsite:/tmp/restore/<file> .
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

MODE="${1:-}"
ARG="${2:-}"
APPS=(backend-1 backend-2 evolution)

usage() { sed -n '2,24p' "$0"; exit 1; }
# Reads SQL from stdin. psql_run must not touch stdin: it would swallow the
# operator's answer to the confirmation question.
psql_in() { docker exec -i "$PG_CONTAINER" psql -X -U "$PG_USER" -d postgres -v ON_ERROR_STOP=1 "$@"; }
psql_run() { psql_in "$@" < /dev/null; }

if [ "$MODE" = drill ]; then
  if [ -n "$ARG" ]; then
    [ -f "$ARG" ] || usage
    docker cp "$ARG" yq-db-backup:/tmp/drill.dump >/dev/null
    docker exec yq-db-backup sh /ops/db-backup.sh restore-test /tmp/drill.dump
    docker exec yq-db-backup rm -f /tmp/drill.dump
  else
    docker exec yq-db-backup sh /ops/db-backup.sh restore-test
  fi
  exit
fi

[ -f "$ENV_FILE" ] || { echo "env file not found: $ENV_FILE" >&2; exit 1; }
PG_USER="$(env_value DB_USER postgres)"
LIVE_DB="$(env_value DB_NAME yq_queue)"
STAMP="$(date -u +%Y%m%d%H%M%S)"

# Swap $1 in as the live database and keep the current one as $2.
swap_in() {
  echo "==> Stopping the apps"
  compose stop "${APPS[@]}"
  # From here on, whatever happens, start the apps again.
  trap 'echo "==> Starting the apps"; compose start "${APPS[@]}"' EXIT
  psql_in -q <<SQL
SELECT pg_terminate_backend(pid) FROM pg_stat_activity
 WHERE datname IN ('$LIVE_DB', '$1') AND pid <> pg_backend_pid() \g /dev/null
BEGIN;
ALTER DATABASE "$LIVE_DB" RENAME TO "$2";
ALTER DATABASE "$1" RENAME TO "$LIVE_DB";
COMMIT;
SQL
}

confirm() {
  echo "$1"
  read -r -p "Type the database name ($LIVE_DB) to continue: " answer
  [ "$answer" = "$LIVE_DB" ] || { echo "Aborted: nothing was changed."; exit 1; }
}

case "$MODE" in
  live)
    [ -f "$ARG" ] || usage
    confirm "This REPLACES the live database '$LIVE_DB' with $ARG. Changes made since that dump disappear from the app."
    NEW_DB="${LIVE_DB}_restored_$STAMP"
    KEPT_DB="${LIVE_DB}_before_$STAMP"
    echo "==> Loading the dump into $NEW_DB (the site keeps running)"
    docker cp "$ARG" "$PG_CONTAINER:/tmp/restore.dump" >/dev/null
    psql_run -qc "CREATE DATABASE \"$NEW_DB\""
    if ! docker exec "$PG_CONTAINER" pg_restore -U "$PG_USER" -d "$NEW_DB" --no-owner --no-privileges --exit-on-error /tmp/restore.dump; then
      psql_run -qc "DROP DATABASE \"$NEW_DB\""
      docker exec "$PG_CONTAINER" rm -f /tmp/restore.dump
      echo "The dump could not be loaded. The live database was not touched." >&2
      exit 1
    fi
    docker exec "$PG_CONTAINER" rm -f /tmp/restore.dump
    # The restricted app role lives outside the dump: give it access again.
    if [ -n "$(env_value APP_DB_USER)" ]; then
      DB_NAME_OVERRIDE="$NEW_DB" "$APP_DIR/scripts/db-app-role.sh"
    fi
    swap_in "$NEW_DB" "$KEPT_DB"
    echo "==> Restored. The previous database is kept as $KEPT_DB."
    echo "    Undo:   scripts/restore-db.sh undo $KEPT_DB"
    echo "    Later:  docker exec $PG_CONTAINER dropdb -U $PG_USER $KEPT_DB"
    echo "    If the dump is older than the running version, run the deploy again to apply migrations."
    ;;
  undo)
    [[ "$ARG" =~ ^[A-Za-z0-9_]+$ ]] || usage
    [ "$(psql_run -tAc "SELECT 1 FROM pg_database WHERE datname = '$ARG'")" = 1 ] || { echo "No database named $ARG" >&2; exit 1; }
    confirm "This swaps '$ARG' back in as the live database."
    swap_in "$ARG" "${LIVE_DB}_undone_$STAMP"
    echo "==> Back on the earlier database. The other one is kept as ${LIVE_DB}_undone_$STAMP."
    ;;
  *) usage ;;
esac
