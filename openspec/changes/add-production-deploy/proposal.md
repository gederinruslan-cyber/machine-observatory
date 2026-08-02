## Why

Everything is built and proven locally against real Base data, but there is no way to run it
in production — no container images for the indexer/worker, no production topology, no runbook,
no backups, no documented go-live order. The architecture spec already commits to a target
("single EU root server, Postgres colocated with the indexer, Cloudflare-hosted frontend, under
$100/month, RPC swappable without code change") but nothing implements it. This change delivers
that: a host-agnostic Docker Compose stack plus a concrete Hetzner runbook, so the observatory
can achieve "first light" on real, all-time data.

## What Changes

- **Production images**: add Dockerfiles for the **indexer** (`ponder start`) and **worker**
  (migrations + cron jobs + the one-shot seed), mirroring the existing API Dockerfile but
  bundling the `@observatory/shared` workspace dependency. The API image already exists.
- **`docker-compose.prod.yml`**: Postgres 16 (persistent named volume, bound to the internal
  network only), the indexer, the worker, and the NestJS API as long-running services with
  `restart: unless-stopped` and healthchecks. Postgres is **colocated with the indexer** on the
  one box, per the spec. The Next.js frontend is **not** in the compose — it is built with
  OpenNext and deployed to Cloudflare (documented).
- **Caddy reverse proxy** in the compose: terminates TLS automatically for the API's public
  hostname and is the **only** service publishing ports (80/443). Postgres and the internal
  services are never exposed. The Cloudflare-hosted web calls the API over real HTTPS.
- **Env/secrets contract**: a committed `.env.prod.example` documenting every variable
  (`DATABASE_URL`, `PONDER_RPC_URL_8453`, HyperSync token/URL, `IPFS_GATEWAY`,
  `X402SCAN_TOTAL_URL`, API `PORT`, public API host, `SITE_URL`); the real `.env` stays
  gitignored. Every data vendor (RPC, HyperSync, IPFS, x402scan) is swappable by editing env
  only — no code change.
- **Hetzner runbook** (`docs/deploy/hetzner.md`): provision a CPX31-class server (4 vCPU / 8 GB,
  EU), harden it (SSH-keys-only, firewall for 22/80/443, fail2ban), install Docker, clone, set
  env, bring the stack up; wire Cloudflare DNS + the frontend to the API host; deploy the web via
  OpenNext. The compose stays host-agnostic — only provisioning/firewall/backup steps are
  Hetzner-specific.
- **Backups**: a nightly `pg_dump` to a Hetzner Storage Box (or S3-compatible object storage)
  with a documented retention window and a restore procedure.
- **Go-live run order**: documented and scripted where sensible — apply migrations (worker
  startup) → run the x402 historical seed (`seed:archive`) → indexer syncs agents from block
  41663783 and settlements from 48509900 → daily worker jobs take over. Includes how to watch
  progress and how to cross-check classified totals against x402scan before announcing first light.
- **Deploy script**: a simple `git pull` + `docker compose build` + `up -d` (no CI/CD pipeline).

## Capabilities

### New Capabilities
- `deployment`: the production runtime topology (single-box compose, colocated Postgres,
  TLS-terminating proxy, internal-only data services), the env-swappable vendor contract,
  container images for every backend service, nightly backups + restore, and the documented
  one-time go-live/backfill run order.

### Modified Capabilities
<!-- None. This implements the architecture spec's existing "Cost and hosting envelope",
     "API decoupled from indexer", and "Single source of chain facts" requirements at the
     ops level; it changes no existing requirement. -->

## Impact

- **New files**: `docker-compose.prod.yml`, `apps/indexer/Dockerfile`, `apps/worker/Dockerfile`,
  `.env.prod.example`, `deploy/Caddyfile`, `docs/deploy/hetzner.md`, a nightly backup script,
  and a `deploy.sh` pull-and-restart script. `.gitignore` updated to exclude `.env`/secrets.
- **No application, indexer, or chain-fact code changes** — this is ops/config only. The
  services run exactly the code that is already tested and merged.
- **External accounts the operator must obtain** (listed in the runbook, not created here): a
  Base archive RPC endpoint, an Envio HyperSync token, an IPFS gateway, an x402scan totals
  endpoint, a Cloudflare account + domain, and the Hetzner server + Storage Box.
- **Cost**: fits the architecture envelope — a CPX31 box (~€16/mo) + Cloudflare (free) + RPC
  (~$0–49/mo) lands well under $100/month.
- **Out of scope**: multi-node/HA, Kubernetes, autoscaling, a full CI/CD pipeline, and the
  zero-downtime indexer schema-flip (an app-level concern tracked separately in the architecture
  spec).
