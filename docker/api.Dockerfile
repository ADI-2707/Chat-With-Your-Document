FROM node:24-bookworm-slim AS deps
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.34.10 --activate
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY eval/package.json ./eval/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS models
COPY scripts/prefetch-models.mjs ./scripts/prefetch-models.mjs
ENV MODELS_CACHE_DIR=/models
RUN node scripts/prefetch-models.mjs

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api
RUN pnpm --filter @lens/shared build && pnpm --filter api build

FROM node:24-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production
ENV MODELS_CACHE_DIR=/models
RUN corepack enable && corepack prepare pnpm@10.34.10 --activate
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=build --chown=node:node /app/packages/shared/dist ./packages/shared/dist
COPY --from=build --chown=node:node /app/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=build --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=build --chown=node:node /app/apps/api/tsconfig.json ./apps/api/tsconfig.json
COPY --from=build --chown=node:node /app/apps/api/drizzle.config.ts ./apps/api/drizzle.config.ts
COPY --from=build --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=build --chown=node:node /app/apps/api/src/db/schema.ts ./apps/api/src/db/schema.ts
COPY --from=build --chown=node:node /app/apps/api/src/db/migrations ./apps/api/src/db/migrations
COPY --from=build --chown=node:node /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=models --chown=node:node /models /models
USER node
EXPOSE 4000
CMD ["pnpm", "--filter", "api", "start"]
