FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY shared ./shared

# Install all dependencies (including dev for build)
RUN npm install

# Compile @yq/shared TypeScript to CommonJS JS so runtime `require('@yq/shared')` works in Node
RUN npx tsc shared/*.ts --outDir shared --module commonjs --moduleResolution node --target ES2022 --esModuleInterop --skipLibCheck \
  && node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('shared/package.json','utf8'));p.main='index.js';p.types='index.ts';fs.writeFileSync('shared/package.json',JSON.stringify(p,null,2));"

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
RUN sed -i 's/"main": "index.ts"/"main": "index.js"/' shared/package.json
RUN npm install --omit=dev

# Copy generated Prisma client
COPY --from=builder /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

# Copy built application and prisma folder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./
COPY --from=builder /app/scripts ./scripts

EXPOSE 3000

# Start script: Starts the app (migrations handled externally)
CMD ["node", "dist/main"]
