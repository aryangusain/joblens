# One image for both the API and the worker; the start command picks which runs.

# Prisma's migration engine needs OpenSSL, which the slim image leaves out. It's
# in the shared base because Prisma picks its engine by the version it finds
# while installing, which must match the version it finds when running.
FROM node:24-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# 1. Build the frontend.
FROM base AS web
WORKDIR /app/web
# Dependencies first, so Docker reuses this layer until they change.
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# 2. Compile the API.
FROM base AS api
WORKDIR /app/api
# npm ci also runs `prisma generate`, which needs the schema and config.
COPY api/package.json api/package-lock.json api/prisma.config.ts ./
COPY api/prisma ./prisma
RUN npm ci
COPY api/ ./
RUN npm run build
# Only runtime packages go into the final image. The scripts are skipped because
# the Prisma client is already generated and compiled.
RUN npm prune --omit=dev --ignore-scripts

# 3. The image that runs: no source code or build tools.
FROM base
WORKDIR /app/api
ENV NODE_ENV=production
ENV WEB_DIST_DIR=/app/web/dist
COPY --from=api /app/api/package.json /app/api/prisma.config.ts ./
COPY --from=api /app/api/prisma ./prisma
COPY --from=api /app/api/node_modules ./node_modules
COPY --from=api /app/api/dist ./dist
COPY --from=web /app/web/dist /app/web/dist
# Not root, so a break-in can't change the app's files.
USER node
# Node directly, not `npm start`, so SIGTERM reaches it and it can shut down cleanly.
CMD ["node", "dist/server.js"]
