#!/bin/sh
# Encrypted off-site copies, run inside the backup-offsite container (rclone).
#
#   offsite.sh loop                 copy new files every 6 hours
#   offsite.sh once                 copy now
#   offsite.sh list                 list the database dumps held off-site
#   offsite.sh fetch <dump> <dir>   download and decrypt one database dump
#   offsite.sh fetch-uploads <dir>  download and decrypt all uploaded files
#
# Everything is encrypted here with OFFSITE_ENCRYPTION_PASSWORD before upload.
# Without that password the copies cannot be read by anyone, including you:
# keep it, and FIELD_ENCRYPTION_KEYS, in a password manager off this server.
set -u
BACKUP_DIR="${BACKUP_DIR:-/backups}"
UPLOADS_DIR="${UPLOADS_DIR:-/uploads}"
OFFSITE_RETENTION_DAYS="${OFFSITE_RETENTION_DAYS:-30}"
. "$(dirname "$0")/status.sh"

for name in OFFSITE_BUCKET OFFSITE_ACCESS_KEY_ID OFFSITE_SECRET_ACCESS_KEY OFFSITE_ENCRYPTION_PASSWORD; do
  eval "value=\${$name:-}"
  if [ -z "$value" ]; then
    record backup-offsite failed "$name is not set"
    # Do not spin: the container restarts on exit.
    [ "${1:-loop}" = loop ] && sleep 300
    exit 1
  fi
done

export RCLONE_CONFIG_STORE_TYPE=s3
export RCLONE_CONFIG_STORE_PROVIDER="${OFFSITE_PROVIDER:-Other}"
export RCLONE_CONFIG_STORE_ENDPOINT="${OFFSITE_ENDPOINT:-}"
export RCLONE_CONFIG_STORE_REGION="${OFFSITE_REGION:-auto}"
export RCLONE_CONFIG_STORE_ACCESS_KEY_ID="$OFFSITE_ACCESS_KEY_ID"
export RCLONE_CONFIG_STORE_SECRET_ACCESS_KEY="$OFFSITE_SECRET_ACCESS_KEY"
# The key may be limited to this bucket, so never try to create it.
export RCLONE_CONFIG_STORE_NO_CHECK_BUCKET=true
export RCLONE_CONFIG_VAULT_TYPE=crypt
export RCLONE_CONFIG_VAULT_REMOTE="store:$OFFSITE_BUCKET/encrypted"
RCLONE_CONFIG_VAULT_PASSWORD="$(printf '%s' "$OFFSITE_ENCRYPTION_PASSWORD" | rclone obscure -)" || exit 1
export RCLONE_CONFIG_VAULT_PASSWORD

copy_all() {
  if ! rclone copy "$BACKUP_DIR" vault:db --include 'yq-*.dump'; then
    record backup-offsite failed "could not copy database dumps"; return 1
  fi
  # Never deletes off-site uploads: a file removed here may still be wanted.
  if ! rclone copy "$UPLOADS_DIR" vault:uploads; then
    record backup-offsite failed "could not copy uploads"; return 1
  fi
  newest=$(rclone lsf vault:db --include 'yq-*.dump' | sort | tail -n 1)
  if [ -z "$newest" ]; then
    record backup-offsite failed "no database dump is stored off-site yet"; return 1
  fi
  # A stopped db-backup must not make expiry delete the last good copies.
  local_newest=$(ls -1 "$BACKUP_DIR"/yq-*.dump 2>/dev/null | sort | tail -n 1)
  if [ -n "$(find "$BACKUP_DIR" -name 'yq-*.dump' -mtime -3 2>/dev/null | head -n 1)" ]; then
    rclone delete vault:db --include 'yq-*.dump' --min-age "${OFFSITE_RETENTION_DAYS}d" ||
      echo "[backup-offsite] could not expire old dumps" >&2
  fi
  if [ "$newest" != "$(basename "$local_newest")" ]; then
    record backup-offsite failed "newest off-site dump is $newest, not the local one"; return 1
  fi
  record backup-offsite ok "$newest and uploads"
}

case "${1:-loop}" in
  once) copy_all ;;
  list) rclone lsl vault:db ;;
  fetch) rclone copy "vault:db/${2:?dump name}" "${3:?target dir}" ;;
  fetch-uploads) rclone copy vault:uploads "${2:?target dir}" ;;
  loop)
    # The first dump may still be running when this container starts.
    while true; do
      if copy_all; then sleep 21600; else sleep 900; fi
    done
    ;;
  *) sed -n '2,13p' "$0"; exit 1 ;;
esac
