## Why

The observatory now indexes agent identities and classifies x402 payments, and the
identity↔payments join already attributes activity to named agents — but none of it is
browsable. The product's whole thesis ("who, what, and why is this interesting") has no screen.
This change composes the already-indexed identity + registration + classification data into the
**agent profile** — the canonical object CLAUDE.md names as core — and the first real product UI.
It is read-only and additive: no indexer or chain-fact changes, just SQL views over existing
views plus API endpoints and pages.

## What Changes

- Add **per-agent activity rollup** views in the `views` schema (worker-owned): a per-agent x402
  earnings/spend aggregate over `views.v_agent_payments` (counts + USDC volume by role), and a
  list view joining `v_agents` with that rollup for the browse/leaderboard-lite surface.
- Add **`GET /agents`** — a paginated, sortable list of agents (agent_id, name, current
  `agentWallet`, x402 earnings total + count, active), sortable by earnings and by registration
  recency. Read-only, reads only the `views` schema.
- Add **`GET /agents/:id`** — the canonical agent profile joining ERC-8004 identity (agent_id,
  owner, agentURI, current `agentWallet`), registration enrichment (name, description, image,
  services, `x402Support`, active), and x402 behavior (earnings + best-effort spend: totals,
  counts, and a bounded list of recent settlements). Returns 404 for an unknown agent.
- Add a **web agents index page** (`/agents`) — a list/table of agents linking to profiles — and
  an **agent profile page** (`/agents/[id]`), both inheriting the landing-page visual identity and
  the graceful-offline degradation pattern.
- Extend the **CI agents fixture** and **API e2e tests** (mocked + real-DB lanes) to cover the new
  endpoints, including the empty/unknown-agent cases.

## Capabilities

### New Capabilities
- `agent-profile`: the per-agent x402 activity rollup views, the `/agents` list and `/agents/:id`
  profile API endpoints (read-only over the `views` schema), and the agents index + profile pages.

### Modified Capabilities
<!-- None. This composes existing capabilities (agent-identity, x402-classification) at the
     read/presentation layer and conforms to the architecture invariants (read-only API over
     the views schema, two schema domains); it changes no existing requirement. -->

## Impact

- **Schema/views**: new `views` aggregates (`v_agent_activity` per-agent rollup, an agents list
  view) added by a worker migration; guarded on the agent views existing. No chain-fact or
  `enrichment` writes.
- **API** (`apps/api`): new `agents` controller/service/DTOs (`AgentListItemDto`,
  `AgentProfileDto`); reads the `views` schema only. `/agents` (paginated, sorted) and
  `/agents/:id` (404 on miss). No change to `/stats`.
- **Web** (`apps/web`): new `/agents` index page and `/agents/[id]` profile page; shared visual
  identity + offline states; a small API client for the two endpoints.
- **CI**: `scripts/ci/seed-agents.sql` extended so the list/profile endpoints have data across
  both roles; new e2e assertions.
- **No indexer / chain-fact / RPC changes.** Numbers reflect whatever identity + settlement data
  is loaded (a full agent/settlement sync remains the separate operational step that makes them
  all-time).
