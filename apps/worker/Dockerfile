# Production image for the enrichment worker (migrations on startup + daily cron
# jobs; also runs the one-shot `seed:archive`). Build from the repo root:
#   docker build -f apps/worker/Dockerfile -t observatory-worker .
# Runs the TypeScript entrypoint via tsx (a production dependency).
FROM node:24-alpine AS build
RUN corepack enable && corepack prepare pnpm@11.1.2 --activate
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/worker/package.json apps/worker/
RUN pnpm install --frozen-lockfile --filter "@observatory/worker..."
COPY packages/shared packages/shared
COPY apps/worker apps/worker
# `pnpm deploy` bundles the injected shared workspace dep into a standalone dir;
# migrations/ and src/ are copied so the worker can migrate and run on startup.
# Vendor the repo-root base tsconfig and repoint the extends (tsx reads it).
RUN pnpm --filter @observatory/worker --prod deploy --legacy /out \
  && cp tsconfig.base.json /out/tsconfig.base.json \
  && sed -i 's#../../tsconfig.base.json#./tsconfig.base.json#' /out/tsconfig.json \
  && find /out -name '*.test.ts' -delete

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out ./
# Invoke tsx directly (no pnpm at runtime — avoids pnpm's verify-deps install).
CMD ["node_modules/.bin/tsx", "src/index.ts"]
