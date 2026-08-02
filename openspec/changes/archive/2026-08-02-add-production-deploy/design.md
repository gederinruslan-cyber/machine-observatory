## Context

The stack is built, tested, and proven locally against real Base data (1.5k settlements, 60k
agents, the full UI). What's missing is a way to run it in production. The architecture spec
already fixes the target in its "Cost and hosting envelope" requirement — a single EU root
server, Postgres colocated with the indexer, Cloudflare frontend, under $100/month, RPC swappable
without code change — plus "API decoupled from indexer" (the API keeps serving while the indexer
restarts) and "Single source of chain facts" (only Ponder writes chain-fact tables). This change
implements those at the ops layer.

Current build reality: only `apps/api/Dockerfile` exists (a two-stage pnpm build using
`pnpm deploy --legacy` because the API has no injected workspace deps). The indexer runs
`ponder start` and the worker runs `tsx src/index.ts` (which migrates then schedules cron) — both
depend on `@observatory/shared`, so their images must include that workspace package. The
frontend already builds via OpenNext for Cloudflare. Postgres is `postgres:16`; the enrichment
schema is created by `docker/postgres-init/01-enrichment-schema.sql`.

## Goals / Non-Goals

**Goals:**

- One `docker-compose.prod.yml` running Postgres + indexer + worker + API on a single host, with
  restart policies and healthchecks; Postgres and internals internal-only.
- Production Dockerfiles for the indexer and worker (bundling `@observatory/shared`).
- A Caddy reverse proxy: the only exposed service, automatic TLS for the API host.
- A committed `.env.prod.example` and gitignored real `.env`; all vendors swappable via env.
- Nightly `pg_dump` to off-box storage + a restore procedure.
- A Hetzner runbook + a documented/scripted go-live/backfill order.
- Host-agnostic compose; a `deploy.sh` pull-and-restart.

**Non-Goals:**

- Multi-node/HA, Kubernetes, autoscaling, blue/green.
- A CI/CD auto-deploy pipeline (a manual `deploy.sh` is enough).
- Creating the external accounts (RPC/HyperSync/Cloudflare/Hetzner) — the runbook lists them.
- The zero-downtime indexer schema-flip (app-level; separate architecture concern).
- Deploying the web anywhere but Cloudflare (OpenNext build, documented, not in compose).

## Decisions

### 1. Single-box Docker Compose, Postgres colocated

One `docker-compose.prod.yml` with five services: `postgres`, `indexer`, `worker`, `api`,
`caddy`. This is the literal shape of the spec's "single EU root server, Postgres colocated with
the indexer". Services share a private bridge network; only `caddy` publishes host ports. Compose
(not Kubernetes) because the whole point is a cheap, legible single box under $100/month.
*Alternative rejected:* managed Postgres (RDS/Neon) + separate app hosting — pricier and fights
the "self-owned Postgres that Ponder flips schemas against" model.

### 2. Reuse the API Dockerfile pattern; add indexer + worker images

The indexer and worker Dockerfiles mirror `apps/api/Dockerfile` (two-stage, `node:24-alpine`,
pnpm from the frozen lockfile) with one difference: they must include `@observatory/shared`. So
their build stage copies `packages/shared` and filters install/deploy to include it (drop
`--legacy`, or copy the built shared package into the runtime image). The worker image keeps
`tsx` at runtime (its start script) since the entrypoint is `tsx src/index.ts`; the indexer image
runs `ponder start`. Both need Ponder codegen to have run — codegen is deterministic and part of
the indexer build. *Alternative considered:* compiling the worker to JS — unnecessary; `tsx` in a
pinned image is fine and matches how it already runs.

### 3. Caddy for TLS + sole ingress

Caddy terminates TLS automatically (ACME) for the API's public hostname and reverse-proxies to
`api:3001` on the internal network. It is the only service with `ports:` published (80/443).
Postgres has no `ports:` at all (internal DNS `postgres:5432`); the API/indexer/worker are
reachable only in-network. This satisfies "only the proxy is publicly exposed" and "Postgres not
reachable from the internet". *Alternative rejected:* Nginx + certbot — more moving parts than
Caddy's built-in ACME for a single host.

### 4. Env is the single seam for vendors and secrets

All vendor endpoints and secrets come from a single `.env` consumed by compose `env_file`:
`DATABASE_URL` (internal), `PONDER_RPC_URL_8453`, `HYPERSYNC_URL`/token, `IPFS_GATEWAY`,
`X402SCAN_TOTAL_URL`, API `PORT`, `API_PUBLIC_HOST` (for Caddy), `SITE_URL`. A committed
`.env.prod.example` documents each; `.gitignore` excludes `.env*` except the example. Swapping a
provider is an env edit + `docker compose up -d <service>` — no rebuild. This directly implements
the architecture "RPC provider swap" scenario and keeps the "never commit RPC URLs or API keys"
rule.

### 5. Two Postgres write-owners, one API reader — enforced by env, not new code

Ponder (indexer) owns chain-fact schemas; the worker owns `enrichment`/`views` (migrations run on
worker startup); the API connects read-only (its pool already sets
`default_transaction_read_only=on`). All three point at the same `postgres` service via
`DATABASE_URL`. No code changes — the separation is already in the app; the compose just wires the
same DB to all three. The enrichment schema is seeded by the existing `postgres-init` mount.

### 6. Backups: nightly pg_dump sidecar → off-box

A small scheduled job (a cron on the host, or a lightweight compose service running
`pg_dump | gzip` on a timer) writes timestamped dumps to a Hetzner Storage Box over SSH/rsync (or
S3-compatible via `mc`/`aws`), pruning beyond the retention window (e.g. 14 daily + 8 weekly).
Restore is documented as: stop writers → `pg_restore`/`psql` the chosen dump → restart. Dumps go
off-box so a lost server is recoverable. *Alternative considered:* WAL archiving / PITR — heavier
than needed for this scale; nightly logical dumps are the pragmatic minimum.

### 7. Go-live order respects the two backfill mechanisms

Documented order on a fresh box: (1) `docker compose up -d postgres` → enrichment schema created;
(2) start `worker` → migrations apply (facilitator_wallets, archive/views schemas, commerce_class,
agent views); (3) run the one-shot `seed:archive` (worker `seed:archive`, HyperSync) to fill
`payments_archive`; (4) start `indexer` → Ponder backfills agents from 41663783 and settlements
from 48509900 to head (the RPC-heavy step; HyperRPC optional to accelerate); (5) daily jobs
(facilitator sync, `commerce-class`, `x402scan-reconcile`) run on the worker's cron. The runbook
shows how to tail progress (`docker compose logs -f indexer`, row counts) and how to compare
classified totals to x402scan before announcing first light.

### 8. Deploy = pull + build + up

`deploy.sh`: `git pull` → `docker compose -f docker-compose.prod.yml build` →
`up -d --remove-orphans`. Manual, legible, sufficient. The web is deployed separately with
`pnpm --filter @observatory/web deploy` (OpenNext → Cloudflare).

## Risks / Trade-offs

- **Single box = single point of failure** → accepted at this scale and cost; mitigated by
  off-box nightly backups + a documented rebuild-from-runbook path. The API keeps serving from
  Postgres while the indexer restarts (architecture "API decoupled").
- **Agent backfill is RPC-heavy** (7.7M blocks via Ponder) → mitigated by a paid archive RPC or
  HyperRPC; the runbook flags this as the one place to spend, and it is a one-time burst.
- **Indexer + Postgres + worker on 8 GB** → CPX31 (4 vCPU/8 GB) is the sizing floor; the runbook
  notes bumping to a dedicated box if sync pressure or the sync cache grows; Ponder's sync cache
  can be pruned.
- **Caddy ACME needs port 80/443 reachable + correct DNS** → runbook sequences DNS before first
  start; Cloudflare proxying must be set to not break ACME (grey-cloud the API host or use DNS
  challenge).
- **`tsx` at runtime for the worker** → pinned Alpine image + pinned tsx; acceptable and matches
  current behavior; can compile later if desired.
- **Secrets in `.env` on the box** → file perms `600`, never committed; the runbook covers this.

## Migration Plan

1. Add `apps/indexer/Dockerfile` and `apps/worker/Dockerfile` (shared-aware); verify each builds.
2. Add `docker-compose.prod.yml` (postgres/indexer/worker/api/caddy), `deploy/Caddyfile`,
   `.env.prod.example`; update `.gitignore` for `.env*`.
3. Add the nightly backup script + a `deploy.sh`.
4. Write `docs/deploy/hetzner.md` (provision → harden → install → deploy → Cloudflare → go-live →
   backup/restore → credentials checklist).
5. Validate locally: build all images, `docker compose -f docker-compose.prod.yml up` against a
   throwaway env (dummy RPC ok for boot; real RPC for a smoke sync), confirm only Caddy exposes
   ports, API answers through the proxy, worker migrates, indexer starts.
6. Rollback: the change is additive (new files only); deleting them reverts to dev-only. Nothing
   in `apps/*` runtime code changes.

## Open Questions

- **Backup transport**: Hetzner Storage Box over `rsync`/`sftp` vs an S3-compatible bucket via
  `mc`/`rclone` — pick based on the operator's storage choice (runbook documents both).
- **Cloudflare ↔ ACME**: DNS-challenge (Cloudflare API token) vs grey-clouding the API host for
  HTTP-challenge — choose during the first deploy.
- **Indexer metrics/health**: whether to expose Ponder's internal health to a local uptime check
  only (not public) — default yes, internal-only.
