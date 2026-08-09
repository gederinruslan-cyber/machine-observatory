## 1. Probe outcome model

- [x] 1.1 Migration `enrichment.agent_probe`: agent_key PK, outcome
  (`ok | unreachable | invalid | no_uri`), probed_uri (null for no_uri),
  http_status (nullable), consecutive_failures, probed_at — worker-owned,
  idempotent, replayed on startup like existing enrichment migrations
- [x] 1.2 Extend the agent registration job into the probe job: stale-first
  selection (never-probed first, then probed_at older than the staleness
  threshold), per-run cap, `no_uri` outcomes written without HTTP, one fetch
  producing both the outcome row and (on success) the registration upsert
- [x] 1.3 Unit tests with mocked fetch: each outcome category recorded,
  consecutive_failures increments/resets, no_uri short-circuits, stale-first
  ordering, cap respected

## 2. Tier classification and breakdown views

- [x] 2.1 Migration `views.v_agent_liveness`: one tier per agent with precedence
  earning > reachable > registered-only > inert, joining v_agents,
  enrichment.agent_probe, and the attributed-payments join; guarded like
  existing agent views
- [x] 2.2 Migration `views.v_agent_liveness_breakdown`: per-tier counts + total
  from v_agent_liveness (single source for every surface)
- [x] 2.3 Integration tests over seeded fixtures covering all four tiers:
  precedence (earning with failed probe), probed-dead vs never-probed
  distinction, breakdown sums to total

## 3. CI fixtures

- [x] 3.1 Add `scripts/ci/seed-agent-probes.sql` seeding probe outcomes that
  place the fixture agents in all four tiers; wire into ci.yml's integration
  seed sequence after the agent fixtures

## 4. API

- [x] 4.1 `GET /agents`: add liveness tier to list items and a tier filter
  param (validated against the four tiers); keep pagination/sort contracts
- [x] 4.2 `GET /agents/:id`: add liveness object (tier, latest probe outcome,
  probed_at; null provenance when never probed)
- [x] 4.3 Agents stats surface: expose the breakdown (per-tier counts + total)
  read from v_agent_liveness_breakdown
- [x] 4.4 API integration tests: tier present in list/profile, tier filter,
  breakdown endpoint shape, unknown-tier filter rejected

## 5. Web

- [x] 5.1 Agents index: tier chip per row + tier filter control; absent
  liveness degrades unlabeled (no fabricated tier)
- [x] 5.2 Agent profile: tier chip with probe provenance ("last probed …",
  outcome); never-probed renders as registered-only with no provenance line
- [x] 5.3 Landing page: functional-share figure on the stats surface computed
  from the breakdown at render time, labeled as an index figure, calibrating
  state when unavailable

## 6. Validation

- [x] 6.1 Quality gates green: lint, typecheck, format:check, unit tests,
  integration tests (local DATABASE_URL)
- [x] 6.2 Run the probe job against the live local DB and sanity-check the
  breakdown against `docs/research/market-actuality-2026-08.md` expectations
  (majority non-functional ecosystem-wide; record what our indexed population
  shows)
- [x] 6.3 Run `spec-reviewer` and `chain-reviewer` on the diff; confirm
  conformance (two schema domains, read-only API, no chain-fact writes) and
  constant traceability
