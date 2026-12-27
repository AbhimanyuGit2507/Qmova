#!/usr/bin/env bash
# What the server went through in a period of time. Only reads, changes nothing.
#
#   scripts/server-check.sh                                      # the last hour
#   scripts/server-check.sh "2026-12-26 19:50" "2026-12-26 20:15"  # UTC
#
# .github/workflows/server-check.yml runs this on the server. Anyone can read
# the output of a public repository's workflows, so print counts and fixed
# words only: never a log line, a customer's detail, an address or a host name.
set -uo pipefail

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
FORMAT='^20[0-9]{2}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}$'
MAX_HOURS=24

until_text="${2:-$(date -u '+%Y-%m-%d %H:%M')}"
[[ "$until_text" =~ $FORMAT ]] || die 'write the end as "YYYY-MM-DD HH:MM" (UTC)'
until_s=$(date -u -d "$until_text UTC" +%s 2>/dev/null) || die "the end is not a real time"
since_text="${1:-$(date -u -d "@$((until_s - 3600))" '+%Y-%m-%d %H:%M')}"
[[ "$since_text" =~ $FORMAT ]] || die 'write the start as "YYYY-MM-DD HH:MM" (UTC)'
since_s=$(date -u -d "$since_text UTC" +%s 2>/dev/null) || die "the start is not a real time"
[ "$since_s" -lt "$until_s" ] || die "the start must be before the end"
[ $((until_s - since_s)) -le $((MAX_HOURS * 3600)) ] || die "at most $MAX_HOURS hours at a time"

have() { command -v "$1" >/dev/null 2>&1; }
step() { printf '\n== %s\n' "$*"; }
journal() { journalctl --utc -q --no-pager --since "$since_text:00 UTC" --until "$until_text:00 UTC" "$@" 2>/dev/null; }
logs() { docker logs -t --since "$since_s" --until "$until_s" "$1" 2>&1; }
# Lines with a time in, "HH:MM=count" out. Quiet minutes are left out.
per_minute() {
  grep -oE '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}' | cut -c12-16 | sort | uniq -c |
    awk '{printf "%s%s=%s", (NR > 1 ? " " : ""), $2, $1} END {print (NR ? "" : "none")}'
}
count() { grep -ciE "$1" || true; }

printf 'From %s to %s UTC. Now %s.\n' "$since_text" "$until_text" "$(date -u '+%Y-%m-%d %H:%M')"

step "Server"
echo "started: $(uptime -s) ($(uptime -p))"
echo "restarted during or after this period: $([ "$(date -d "$(uptime -s)" +%s)" -ge "$since_s" ] && echo yes || echo no)"
echo "disk used: $(df -P / | awk 'NR==2 {print $5}'), memory free: $(free -m | awk '/^Mem:/ {print $7}') MB"

step "Containers now"
for c in $(docker ps -a --filter name=yq- --format '{{.Names}}' | sort); do
  docker inspect -f '{{.State.Status}} since {{slice .State.StartedAt 0 16}}, restarts {{.RestartCount}}, out of memory {{.State.OOMKilled}}, exit code {{.State.ExitCode}}' "$c" |
    sed "s/^/$c: /"
done

step "System"
if have journalctl && [ -n "$(journalctl -q -n 1 --no-pager 2>/dev/null)" ]; then
  kernel=$(journal -k -o cat)
  echo "out of memory: $(count 'out of memory|oom-kill' <<<"$kernel")"
  echo "network card went down: $(count 'link is down|link down' <<<"$kernel")"
  echo "disk errors: $(count 'i/o error|ext4-fs error' <<<"$kernel")"
  echo "firewall refused on 80 or 443: $(count 'UFW BLOCK.*DPT=(80|443) ' <<<"$kernel")"
  echo "system errors: $(journal -p err -o cat | grep -c .)"
  # Strangers knock on SSH all day: minutes with none hint at a lost network.
  echo "outside connections to SSH per minute: $(journal -t sshd -t sshd-session -o short-iso | per_minute)"
else
  echo "the system journal cannot be read by $(id -un)"
fi

step "Proxy"
proxy=$(logs yq-caddy)
echo "log lines per minute: $(per_minute <<<"$proxy")"
echo "upstream failures: $(count 'dial tcp|no upstreams available|connection refused.*upstream' < <(grep '"logger":"http' <<<"$proxy"))"
certs=$(grep -E '"logger":"(tls|http.acme)' <<<"$proxy" | grep -E '"level":"error"')
echo "certificate errors: $(grep -c . <<<"$certs")"
echo "  too many requests: $(count 'rateLimited|too many' <<<"$certs")"
echo "    for our whole domain: $(count 'too many certificates \([0-9]+\) already issued for \\*"' <<<"$certs")"
echo "    for one address: $(count 'too many failed authorizations|exact set of' <<<"$certs")"
echo "    for this server: $(count 'too many new orders|too many (new )?registrations' <<<"$certs")"
echo "  name does not exist: $(count 'NXDOMAIN' <<<"$certs")"
echo "  could not reach the issuer: $(count 'i/o timeout|deadline exceeded|no route to host|network is unreachable|server misbehaving' <<<"$certs")"

step "App, database and cache"
for c in yq-backend-1 yq-backend-2 yq-frontend yq-postgres yq-redis; do
  if [ "$(date -d "$(docker inspect -f '{{.State.StartedAt}}' "$c" 2>/dev/null)" +%s 2>/dev/null || echo 0)" -gt "$until_s" ]; then
    echo "$c: replaced since then, so its log is gone"
    continue
  fi
  log=$(logs "$c")
  echo "$c: $(grep -c . <<<"$log") lines, errors $(count '"level":(50|60)|"level":"(error|fatal)"|\bERROR\b|\bFATAL\b|\bPANIC\b' <<<"$log")"
done

if have sar; then
  step "Load and network, every 10 minutes"
  day=$since_s
  while [ "$day" -le "$until_s" ]; do
    file=$(date -u -d "@$day" '+/var/log/sysstat/sa%d')
    from=00:00:00; to=23:59:59
    [ "$(date -u -d "@$day" +%F)" = "${since_text% *}" ] && from="${since_text#* }:00"
    [ "$(date -u -d "@$day" +%F)" = "${until_text% *}" ] && to="${until_text#* }:59"
    if [ -r "$file" ]; then
      LC_ALL=C sar -q -f "$file" -s "$from" -e "$to" 2>/dev/null |
        awk '/^[0-9]/ && $2 ~ /^[0-9]+$/ {print $1, "load", $4}'
      LC_ALL=C sar -n DEV -f "$file" -s "$from" -e "$to" 2>/dev/null |
        awk '/^[0-9]/ && $2 ~ /^(eth|en)/ {print $1, "network kB/s in", $5, "out", $6}'
    fi
    day=$(($(date -u -d "$(date -u -d "@$day" +%F) UTC" +%s) + 86400))
  done
fi
exit 0
