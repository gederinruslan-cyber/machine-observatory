## Context

The agent-identity capability already indexes ERC-8004 registrations into chain
facts, resolves registration files into `enrichment.agent_registration`
(decoration: name/description/services/x402_support, soft-failing fetch), and
joins current `agentWallet` to classified x402 payments (`v_agent_payments`,
`v_agent_activity`). The gap: a failed registration fetch leaves no trace, so
"dead URI" (the majority case ecosystem-wide, per
docs/research/market-actuality-2026-08.md) is indistinguishable from "not yet
probed", and nothing composes these signals into one legible per-agent state.

Constraints that shape the design:
- Two schema domains: probing is off-chain HTTP → worker-owned enrichment;
  interpretations (tiers, aggregates) live in `views`, never on chain-fact
  tables.
- API is read-only; the web app renders API data with graceful degradation.
- The registration fetch/parse module (`apps/worker/src/agents/registration.ts`)
  already handles URI resolution (https, ipfs via gateway, `data:` URIs) and
  field whitelisting — the probe job must reuse it, not fork it.
- Landing page separates index figures from ecosystem figures; the liveness
  breakdown is an index figure (our data, our methodology).

## Goals / Non-Goals

**Goals:**
- Record a probe outcome for every registered agent (including failures) with
  enough provenance to display "last probed N days ago: unreachable".
- Deterministically classify every agent into exactly one of four tiers with a
  documented precedence, derivable purely from recorded rows.
- Publish the per-tier breakdown and functional share via API, list/profile
  surfaces, and the landing page.
- Keep the probe job idempotent and cadence-driven (stale-first re-probing).

**Non-Goals:**
- Reputation/feedback credibility weighting (separate backlog item).
- Probing service endpoints listed inside registration files (only the
  registration URI itself is probed in v1; service-level probing is a natural
  v2 depth signal).
- Historical tier timelines (only current state + last probe in v1).
- Multi-chain coverage.

## Decisions

### Decision: Separate `enrichment.agent_probe` table, not columns on `agent_registration`
One row per agent holding latest probe outcome (`ok | unreachable | invalid |
no_uri`), HTTP status when applicable, the URI probed, and `probed_at`.
*Why:* `agent_registration` rows exist only on success and mean "decoration
available"; conflating "we tried and failed" into it would overload its
semantics and break its consumers (profile enrichment display). A dedicated
outcome table records attempts as facts. *Alternative rejected:* status columns
on `agent_registration` — makes a successful-fetch table nullable-everything
and couples two lifecycles.

### Decision: Tier precedence is earning > reachable > registered-only > inert, resolved in one view
`views.v_agent_liveness`: `earning` when the identity→payments join attributes
at least one x402 settlement (as seller via `agentWallet`); else `reachable`
when the latest probe outcome is `ok`; else `registered-only` when a non-empty
`agentURI` exists but no probe row does yet; else `inert` (no URI, or latest
probe failed). *Why:* payments are the strongest liveness evidence and must
dominate (an agent earning through a stale URI is alive); probe success beats
mere registration; "not yet probed" must be visibly distinct from "probed
dead" or the headline stat overstates death the way competitors overstate
life. *Alternative rejected:* requiring `reachable` as a precondition of
`earning` — punishes agents for stale metadata while money moves, exactly the
misread we criticize elsewhere.

### Decision: Probe job = existing registration fetch, extended to write outcomes for all agents
One worker job iterates all registered agents (stale-first by `probed_at`,
capped batch per run), calls the existing `fetchRegistration` path, writes the
outcome row always, and upserts `agent_registration` decoration on success —
same fetch, two records. `no_uri` outcomes are written without any HTTP call.
*Why:* one HTTP path to rate-limit and test; outcome recording becomes a side
effect of work already being done. *Alternative rejected:* independent probe
job with its own fetcher — double traffic to agent hosts and drift between
"probe ok" and "registration parsed".

### Decision: Breakdown aggregate as a view + existing stats endpoint extension
`views.v_agent_liveness_breakdown` (per-tier counts + total) feeds the API; the
functional share is computed client-side from the breakdown (no derived
percentage stored). *Why:* mirrors `v_stats` / agent-counts conventions;
percentages in SQL invite rounding disagreements between surfaces.
*Alternative rejected:* a new dedicated endpoint — the agents list/stats
surface already exists and the breakdown is one small row.

## Risks / Trade-offs

- [Probing 400k+ registered agents is slow/hostile] → v1 scope is our indexed
  Base registry population (far smaller); stale-first batching with a per-run
  cap and timeout, identical politeness profile to the existing registration
  job. The breakdown is honest at any coverage level because
  `registered-only` (pending) is a visible tier — partial probing never
  misreports dead-or-alive.
- [Dead-URI hosts flap (transient 5xx read as inert)] → record consecutive
  failure count; tier logic in v1 treats any latest failure as `inert` but the
  count is stored so a later change can require N consecutive failures without
  a schema migration.
- [Tier definitions drift from the published research narrative] → tier names
  and precedence are spec'd requirements (delta spec), and the breakdown
  surfaces provenance (`probed_at`) so "as of" is always visible.
- [Landing-page stat could contradict agent list counts] → both read the same
  breakdown view; the spec requires single-source derivation.
- [ipfs gateway outages mass-produce `unreachable`] → gateway failures are
  recorded with their category; re-probe cadence self-heals; the operator can
  re-run the job on demand (same pattern as other worker jobs).

## Migration Plan

1. Migration: `enrichment.agent_probe` (+ consecutive_failures column), then
   `views.v_agent_liveness` and `views.v_agent_liveness_breakdown`
   (guarded like existing agent views; replayed on worker startup).
2. Worker: extend the agent registration job into the probe job (outcome
   writes + stale-first iteration); unit tests with mocked fetch.
3. API: expose tier on list/profile payloads and the breakdown on the stats
   surface; integration tests against seeded probe fixtures.
4. Web: tier chip on agent list + profile (with probe provenance), breakdown
   row on the landing page with graceful degradation when the view is empty.
5. Seed `scripts/ci/` probe fixtures so the integration lane exercises all four
   tiers deterministically.

Rollback: drop the two views and the probe table; API fields degrade to null /
absent (web already renders absence); no chain-fact or archive impact.

## Open Questions

- Probe cadence and per-run cap defaults (proposal: daily job, re-probe when
  `probed_at` older than 7 days, cap 500/run) — tune after first live run.
- Should `active: false` in a successfully fetched registration file demote
  `reachable`? v1: no (self-reported flags don't override observed
  reachability); revisit when reputation weighting lands.
