#!/bin/bash
# Server-side deploy script called by GitHub Actions
# Location: scripts/deploy.sh

set -e

GIT_DIR="/var/www/yq"
APP_DIR="/var/www/yq/YQ Management"

echo "====> Syncing latest code with origin/main..."
cd "$GIT_DIR"

git fetch origin main
if [ -n "$(git status --porcelain)" ]; then
    echo "Notice: Local modifications or untracked files detected in $GIT_DIR."
    echo "Stashing changes safely before syncing to origin/main..."
    git stash -u -m "deploy_auto_stash_$(date +%Y%m%d_%H%M%S)" || true
fi
git reset --hard origin/main
git clean -fd -e ".env" -e "YQ Management/.env"

cd "$APP_DIR"

echo "====> Validating .env file..."
if [ ! -f .env ]; then
    echo "ERROR: .env file missing in $APP_DIR! Deployment aborted."
    exit 1
fi

echo "====> Preparing shared dependencies for Docker builds..."
rm -rf ./frontend/shared ./backend/shared
cp -r "./shared" "./frontend/shared"
node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('./frontend/package.json','utf8'));if(p.dependencies?.['@yq/shared'])p.dependencies['@yq/shared']='file:./shared';fs.writeFileSync('./frontend/package.json',JSON.stringify(p,null,2)+'\n');"
cp -r "./shared" "./backend/shared"
node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('./backend/package.json','utf8'));if(p.dependencies?.['@yq/shared'])p.dependencies['@yq/shared']='file:./shared';fs.writeFileSync('./backend/package.json',JSON.stringify(p,null,2)+'\n');"
rm -f ./backend/package-lock.json ./frontend/package-lock.json

echo "====> Building Backend Docker image..."
docker build -t ghcr.io/yqglobal/yq-management-backend:latest ./backend

echo "====> Building Frontend Docker image..."
PAYSTACK_PUB="$(grep -E '^PAYSTACK_PUBLIC_KEY=' .env | head -n1 | cut -d= -f2- | tr -d '\"' | tr -d "'")"
SA_EMAIL="$(grep -E '^SUPER_ADMIN_EMAIL=' .env | head -n1 | cut -d= -f2- | tr -d '\"' | tr -d "'")"
docker build \
  --build-arg NEXT_PUBLIC_API_URL=https://api.qmova.yqbuddy.com \
  --build-arg NEXT_PUBLIC_BACKEND_URL=https://api.qmova.yqbuddy.com \
  --build-arg NEXT_PUBLIC_WS_URL=https://api.qmova.yqbuddy.com \
  --build-arg NEXT_PUBLIC_APP_URL=https://qmova.yqbuddy.com \
  --build-arg NEXT_PUBLIC_DOMAIN_BASE=qmova.yqbuddy.com \
  --build-arg NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_51TncmkIdVVmQLEG3kmpaJE7ROAPd9XcW94BzXuJoLlEjuGCMVflLVSw3chR4GL3IlI9Wnq2WkQKtkVrhxGRSB8mA00G5T3CIYn \
  --build-arg NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY="${PAYSTACK_PUB}" \
  --build-arg NEXT_PUBLIC_SUPER_ADMIN_EMAIL="${SA_EMAIL:-yqbuddysa@gmail.com}" \
  -t ghcr.io/yqglobal/yq-management-frontend:latest ./frontend

git checkout -- frontend/package.json backend/package.json
rm -rf frontend/shared backend/shared

echo "====> Running Safe Database Migrations..."
# Back up first, and never delete a failed migration's record to force a
# retry: a half-applied migration must be resolved by hand
# (npx prisma migrate resolve --applied|--rolled-back <name>).
BACKUP_DIR="/var/backups/yq"
mkdir -p "$BACKUP_DIR"
docker exec yq-postgres pg_dump -U postgres -Fc yq_queue > "$BACKUP_DIR/pre-deploy-$(date +%Y%m%d-%H%M%S).dump"
FAILED=$(docker exec yq-postgres psql -U postgres -d yq_queue -tAc   "SELECT string_agg(migration_name, ', ') FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL;")
if [ -n "$FAILED" ]; then
  echo "ERROR: unfinished migration(s): $FAILED. Resolve them before deploying."
  exit 1
fi
docker compose -f docker-compose.production.yml run --rm backend-1 npx prisma migrate deploy

echo "====> Seeding/Updating Industry Blueprints..."
docker compose -f docker-compose.production.yml run --rm backend-1 node dist/service-flow/seed-blueprints.js

echo "====> Starting new containers..."
# Recreate only the containers that have changed images or configs
docker compose -f docker-compose.production.yml up -d --remove-orphans --wait

# Clean up dangling images to save disk space
docker image prune -f || true

echo "====> Deployment Complete!"
