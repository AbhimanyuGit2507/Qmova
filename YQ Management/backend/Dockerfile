FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY shared ./shared

# Install all dependencies (including dev for build)
RUN npm install

# Compile @yq/shared TypeScript to CommonJS JS so runtime `require('@yq/shared')` works in Node
RUN npx tsc -p shared/tsconfig.json

# Copy Prisma schema and generate client
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npx prisma generate

# Copy the rest of the application
COPY . .

# Build the NestJS application
RUN NODE_OPTIONS="--max-old-space-size=4096" npm run build

# Production Stage
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Install production dependencies using compiled @yq/shared from builder
COPY package*.json ./
COPY --from=builder /app/shared ./shared
RUN npm install --omit=dev

# Copy generated Prisma client
COPY --from=builder /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

# Copy built application and prisma folder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./

# The app runs without root rights and may write only here.
RUN mkdir -p uploads logs && chown node:node uploads logs
USER node

# scripts/secure-server.sh: this version can sign in to Redis, and can read
# encrypted fields before it writes them.
LABEL qmova.redis-password=1 qmova.encryption-read-first=1

EXPOSE 3000

# Start script: Starts the app (migrations handled externally)
CMD ["node", "dist/main"]
