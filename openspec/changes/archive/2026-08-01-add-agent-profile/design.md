## Context

Everything the agent profile needs is already indexed and joined in the `views` schema from the
two prior changes:

- `views.v_agents` — identity (agent_id, owner, agentURI, current `agentWallet`) + registration
  enrichment (name, description, image, x402_support, active).
- `views.v_agent_payments` — per-settlement attribution: `(agent_key, agent_id, settlement_id,
  role ∈ {earning, spend}, amount, block_timestamp)`.

What is missing is only the read/presentation layer: a per-agent rollup, two API endpoints, and
two pages. This change adds exactly that. Binding constraints (unchanged): the API is read-only
over the `views` schema (never chain-fact tables), USDC volume is BigInt-safe strings, and the
web inherits the landing-page identity + graceful-offline degradation.

Verified locally against real Base data (1,675 agents loaded, e.g. "ClawNews"), so the views this
builds on are known to hold real, joinable data.

## Goals / Non-Goals

**Goals:**

- Per-agent x402 earnings/spend rollup view over `v_agent_payments`.
- `GET /agents` (paginated, sortable by earnings/recency) and `GET /agents/:id` (canonical
  profile, 404 on miss), read-only over views.
- Agents index page + agent profile page, landing-page identity, offline/not-found states.
- CI fixture + e2e coverage (mocked + real-DB) for both endpoints.

**Non-Goals:**

- Leaderboards as a distinct ranked product (this is "leaderboard-lite" via list sorting) and the
  narrated feed — separate changes.
- Reputation scores on the profile (Reputation Registry isn't indexed yet).
- Search / full-text / filtering beyond sort + pagination.
- Running the operational agent/settlement backfills — orthogonal; this renders whatever is loaded.
- Any indexer, chain-fact, or `enrichment`-write change.

## Decisions

### 1. `:id` is the numeric agent_id, resolved within the canonical registry

Agents are keyed `(chain_id, registry_address, agent_id)`, but a numeric `agent_id` is the
URL-friendly, human-facing handle. `GET /agents/:id` matches `v_agents.agent_id = :id` on the
canonical Base registry (single chain + registry today). Multi-registry/multi-chain later
disambiguates with the full `agent_key`; the DTO already carries chain_id/registry_address so the
response is forward-compatible. *Alternative rejected:* the full colon-delimited `agent_key` in
the URL — uglier and unnecessary while there is one registry.

### 2. Rollup as a view; list/profile LEFT JOIN it so no-activity agents resolve to zeros

`views.v_agent_activity` aggregates `v_agent_payments` grouped by agent: earning/spend counts and
USDC-atomic volumes. It only has rows for agents with activity; the list and profile queries LEFT
JOIN `v_agents → v_agent_activity` and COALESCE to zero, so an agent with no x402 activity still
renders (most agents, given attribution is sparse). Keeps the aggregate simple and the "still
resolves" requirement in the read query where it belongs.

### 3. Pagination/sort in the API query, not baked into views

`v_agent_list` is `v_agents LEFT JOIN v_agent_activity` (identity + name + wallet + active +
earnings rollup). The API applies `ORDER BY` (`earnings` → earning volume desc; `recent` →
created_block desc), `LIMIT` (default 50, hard max 100), and `OFFSET`. Sorting in SQL over the
view keeps it index-friendly and avoids materializing per sort. Default sort = earnings desc
(the most interesting first), tie-broken by agent_id for determinism.

### 4. Profile assembled from a few small reads, not one mega-join

`GET /agents/:id` runs: (a) one row from `v_agents` (identity + registration) → 404 if absent;
(b) the agent's `v_agent_activity` rollup (COALESCE zeros); (c) a bounded `LIMIT 25` of recent
`v_agent_payments` rows (role, amount, timestamp, settlement_id) ordered by block_timestamp desc.
Three cheap indexed reads compose the profile object — clearer and cheaper than a single wide
join, and each maps directly to a DTO section.

### 5. Reuse `atomicToUsd`; share via a small util

The USDC formatting helper already lives in `stats.service.ts` (exported). To avoid a cross-service
import smell, move `atomicToUsd` into a tiny `apps/api/src/usd.ts` and have both stats and agents
import it. Volumes stay `numeric(78,0)` strings end to end; never coerced to JS number.

### 6. Web: two server-rendered pages inheriting the landing pattern

`/agents` (index) and `/agents/[id]` (profile) are server components that fetch the API with the
same `no-store` + short-timeout + try/catch degradation the landing page uses. Offline → a
calibrating state; unknown agent → Next.js `notFound()`. A small typed client
(`app/lib/agents.ts`) wraps the two endpoints and validates shape. Visual identity (Fraunces/IBM
Plex Mono, ink/paper/phosphor tokens, existing CSS) is reused — no new design system.

## Risks / Trade-offs

- **Most agents have zero x402 activity** (attribution is sparse until wallets overlap
  settlements) → the list still reads well sorted by earnings (active agents float up) and the
  profile renders identity/registration regardless; a UI empty-state covers no-activity agents.
- **`OFFSET` pagination degrades on deep pages** → acceptable at current scale (tens of thousands
  of agents); a keyset cursor is a later optimization, called out not silently adopted.
- **`agent_id` collision across registries** → guarded by single-registry scope now; DTO carries
  chain_id/registry so the contract survives multi-registry.
- **Registration `services` is arbitrary JSON** → the profile passes it through as a typed-unknown
  array and the page renders known fields defensively (name/endpoint), ignoring the rest.
- **`v_agent_activity` volumes are large** → summed as `numeric`, returned as strings, formatted
  via `atomicToUsd` (BigInt) — no overflow.

## Migration Plan

1. Add a worker migration: `views.v_agent_activity` (per-agent earning/spend rollup over
   `v_agent_payments`) and `views.v_agent_list` (`v_agents` LEFT JOIN the rollup). Guarded on the
   agent views existing (like migrations 008–010); idempotent, replayed on worker startup.
2. Extract `atomicToUsd` to `apps/api/src/usd.ts`; repoint `stats.service.ts`.
3. Add the API `agents` module: schema mappings for the new views, `AgentListItemDto` /
   `AgentProfileDto`, service (list + profile + recent), controller (`/agents`, `/agents/:id`).
4. Add web `/agents` and `/agents/[id]` pages + the typed client + offline/not-found states.
5. Extend `scripts/ci/seed-agents.sql` with an agent carrying both earning and spend activity (so
   the rollup/list/profile have non-trivial data), and add e2e tests (mocked + real-DB lanes)
   covering list pagination/sort, a populated profile, the unknown-agent 404, and no-registration.
6. Rollback: all additive (new views + endpoints + pages); reverting touches nothing existing.

## Open Questions

- **Default list page size** — 50 assumed; confirm against the intended index layout.
- **Recent-settlements depth on the profile** — 25 assumed; may grow once the profile page design
  firms up.
- **Counterparty on recent settlements** — v1 shows role/amount/time/settlement_id only; joining
  the buyer/seller (and later their agent, if any) is a fast follow.
