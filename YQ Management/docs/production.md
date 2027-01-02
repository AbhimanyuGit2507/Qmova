# Production

How the live system is built and run. To secure or upgrade the server step by
step, follow [GO_LIVE_RUNBOOK.md](GO_LIVE_RUNBOOK.md).

## What runs

One Ubuntu server with Docker Compose (`docker-compose.production.yml`):

```
Internet -> Caddy (80/443) -> qmova.<domain>      frontend   (Next.js, 3001)
                           -> api.<domain>        backend-1, backend-2 (NestJS, 3000)
                                                  |- db         PostgreSQL 16
                                                  |- redis      cache, limits, job queues
                                                  '- evolution  WhatsApp gateway, internal only
db-backup       nightly dump + weekly restore test
backup-offsite  encrypted copy to another provider (profile "offsite")
migrate         one-off container for database migrations (profile "tools")
```

Only Caddy is reachable from outside; it also gets the certificates. Volumes that
hold data: `pgdata` (database), `uploads`, `dbbackups`, `redisdata`,
`evolutiondata`, `caddy_data`. Never delete them.

Two backends run side by side so a deploy has no downtime. Details:
`backend/docs/deploy-multi-instance.md`.

## Settings

Everything is in `/var/www/yq/YQ Management/.env` on the server (`chmod 600`),
never in the repository. `.env.production.example` explains each one, and
`docker-compose.production.yml` lists every optional setting.

A new setting the code reads must be added to the compose file (and for
`NEXT_PUBLIC_` names, to `frontend/Dockerfile`), or the server never sees it.
`backend/src/config/__tests__/compose-env.spec.ts` fails when that is forgotten.
`NEXT_PUBLIC_` values are compiled into the website: they are public, and a change
needs a deploy, not a restart.

## Deploying

A push to `main` runs CI. When it passes, `.github/workflows/deploy.yml` runs
`scripts/deploy.sh` on the server for exactly that commit:

1. checks settings, free space, and that no other deploy is running;
2. builds images tagged with the commit, from committed files only;
3. saves a database dump in `/var/backups/yq` and verifies it can be read;
4. runs migrations, then replaces backend-1, backend-2 and the website, waiting
   for each to be healthy; a failure puts the previous versions back;
5. reloads Caddy and checks the public addresses.

| Task | Command (in the app folder) |
| --- | --- |
| deploy by hand | `scripts/deploy.sh` |
| undo the last deploy | `scripts/rolling-deploy.sh rollback` |
| apply a change in `.env` | `scripts/rolling-deploy.sh restart` |
| what runs now | `scripts/rolling-deploy.sh status` |
| switch on the server protections again | `scripts/secure-server.sh` (every deploy runs it) |
| logs | `scripts/compose.sh logs -f backend-1` |
| database prompt | `docker exec -it yq-postgres psql -U postgres -d yq_queue` |

Use `scripts/compose.sh`, not plain `docker compose`: plain compose does not know
which versions are pinned and would replace them.

A rollback does not undo migrations, so they must work with the previous version
too: first add, and remove only in a later release.

Sign in to the server with an SSH key only. Never put a server password in a
command, a script or this repository.

## Staging

A second, smaller server with its own `.env`: own domain, own secrets, test
payment keys, and no copy of real customer data.

```bash
DEPLOY_ENV=staging scripts/deploy.sh
export COMPOSE_OVERRIDE_PATH="$PWD/docker-compose.staging.yml"    # for the other scripts
```

`docker-compose.staging.yml` adds: hidden from search engines, Ozow in test mode,
own login cookies, and no WhatsApp gateway, so staging cannot message real people
(`COMPOSE_PROFILES=whatsapp` starts it for a spare number). `deploy.sh` refuses
live payment keys on staging. Leave `BREVO_API_KEY` and the AWS keys empty, or mail
is really sent.

## WhatsApp gateway

It has no public address. The app talks to it at `http://evolution:8080`, QR codes
come through the app, and the gateway reports back to `api.<domain>`. To open its
own screens, tunnel from your computer, then open <http://localhost:8080/manager>:

```bash
IP=$(ssh root@SERVER docker inspect -f '{{range.NetworkSettings.Networks}}{{.IPAddress}}{{end}}' yq-evolution)
ssh -L 8080:$IP:8080 root@SERVER
```

## Backups

- Every 24 hours a dump, kept 14 days on the server, and every 7 days a real
  restore into a throw-away database that is compared with the live one.
- With the `offsite` profile, dumps and uploaded files are encrypted and copied to
  another provider every 6 hours, kept 30 days.
- `scripts/restore-db.sh` practises a restore (`drill`), restores (`live`) and takes
  a restore back (`undo`).
- Backups contain encrypted fields as they are: without `FIELD_ENCRYPTION_KEYS`,
  `ENCRYPTION_KEY` and `OFFSITE_ENCRYPTION_PASSWORD` they are not usable. Keep those
  off the server.

## Monitoring

| What | Where |
| --- | --- |
| site or API down, certificate expiring | `.github/workflows/uptime.yml`, every 30 minutes, opens a GitHub issue |
| delayed updates, failed jobs, late or failed backups | the backend, every 5 minutes, to `ALERT_EMAIL` and `ALERT_WEBHOOK_URL` |
| numbers for a dashboard | `GET /health/metrics` with `Authorization: Bearer $METRICS_TOKEN` |
| masked logs and failed outbox events, read-only | `GET /health/logs` and `GET /health/outbox` with `Authorization: Bearer $DIAGNOSTICS_TOKEN` |
| code errors | Sentry, when `SENTRY_DSN` is set |

`/health/logs` takes `level` (default `warn`), `since`, `context`, `contains` and
`limit`, and shows one backend since its last deploy (`server` says which; ask again
for the other). Contact details, tokens and full ids are masked, but a name in a
message is not recognised, so treat the token like a password. To switch it off,
remove it from `.env` and run `scripts/rolling-deploy.sh restart`.

GitHub may delay its checks. For minute-by-minute checks point an external monitor
at `https://api.<domain>/health/ready` and the site.
