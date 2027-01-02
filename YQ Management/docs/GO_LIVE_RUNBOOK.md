# Go-live runbook

Exact steps, in order, to secure and upgrade production. Nothing here has been
run against your server: each command was tried on a scratch copy where possible.
Do one section at a time and check its result before the next one.

All commands run on the server, in the app folder, unless a step says otherwise:

```bash
cd "/var/www/yq/YQ Management"
```

Rules for the whole page

- Never run plain `docker compose` here. Use `scripts/compose.sh`, which loads
  `.env` and the pinned versions. Plain compose would replace the running version.
- `.env` holds every secret. Keep `chmod 600 .env`. Never paste it anywhere.
- Before each change to it: `cp -p .env .env.before-$(date +%F-%H%M)`. Delete
  those copies when you are done, they contain secrets too.
- The commands below add lines to the end of `.env`. Run `sed -i -e '$a\' .env` once,
  so that its last line is complete and nothing is glued to it.
- Keep these in a password manager, **off the server**: `FIELD_ENCRYPTION_KEYS`,
  `ENCRYPTION_KEY`, `EMAIL_ENCRYPTION_KEY`, `OFFSITE_ENCRYPTION_PASSWORD`,
  the storage keys and `DB_PASSWORD`. Losing an encryption key loses the data.

## 1. Take a backup first

```bash
mkdir -p /var/backups/yq && chmod 700 /var/backups/yq
F=/var/backups/yq/manual-$(date +%Y%m%d-%H%M).dump
docker exec yq-postgres pg_dump -U postgres -Fc yq_queue > "$F"
docker exec -i yq-postgres pg_restore --list < "$F" | wc -l     # must be hundreds of lines
```

Use your own names if `.env` sets `DB_USER` or `DB_NAME`. Then, **from your own
computer**, copy it away: `scp root@SERVER:/var/backups/yq/manual-*.dump .`

## 2. Close the doors that are known to be open

The repository's history contains server login details (`.env.prod.ssh`) and a
super admin password that was in the seed files. Deleting files does not remove
them from history. Treat both as public.

1. **Server login.** From your computer, `ssh-copy-id root@SERVER`, check that a
   new `ssh root@SERVER` works without a password, and then on the server:

   ```bash
   passwd root
   printf 'PasswordAuthentication no\nPermitRootLogin prohibit-password\n' > /etc/ssh/sshd_config.d/00-qmova.conf
   sshd -t && systemctl reload ssh
   cat ~/.ssh/authorized_keys      # remove keys you do not recognise
   ```

   Keep the current window open until a second login has worked.
2. **Super admin password.** Change it in the app now. Turn on Google sign-in or
   the emailed code, and leave `SUPER_ADMIN_SKIP_OTP` unset or `false`.
3. **Who has access, and who has a plan without paying.** This only reads:

   ```bash
   docker exec -i yq-postgres psql -X -U postgres -d yq_queue < scripts/sql/security-review.sql
   ```

   (Before the first deploy the file is not on the server yet: run section 3,
   or copy it over with `scp`.) If a super admin, a super admin invitation or a
   paid plan is unknown to you, take a note of it, and only then remove it in the
   Super Admin screens. An unknown super admin means someone was inside: rotate
   every secret in section 4 the same day, provider keys included.
4. **Provider keys.** If they were ever in the repository or shared, make new
   ones at Stripe, Paystack, Razorpay, Ozow, Brevo, Google, Meta and AWS, put
   them in `.env`, and revoke the old ones after section 4 is done.

## 3. Deploy this version

1. In `.env`, check that `DOMAIN_BASE`, `JWT_SECRET` and `EVOLUTION_API_KEY` are
   set. Compare with `.env.production.example`. **Do not add encryption keys
   yourself**: during a rolling deploy the old copy could not read what the new one
   writes. The deploy adds them in the right order. If the file already has
   `REQUIRE_FIELD_ENCRYPTION=true` without a key, remove it: the setting was ignored
   until now and would stop the start.
2. Test on staging first if you have one ("Staging" in `docs/production.md`).
3. Merge to `main`. When CI passes, GitHub deploys that exact commit. By hand:

   ```bash
   cd /var/www/yq && git fetch origin main && git reset --hard origin/main
   "YQ Management/scripts/deploy.sh"
   ```

   It backs up, migrates, replaces one backend at a time, then the website, and
   returns to the previous version by itself if a step fails.
4. Delete the `evo.` DNS record. The WhatsApp gateway is no longer on the
   internet, and the app reaches it inside the server.

**Check**

```bash
scripts/rolling-deploy.sh status
curl -s https://api.YOUR-DOMAIN/health/ready            # "status":"ok"
curl -s -o /dev/null -w '%{http_code}\n' https://api.YOUR-DOMAIN/health/metrics    # 404 or 401
curl -s -m 5 -o /dev/null -w '%{http_code}\n' https://evo.YOUR-DOMAIN/             # 000, no answer
docker exec yq-backend-1 node -e "fetch(process.env.EVOLUTION_API_URL).then(r=>console.log('gateway',r.status))"
```

Then sign in, take a ticket, call it, finish it, and send one WhatsApp message.

Webhook addresses saved in Settings never worked before this version. They are switched
off by the update, because calls hold customer contact details. Each owner switches
theirs on under Settings > Webhooks and makes a signing secret.

**Payment notices.** In the Paystack dashboard (Settings > API Keys & Webhooks) set the
webhook address to `https://api.YOUR-DOMAIN/payments/paystack/webhook`. Plan payments
and booking payments both arrive there. If the older address ending in
`/tenant-payments/webhook/paystack` is set, it keeps working too.

**Undo**: `scripts/rolling-deploy.sh rollback`. Database changes in this release
only add things, so the previous version runs on the new database.

## 4. Rotate the secrets

Quiet hours. Everyone is signed out once, and lobby kiosks must be opened again
from their link. After each step: `curl -s https://api.YOUR-DOMAIN/health/ready`.

**Database password**

(`postgres` below is your `DB_USER`.)

```bash
NEW=$(openssl rand -hex 24)
printf "ALTER USER postgres PASSWORD '%s';\n" "$NEW" | docker exec -i yq-postgres psql -q -U postgres
sed -i '/^DB_PASSWORD=/d' .env && echo "DB_PASSWORD=$NEW" >> .env; unset NEW
scripts/compose.sh up -d --no-deps evolution db-backup
scripts/rolling-deploy.sh restart
```

Open connections keep working in between, new ones fail, so do not pause here.

**WhatsApp gateway key and webhook secret**

```bash
sed -i '/^EVOLUTION_API_KEY=/d; /^WEBHOOK_SECRET=/d' .env
echo "EVOLUTION_API_KEY=$(openssl rand -hex 24)" >> .env
echo "WEBHOOK_SECRET=$(openssl rand -hex 24)" >> .env
scripts/compose.sh up -d --no-deps evolution
scripts/rolling-deploy.sh restart
```

The app gives connected numbers the new address at its next connection check.
Send a message **to** one connected number and see that it arrives. If not, open
WhatsApp in that business's settings and connect again.

**Sign-in secret (`JWT_SECRET`).** Customer details of businesses in strict
privacy mode and SMTP passwords were encrypted with it, so the old value must
stay readable until they are moved:

```bash
OLD=$(sed -n 's/^JWT_SECRET=//p' .env | tail -n 1 | tr -d "\"'")
sed -i '/^JWT_SECRET=/d; /^LEGACY_ENCRYPTION_SECRETS=/d' .env
{ echo "JWT_SECRET=$(openssl rand -hex 32)"
  echo "ENCRYPTION_KEY=$(openssl rand -hex 32)"
  echo "EMAIL_ENCRYPTION_KEY=$(openssl rand -hex 32)"
  echo "LEGACY_ENCRYPTION_SECRETS=$OLD"; } >> .env; unset OLD
scripts/compose.sh up -d --no-deps backend-1 backend-2      # both together: about 30 s offline
docker exec yq-backend-1 node dist/ops/reencrypt-legacy-secrets.js --dry-run
docker exec yq-backend-1 node dist/ops/reencrypt-legacy-secrets.js --yes
docker exec yq-backend-1 node dist/ops/reencrypt-legacy-secrets.js --dry-run     # needsWork=0 everywhere
```

If `.env` already had an `ENCRYPTION_KEY`, keep that line and do not add another.
Save both new keys in the password manager. When the last dry run shows
`needsWork=0` and no unreadable values, delete the `LEGACY_ENCRYPTION_SECRETS`
line and run `scripts/rolling-deploy.sh restart`. If a value was unreadable
(exit code 2), leave the line in place.

**Undo**: put the previous `JWT_SECRET` back **and keep** `ENCRYPTION_KEY`,
`EMAIL_ENCRYPTION_KEY` and `LEGACY_ENCRYPTION_SECRETS`.

## Server protections switch themselves on

Since this version every deploy ends with `scripts/secure-server.sh`. It does what
sections 5 and 8 describe by hand, once, and adds a Redis password:

| Protection | When |
| --- | --- |
| Restricted database user | the first deploy with this version |
| Encryption of provider keys, clinical notes and prescriptions | the first deploy |
| Redis password | the second deploy, so that a rollback always works |

Each step restarts one copy of the app at a time and checks it. One that fails puts
the old `.env` back and the deploy ends red with the site running. Passwords and keys
are made on the server and never printed.

**Copy `/var/backups/yq/encryption-key.txt` to the password manager, today.** Without
that key the encrypted data cannot be read, also not from a backup.

To do it by hand instead, put `AUTO_SECURE=0` in `.env` before deploying.

The app in the containers also runs without root rights. Uploaded files are handed over
to it during the deploy.

## 5. Turn on encryption

Only needed with `AUTO_SECURE=0`.

Encrypts stored provider tokens, Google and SSO secrets, clinical notes and
prescriptions. Section 3 must be finished first: both backends run the new version.

1. Backup, as in section 1.
2. Make the key and **save it in the password manager before going on**:

   ```bash
   echo "k1:$(openssl rand -base64 32)"
   ```

3. Put it in `.env` as `FIELD_ENCRYPTION_KEYS=k1:...`, then start both together:

   ```bash
   scripts/compose.sh up -d --no-deps backend-1 backend-2
   curl -s https://api.YOUR-DOMAIN/health/ready
   ```

   New values are now encrypted; older ones are still read as they are.
4. Encrypt what is already stored. It prints counts only and can be repeated:

   ```bash
   docker exec yq-backend-1 node dist/ops/encrypt-existing-fields.js --dry-run
   docker exec yq-backend-1 node dist/ops/encrypt-existing-fields.js --yes
   docker exec yq-backend-1 node dist/ops/encrypt-existing-fields.js --dry-run    # needsWork=0
   ```

5. Check a clinical note, a WhatsApp send and Google Calendar in the app.
6. Set `REQUIRE_FIELD_ENCRYPTION=true` and run `scripts/rolling-deploy.sh restart`.
   From now on the app refuses to start without the key.

**Undo**, in this order: remove `REQUIRE_FIELD_ENCRYPTION`, then
`docker exec yq-backend-1 node dist/ops/encrypt-existing-fields.js --yes --decrypt`,
then remove the key and restart. Removing the key first makes the values unreadable
until it is back.

Backups taken after this step need the same key.

## 6. Backups off the server

Create a private bucket (Cloudflare R2, Backblaze B2, AWS S3 or similar) at a
**different** company than the server, with a key limited to that bucket. Turn on
versioning or object lock if offered, so a break-in cannot erase the copies. Then:

```bash
cat >> .env <<'EOF'
COMPOSE_PROFILES=offsite
OFFSITE_BACKUP_EXPECTED=true
OFFSITE_PROVIDER=Cloudflare
OFFSITE_ENDPOINT=https://ACCOUNT.r2.cloudflarestorage.com
OFFSITE_REGION=auto
OFFSITE_BUCKET=your-bucket
OFFSITE_ACCESS_KEY_ID=...
OFFSITE_SECRET_ACCESS_KEY=...
OFFSITE_RETENTION_DAYS=30
EOF
echo "OFFSITE_ENCRYPTION_PASSWORD=$(openssl rand -hex 32)" >> .env    # save it off the server
scripts/compose.sh up -d --no-deps db-backup backup-offsite
scripts/rolling-deploy.sh restart
docker exec yq-db-backup sh /ops/db-backup.sh once
docker exec yq-backup-offsite sh /ops/offsite.sh once
docker exec yq-backup-offsite sh /ops/offsite.sh list
```

Database and uploaded files are encrypted before they leave the server.

**Prove it**: fetch one back and restore it into a throw-away database.

```bash
docker exec yq-backup-offsite sh /ops/offsite.sh fetch FILE.dump /tmp/restore
docker cp yq-backup-offsite:/tmp/restore/FILE.dump /var/backups/yq/
scripts/restore-db.sh drill /var/backups/yq/FILE.dump
```

The server repeats a restore test every week by itself.

## 7. Alerts

```bash
echo "ALERT_EMAIL=you@example.com" >> .env          # and/or ALERT_WEBHOOK_URL=
echo "METRICS_TOKEN=$(openssl rand -hex 24)" >> .env
scripts/rolling-deploy.sh restart
```

Mail needs a working provider (`BREVO_API_KEY` or AWS SES). You are told about
delayed updates, failed jobs and late or failed backups: once, again every 12
hours, and when it is solved.

On GitHub: Settings > Secrets and variables > Actions > Variables, set `SITE_URL`
and `API_URL`. Watch the repository (Watch > Custom > Issues), because an outage
opens an issue. Run the "Uptime" workflow once by hand to test it.

## 8. Restricted database user

Only needed with `AUTO_SECURE=0`.

The app connects as the database owner, who skips the rules that keep businesses
apart. This gives it a user without those powers. All tested flows behaved the
same with it.

```bash
export APP_DB_USER=qmova_app APP_DB_PASSWORD=$(openssl rand -hex 24)
scripts/db-app-role.sh
printf 'APP_DB_USER=%s\nAPP_DB_PASSWORD=%s\n' "$APP_DB_USER" "$APP_DB_PASSWORD" >> .env
unset APP_DB_USER APP_DB_PASSWORD
scripts/rolling-deploy.sh restart
```

Watch the log for `permission denied`: `scripts/compose.sh logs -f backend-1 backend-2`.
**Undo**: remove both lines and restart. After any database restore, run
`scripts/db-app-role.sh` again.

This is a first step, not full isolation: see
`backend/docs/security-field-encryption-and-rls.md`.

## If the site is down

Without logging in: GitHub, Actions, "Server check", Run workflow. It shows restarts, containers, load and
error counts for the period you give, in UTC. It only reads. It needs the server to be reachable; if the run
stays queued, the server is off or has no network.

On the server:

```bash
scripts/compose.sh ps
scripts/compose.sh logs --tail 100 caddy backend-1 backend-2 frontend
curl -s https://api.YOUR-DOMAIN/health/ready        # names the part that is down
df -h /                                             # a full disk stops the database
```

- It started with a deploy: `scripts/rolling-deploy.sh rollback`.
- It started with a change in `.env`: put the saved copy back, `scripts/rolling-deploy.sh restart`.
- One container is stopped: `scripts/compose.sh up -d --no-deps NAME`.
- Disk full: remove old files in `/var/backups/yq` first, then `docker image prune -a`.
  That keeps what is running but removes the versions a rollback would use. Never delete a Docker volume.

## Restore the database

Only when data is lost or damaged. A bad deploy needs a rollback, not a restore.

```bash
docker exec yq-db-backup ls -lt /backups
docker cp yq-db-backup:/backups/FILE.dump /var/backups/yq/
scripts/restore-db.sh live /var/backups/yq/FILE.dump
```

It loads the dump next to the live database, asks for confirmation, then swaps
them. Everything entered after the dump is missing afterwards. The replaced
database is kept, and the script prints the `undo` command.

**New server** (not rehearsed end to end; try it once on a spare server):

1. Run `vps-setup.sh`, clone the repository into `/var/www/yq`, and rebuild `.env`
   from the password manager.
2. `scripts/compose.sh up -d --no-deps db backup-offsite`. Leave `db-backup` off for
   now, so that it does not upload an empty database.
3. `docker exec yq-backup-offsite sh /ops/offsite.sh list`, fetch the newest dump and
   run `scripts/restore-db.sh live` with it, as above.
4. Uploads: `docker exec yq-backup-offsite sh /ops/offsite.sh fetch-uploads /tmp/uploads`,
   then copy them into the `uploads` volume.
5. `scripts/deploy.sh`, and point the DNS records at the new server.

## Regularly

- Monthly: `scripts/restore-db.sh drill`, `apt update && apt upgrade`, and the
  review in section 2.3.
- Read the "Known vulnerabilities" job in CI and update packages it names.
