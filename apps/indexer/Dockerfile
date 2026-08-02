# Production image for the Ponder indexer. Build from the repo root:
#   docker build -f apps/indexer/Dockerfile -t observatory-indexer .
# Includes the @observatory/shared workspace dependency (unlike the API image).
FROM node:24-alpine AS build
RUN corepack enable && corepack prepare pnpm@11.1.2 --activate
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/indexer/package.json apps/indexer/
# `@observatory/indexer...` includes the package and its workspace deps (shared).
RUN pnpm install --frozen-lockfile --filter "@observatory/indexer..."
COPY packages/shared packages/shared
COPY apps/indexer apps/indexer
# Deterministic type codegen (no RPC); bakes ponder-env.d.ts into the image.
RUN pnpm --filter @observatory/indexer codegen
# `pnpm deploy` bundles the injected shared workspace dep into a standalone dir.
# The deploy flattens the package, so vendor the repo-root base tsconfig and
# repoint the extends — Ponder's config build (vite/esbuild) reads it.
RUN pnpm --filter @observatory/indexer --prod deploy --legacy /out \
  && cp tsconfig.base.json /out/tsconfig.base.json \
  && sed -i 's#../../tsconfig.base.json#./tsconfig.base.json#' /out/tsconfig.json \
  && find /out -name '*.test.ts' -delete

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out ./
# Ponder's internal metrics/health port (kept internal — never published).
EXPOSE 42069
# Invoke ponder directly (no pnpm at runtime — avoids pnpm's verify-deps install).
CMD ["node_modules/.bin/ponder", "start"]
