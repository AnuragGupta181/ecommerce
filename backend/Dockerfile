# syntax=docker/dockerfile:1
# API image (docs/AWS.md section 4). Two targets:
#   runtime  the API itself: compiled code and production packages only
#   tools    migrations and the store setup seed, which need the dev packages

FROM node:24.24.0-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
# openssl: Prisma's migration engine.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g pnpm@12.9.1
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
# `pnpm install` generates the Prisma client, so the schema must already be here.
COPY prisma ./prisma
RUN --mount=type=cache,id=haat-pnpm,target=/pnpm/store pnpm install --frozen-lockfile --store-dir /pnpm/store
COPY . .
RUN pnpm build

FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Scripts are skipped because the only one generates the Prisma client, already compiled into dist.
RUN --mount=type=cache,id=haat-pnpm,target=/pnpm/store pnpm install --prod --frozen-lockfile --ignore-scripts --store-dir /pnpm/store

# RDS only accepts TLS. This public bundle lets the API verify it is talking to the real database.
FROM base AS certs
ADD https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /certs/global-bundle.pem
RUN chmod 644 /certs/global-bundle.pem

FROM build AS tools
COPY --from=certs /certs /certs
ENV NODE_ENV=production
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM node:24.24.0-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=certs /certs /certs
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
# Only STORAGE_DRIVER=local writes here; production uses Cloudinary.
RUN mkdir uploads && chown node:node uploads
USER node
EXPOSE 4000
CMD ["node", "dist/server.js"]
