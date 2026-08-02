# deployment Specification

## Purpose

The production runtime for the Machine Observatory: a single-box Docker Compose topology
(Postgres colocated with the indexer, worker, and API; Cloudflare frontend), a TLS-terminating
reverse proxy as the sole ingress, container images for every backend service, an
env-swappable vendor/secrets contract, nightly off-box backups with a restore procedure, and a
documented one-time go-live/backfill run order — implementing the architecture spec's "Cost and
hosting envelope" at the ops layer. Host-agnostic, with a Hetzner reference runbook.

## Requirements

### Requirement: Single-box production topology

The system SHALL provide a production Docker Compose (`docker-compose.prod.yml`) that runs, on a
single host, Postgres 16, the Ponder indexer, the enrichment worker, and the NestJS API as
long-running services. Postgres SHALL be colocated with the indexer on the same host and each
service SHALL declare a restart policy and, where it exposes a health signal, a healthcheck. The
Next.js frontend SHALL NOT run in this compose; it SHALL be built with OpenNext and deployed to
Cloudflare.

#### Scenario: Stack starts in dependency order

- **WHEN** the operator runs the production compose
- **THEN** Postgres becomes healthy first, then the indexer, worker, and API start against it,
  each with a restart policy so a crashed service recovers automatically

#### Scenario: Frontend is not on the box

- **WHEN** the production compose is inspected
- **THEN** it contains no web/frontend service; the frontend is documented as an OpenNext build
  deployed to Cloudflare

### Requirement: Container images for every backend service

The system SHALL provide a production container image for each backend service — indexer, worker,
and API. The indexer and worker images SHALL bundle their `@observatory/shared` workspace
dependency so they build reproducibly from the repository. Images SHALL run the services'
production entrypoints (the indexer via `ponder start`, the worker via its migrate-then-schedule
entrypoint, the API via its compiled server).

#### Scenario: Images build from the repo

- **WHEN** each service image is built from the repository root
- **THEN** it installs from the frozen lockfile, includes `@observatory/shared` where required,
  and produces a runnable image with no missing-dependency errors

### Requirement: Only the reverse proxy is publicly exposed

The system SHALL place a reverse proxy (Caddy) in the compose that terminates TLS automatically
for the API's public hostname and is the ONLY service publishing host ports (80 and 443).
Postgres and the internal services SHALL bind to the internal Docker network only and SHALL NOT
publish host ports. The Cloudflare-hosted frontend SHALL reach the API over HTTPS through the
proxy.

#### Scenario: Postgres is not reachable from the internet

- **WHEN** the running stack's exposed ports are inspected
- **THEN** only the proxy's 80/443 are published; Postgres and the API container port are
  reachable only on the internal network

#### Scenario: API served over automatic TLS

- **WHEN** a client requests the API's public hostname over HTTPS
- **THEN** the proxy serves it with an automatically provisioned certificate and forwards to the
  internal API service

### Requirement: Vendors are swappable by environment only

Every external data vendor — the Base RPC, HyperSync, the IPFS gateway, and the x402scan
reconciliation endpoint — SHALL be configured exclusively through environment variables, with no
value hardcoded in a way that requires a code change to swap. The repository SHALL commit a
`.env.prod.example` documenting every required variable; the real `.env` SHALL be gitignored and
never committed.

#### Scenario: RPC provider swap

- **WHEN** the operator changes `PONDER_RPC_URL_8453` in `.env` and restarts the indexer
- **THEN** the indexer uses the new provider with no code change or rebuild required

#### Scenario: Example env documents every variable

- **WHEN** an operator reads `.env.prod.example`
- **THEN** it lists every variable the stack needs (database URL, RPC, HyperSync, IPFS gateway,
  x402scan totals, API port, public API host, site URL) with guidance, and contains no real
  secrets

### Requirement: Nightly Postgres backups with a restore procedure

The system SHALL provide a nightly `pg_dump` backup of the Postgres database to off-box storage
(a Hetzner Storage Box or S3-compatible object storage) with a documented retention window, and
SHALL document a restore procedure. Backups SHALL be reproducible from a scheduled job, not a
manual step.

#### Scenario: A nightly backup is produced and retained

- **WHEN** the backup job runs on its schedule
- **THEN** a timestamped dump is written to off-box storage and dumps older than the retention
  window are pruned

#### Scenario: Restore is documented

- **WHEN** an operator needs to recover the database
- **THEN** the runbook provides an ordered restore procedure from a chosen dump

### Requirement: Documented go-live and backfill run order

The system SHALL document (and script where sensible) the one-time go-live order: apply worker
migrations, run the x402 historical seed (`seed:archive`), sync the indexer (agents from block
41663783 and settlements from 48509900) to head, and let the daily worker jobs (facilitator
sync, commerce classification, x402scan reconciliation) take over. The runbook SHALL explain how
to watch sync progress and how to cross-check the classified x402 totals against x402scan before
announcing production readiness.

#### Scenario: Operator brings the observatory to first light

- **WHEN** an operator follows the documented run order on a fresh box
- **THEN** the archive is seeded, live indexing reaches head, the daily jobs run, and the
  operator can compare classified totals against x402scan before announcing first light

### Requirement: Host-agnostic compose with a Hetzner reference runbook

The production compose SHALL run on any Docker host without modification; host-specific
concerns (server provisioning, OS hardening, firewall, and backup storage) SHALL live in a
Hetzner runbook (`docs/deploy/hetzner.md`) rather than in the compose. The runbook SHALL cover
provisioning a CPX31-class server, hardening it (SSH-keys-only, a firewall allowing 22/80/443,
fail2ban), installing Docker, deploying the stack, wiring Cloudflare DNS and the frontend to the
API host, and the credentials the operator must obtain.

#### Scenario: Compose runs on a non-Hetzner host

- **WHEN** the compose is run on any Docker-capable host
- **THEN** it starts without Hetzner-specific edits; only provisioning/firewall/backup steps
  differ, and those live in the runbook

#### Scenario: Runbook lists required credentials

- **WHEN** an operator reads the runbook before deploying
- **THEN** it enumerates every external account/credential to obtain (Base RPC, HyperSync token,
  IPFS gateway, x402scan endpoint, Cloudflare + domain, Hetzner server + Storage Box)
