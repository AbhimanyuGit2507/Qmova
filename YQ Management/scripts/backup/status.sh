# shellcheck shell=sh
# Shared by the backup scripts (plain POSIX sh: runs in alpine containers).
# Writes one small JSON file per job; the backend alerts when one goes stale
# (backend/src/health/ops-alerts.service.ts).
STATUS_DIR="${STATUS_DIR:-/ops-status}"

now() { date -u +%s; }

# last_success <job>: epoch seconds, 0 when it has never succeeded.
last_success() {
  value=$(sed -n 's/.*"lastSuccess":\([0-9]*\).*/\1/p' "$STATUS_DIR/$1.json" 2>/dev/null)
  echo "${value:-0}"
}

# record <job> ok|failed <short note>
record() {
  if [ "$2" = ok ]; then ok=true; success=$(now); else ok=false; success=$(last_success "$1"); fi
  note=$(printf '%s' "$3" | tr -d '"\\\n' | cut -c1-200)
  mkdir -p "$STATUS_DIR"
  printf '{"job":"%s","ok":%s,"lastAttempt":%s,"lastSuccess":%s,"note":"%s"}\n' \
    "$1" "$ok" "$(now)" "$success" "$note" > "$STATUS_DIR/$1.json.tmp"
  mv "$STATUS_DIR/$1.json.tmp" "$STATUS_DIR/$1.json"
  if [ "$ok" = true ]; then echo "[$1] ok: $note"; else echo "[$1] FAILED: $note" >&2; fi
}
