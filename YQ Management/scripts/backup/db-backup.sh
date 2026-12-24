#!/bin/sh
# Database backups, run inside the db-backup container (needs pg_dump 16 and
# PGHOST/PGUSER/PGPASSWORD/PGDATABASE).
#
#   db-backup.sh loop                    dump every BACKUP_INTERVAL_HOURS and test a
#                                        restore every RESTORE_TEST_EVERY_DAYS
#   db-backup.sh once                    one dump now
#   db-backup.sh restore-test [file]     restore a dump (default: newest) into a
#                                        throw-away database and compare it with live
#   db-backup.sh healthy                 exit 0 when the last dump is recent enough
set -u
BACKUP_DIR="${BACKUP_DIR:-/backups}"
BACKUP_INTERVAL_HOURS="${BACKUP_INTERVAL_HOURS:-24}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
RESTORE_TEST_EVERY_DAYS="${RESTORE_TEST_EVERY_DAYS:-7}"
TEST_DB="yq_restore_test"
. "$(dirname "$0")/status.sh"

newest_dump() { ls -1t "$BACKUP_DIR"/yq-*.dump 2>/dev/null | head -n 1; }

# One at a time: a manual dump started in the same second as the scheduled one
# would share its file.
dump() { (flock 9 && dump_locked) 9> /tmp/dump.lock; }

dump_locked() {
  name="yq-$(date -u +%Y%m%dT%H%M%SZ).dump"
  tmp="$BACKUP_DIR/$name.tmp"
  # Reading the table of contents back proves the file is complete.
  if pg_dump -Fc -f "$tmp" && pg_restore --list "$tmp" >/dev/null; then
    mv "$tmp" "$BACKUP_DIR/$name"
    # Expire old dumps only after a new one exists.
    find "$BACKUP_DIR" -name 'yq-*.dump' -mtime +"$BACKUP_RETENTION_DAYS" -delete
    record backup-db ok "$name $(wc -c < "$BACKUP_DIR/$name") bytes"
  else
    rm -f "$tmp"
    record backup-db failed "pg_dump failed at $(date -u +%FT%TZ)"
    return 1
  fi
}

count() { psql -X -d "$1" -tAc "SELECT count(*) FROM \"$2\"" 2>/dev/null; }

# One at a time: a manual drill must not share the scratch database with the
# scheduled test.
restore_test() { (flock 9 && restore_test_locked "$@") 9> /tmp/restore-test.lock; }

restore_test_locked() {
  file="${1:-$(newest_dump)}"
  if [ ! -f "$file" ]; then record restore-test failed "no dump to test"; return 1; fi
  psql -X -d postgres -qc "DROP DATABASE IF EXISTS $TEST_DB" &&
    psql -X -d postgres -qc "CREATE DATABASE $TEST_DB" || {
      record restore-test failed "could not create $TEST_DB"; return 1; }

  result=failed
  note="pg_restore failed for $(basename "$file")"
  if pg_restore -d "$TEST_DB" --no-owner --no-privileges --exit-on-error "$file"; then
    result=ok
    note="$(basename "$file")"
    for table in Tenant User Customer Visit _prisma_migrations; do
      restored=$(count "$TEST_DB" "$table")
      live=$(count "$PGDATABASE" "$table")
      note="$note, $table $restored/$live"
      # Live only grows after the dump; an empty copy of a filled table is a bad backup.
      if [ -z "$restored" ] || { [ "$restored" = 0 ] && [ "${live:-0}" -gt 0 ]; }; then result=failed; fi
    done
  fi
  psql -X -d postgres -qc "DROP DATABASE IF EXISTS $TEST_DB"
  record restore-test "$result" "$note"
  [ "$result" = ok ]
}

age_hours() { echo $(( ($(now) - $(last_success "$1")) / 3600 )); }

case "${1:-loop}" in
  once) dump ;;
  restore-test) restore_test "${2:-}" ;;
  healthy) [ "$(age_hours backup-db)" -lt $((BACKUP_INTERVAL_HOURS + 6)) ] ;;
  loop)
    while true; do
      # Checked often rather than sleeping a full day, so a failed dump is
      # retried in 15 minutes and a restart does not shift or skip one.
      if [ "$(age_hours backup-db)" -ge "$BACKUP_INTERVAL_HOURS" ]; then dump; fi
      if [ -n "$(newest_dump)" ] &&
        [ "$(age_hours restore-test)" -ge $((RESTORE_TEST_EVERY_DAYS * 24)) ]; then restore_test; fi
      sleep 900
    done
    ;;
  *) sed -n '2,13p' "$0"; exit 1 ;;
esac
