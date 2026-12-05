# Multi-instance deploys (2 backend replicas, zero downtime)

Infra-as-code only; none of this has been run against a real server yet (see
"Not yet verified").

## Topology

```
client -> Caddy (api.$DOMAIN_BASE) -> backend-1:3000
                                   -> backend-2:3000
                                   both -> Postgres, Redis
```

- `docker-compose.production.yml` defines two services, `backend-1` and
  `backend-2`, from one shared block. Plain `docker compose`, no swarm.
  Separate services let a deploy recreate one replica at a time.
- Each replica has its own image variable (`BACKEND_IMAGE_1`, `BACKEND_IMAGE_2`)
  pinned to a registry digest, kept in `$STATE_DIR/images.env`
  (default `/var/lib/qmova-deploy`, outside the repo).
- The `backend` network alias resolves to both replicas (used by Caddy's
  on-demand TLS `ask` URL).

## How the pieces behave

- **Socket.IO**: uses `@socket.io/redis-adapter` (`src/redis/redis-io.adapter.ts`),
  so room broadcasts reach clients on either replica. Caddy also sets a sticky
  cookie (`lb_policy cookie qmova_lb`) so a client's long-polling handshake
  stays on one replica; WebSocket upgrades are proxied by `reverse_proxy`.
  If a client is forced to reconnect (replica restart), it lands on the other
  replica and rejoins its rooms.
- **Health**: `GET /health` is liveness (cheap). `GET /health/ready` is
  readiness: 200 only if Postgres (`SELECT 1`) and Redis (`PING`) answer within
  2s and the process is not draining; else 503. Caddy checks it every 2s
  (2 fails to remove, 2 passes to add); container healthchecks use it too.
- **Graceful shutdown** (`src/common/shutdown/graceful-shutdown.ts`): on
  SIGTERM the replica flips readiness to 503, keeps serving for
  `SHUTDOWN_DRAIN_MS` (10s in compose) so Caddy removes it, then runs
  `app.close()` (in-flight requests finish, module destroy hooks run) and exits.
  `SHUTDOWN_FORCE_EXIT_MS` (30s) forces exit; `stop_grace_period` is 40s.
  `app.enableShutdownHooks()` is intentionally not used: its own signal handler
  would close immediately and skip the drain. Keep
  `SHUTDOWN_DRAIN_MS` > health interval x fails (2s x 2 = 4s plus a probe).
- **Cron / scheduled work**: every `@Cron` in `src` is wrapped in
  `@SingleInstance(name, ttl)` (`src/common/cron/single-instance.decorator.ts`),
  a Redis `SET NX PX` lock, so each tick runs on one replica; if Redis is down
  the tick is skipped (fail-closed). New cron jobs MUST add `@SingleInstance`
  below `@Cron`. No BullMQ repeatable jobs or `setInterval` schedulers exist
  in `src` at the time of writing; BullMQ workers are safe to run on both
  replicas (a job is claimed by one worker).

## Deploy (normally via the GitHub workflow)

`.github/workflows/deploy.yml` on the VPS runner:

1. Builds the backend image, pushes `ghcr.io/yqglobal/yq-management-backend:<sha12>`
   and resolves the pushed **digest** (`repo@sha256:...`).
2. Takes the pre-deploy DB backup and checks for unfinished migrations.
3. Runs `scripts/rolling-deploy.sh deploy <digest-ref>`:
   - rejects anything that is not `name@sha256:<64 hex>`;
   - snapshots the current digests to `previous.env`;
   - runs `prisma migrate deploy` and the blueprint seed with the new image
     (failure here aborts before any replica is touched);
   - for replica 1 then 2: pin digest, recreate only that service, wait for its
     container health, pause `SETTLE_SECONDS` (6s) for Caddy to mark it up;
   - on any failure, restores the previous digests, one replica at a time.
4. Updates frontend + Caddy, reloads Caddy.

Rules for safe zero-downtime: migrations must be backward compatible
(expand, then contract in a later release), because old and new replicas serve
traffic together during the roll.

## Operator steps

First-time setup on the VPS:

1. Ensure `.env` exists in the app dir (secrets stay there; the repo only
   references it by path). Optional: `STATE_DIR` (default `/var/lib/qmova-deploy`,
   must be writable by the runner user).
2. The runner needs `docker login ghcr.io` rights; the workflow logs in with
   `GITHUB_TOKEN` (`packages: write`). The package must allow that repo.
3. Trigger the deploy workflow (or `workflow_dispatch`). The first deploy has no
   previous digest, so it cannot auto-roll back.

Manual operations (from the app dir, with the same env as the workflow):

```bash
bash scripts/rolling-deploy.sh status
bash scripts/rolling-deploy.sh deploy ghcr.io/yqglobal/yq-management-backend@sha256:<digest>
bash scripts/rolling-deploy.sh rollback     # back to the digests before the last deploy
```

Checks:

```bash
docker compose -f docker-compose.production.yml --env-file .env \
  --env-file /var/lib/qmova-deploy/images.env config -q
docker compose -f docker-compose.production.yml exec caddy caddy validate --config /etc/caddy/Caddyfile
curl -s https://api.$DOMAIN_BASE/health/ready
```

Always pass both `--env-file` flags (the `.env` and `images.env`) when running
`docker compose` by hand against this file; otherwise replicas fall back to the
`:latest` default image and a recreate would unpin them.

## Not yet verified

- No `docker compose config`, `caddy validate`, or `shellcheck` run (none
  installed in the authoring environment); YAML parses, `bash -n` passes, and
  the script's deploy/failure/rollback paths were exercised only against a fake
  `docker` binary.
- Caddy cookie attributes for the sticky cookie on the cross-origin
  frontend -> API calls, and health-check timing versus the drain window,
  need a real staging check (open a websocket, restart a replica, confirm
  reconnect and no 5xx).
- Redis remains a single instance; a Redis outage makes both replicas not
  ready.
- `backend/docker-compose.prod.yml` and `backend/nginx/` are a separate legacy
  single-instance setup and were not changed.
