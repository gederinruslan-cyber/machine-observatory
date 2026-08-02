## 1. Service images

- [x] 1.1 Add `apps/indexer/Dockerfile` (two-stage, `node:24-alpine`, pnpm frozen lockfile) that includes the `@observatory/shared` workspace dependency, runs `ponder codegen` in the build, and starts via `ponder start`
- [x] 1.2 Add `apps/worker/Dockerfile` (two-stage) that includes `@observatory/shared`, keeps `tsx` at runtime, and starts via the worker entrypoint (`tsx src/index.ts` — migrate then schedule)
- [x] 1.3 Build both images from the repo root and confirm they produce runnable images with no missing-dependency errors (shared resolved, ponder codegen present)

## 2. Production compose + proxy

- [x] 2.1 Add `docker-compose.prod.yml`: `postgres` (image postgres:16, persistent named volume, `postgres-init` mount, healthcheck, NO published ports), `indexer`, `worker`, `api` (built images, `restart: unless-stopped`, `depends_on` postgres healthy, `env_file`), and `caddy`
- [x] 2.2 Add `deploy/Caddyfile`: automatic-TLS reverse proxy for the API public host → `api:3001`; Caddy is the only service publishing 80/443
- [x] 2.3 Wire the two-write-owner / read-only-reader topology via `DATABASE_URL` env (indexer + worker write, API read-only); Postgres reachable only on the internal network
- [x] 2.4 Add healthchecks: Postgres `pg_isready`; API `/health`; document indexer/worker liveness via compose restart + logs

## 3. Env + secrets contract

- [x] 3.1 Add `.env.prod.example` documenting every variable (`DATABASE_URL`, `PONDER_RPC_URL_8453`, `HYPERSYNC_URL`/token, `IPFS_GATEWAY`, `X402SCAN_TOTAL_URL`, API `PORT`, `API_PUBLIC_HOST`, `SITE_URL`) with guidance and no real secrets
- [x] 3.2 Update `.gitignore` to exclude `.env` and `.env.*` except `.env.prod.example`; confirm no secret is committed
- [x] 3.3 Verify every vendor endpoint is env-driven (grep the codebase): RPC, HyperSync, IPFS gateway, x402scan — swappable without a code change

## 4. Backups + deploy script

- [x] 4.1 Add a nightly backup script (`deploy/backup.sh`): `pg_dump | gzip` → off-box storage (Hetzner Storage Box via sftp/rsync, or S3-compatible), timestamped, pruning beyond a retention window (e.g. 14 daily + 8 weekly)
- [x] 4.2 Add `deploy.sh`: `git pull` → `docker compose -f docker-compose.prod.yml build` → `up -d --remove-orphans`
- [x] 4.3 Document the restore procedure (stop writers → restore chosen dump → restart) in the runbook

## 5. Hetzner runbook

- [x] 5.1 Write `docs/deploy/hetzner.md` §provision: CPX31-class server (4 vCPU / 8 GB, EU), OS, non-root user
- [x] 5.2 §harden: SSH-keys-only, firewall allowing only 22/80/443, fail2ban, `.env` perms 600
- [x] 5.3 §deploy: install Docker + compose, clone repo, set `.env`, `docker compose -f docker-compose.prod.yml up -d`; confirm only Caddy exposes ports and the API answers over HTTPS
- [x] 5.4 §frontend: build the web with OpenNext and deploy to Cloudflare; point Cloudflare DNS at the API host; resolve the ACME-vs-Cloudflare-proxy choice (DNS challenge or grey-cloud)
- [x] 5.5 §go-live run order: postgres up → worker migrations → `seed:archive` (x402 history) → indexer syncs agents from 41663783 + settlements from 48509900 → daily jobs; how to watch progress and cross-check classified totals vs x402scan before first light
- [x] 5.6 §credentials checklist: every external account to obtain (Base archive RPC, Envio HyperSync token, IPFS gateway, x402scan endpoint, Cloudflare + domain, Hetzner server + Storage Box) and rough monthly cost vs the <$100 envelope

## 6. Validation

- [x] 6.1 Build all three images locally and boot `docker-compose.prod.yml` against a throwaway `.env` (dummy RPC fine for boot); confirm Postgres healthy, worker migrations applied, indexer starts, API answers through Caddy, and only 80/443 are published
- [x] 6.2 Confirm the compose has no web service and no published Postgres port; secrets are only in the gitignored `.env`
- [x] 6.3 Dry-run the backup script against the local DB (dump + restore into a scratch database) to prove the round-trip
- [x] 6.4 Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format:check` — green (no app code changed, but keep the gates honest); lint/validate the compose and Dockerfiles (`docker compose config`, hadolint if available)
- [x] 6.5 Code-review pass invoking `spec-reviewer` (topology conforms to architecture hosting/decoupling/two-schema rules; API read-only; only proxy exposed) and `chain-reviewer` (any addresses/blocks in compose/runbook — e.g. startBlock 41663783 — trace to docs/research)
