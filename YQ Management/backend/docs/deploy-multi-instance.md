# Multi-instance deploys (2 backend replicas, zero downtime)

Day-to-day commands are in `docs/production.md`; this page explains how the pieces
work together.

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
  (`FRONTEND_IMAGE` for the website) pinned to the image built for one commit, kept
  in `$STATE_DIR/images.env` (default `/var/lib/qmova-deploy`, outside the repo).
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

## Deploy

`scripts/deploy.sh` (run by `.github/workflows/deploy.yml`) builds images tagged with
the commit on the server, takes a verified backup, and calls
`scripts/rolling-deploy.sh deploy <backend-image> <frontend-image>`, which:

- rejects anything that is not a digest or a per-commit tag (never `latest`);
- runs `prisma migrate deploy` and the blueprint seed with the new image as the
  database owner; a failure stops before any replica is touched;
- for replica 1, replica 2, then the website: pins the image, recreates only that
  service, waits until it is healthy, and pauses `SETTLE_SECONDS` (6s) for Caddy;
- on any failure restores the previous images, one service at a time;
- keeps the images of the last finished deploy in `previous.env` for `rollback`.

Migrations must be backward compatible (expand, then contract in a later release),
because old and new replicas serve traffic together during the roll.

A setting that changes how data is written (an encryption key) must not be rolled:
the replica that does not have it yet cannot read what the other one writes. Recreate
both together: `scripts/compose.sh up -d --no-deps backend-1 backend-2`.

## Not yet verified

- The scripts were run end to end with the real compose file and stand-in app images
  (deploy, second deploy, failing deploy with automatic rollback, manual rollback,
  restart), not on the production server.
- Caddy cookie attributes for the sticky cookie on the cross-origin
  frontend -> API calls, and health-check timing versus the drain window,
  need a real staging check (open a websocket, restart a replica, confirm
  reconnect and no 5xx).
- Redis remains a single instance; a Redis outage makes both replicas not
  ready.
- `backend/docker-compose.prod.yml` and `backend/nginx/` are a separate legacy
  single-instance setup and were not changed.
