## Why

Registration counts are the agent economy's most inflated number: external
measurement (docs/research/market-actuality-2026-08.md) shows ~53% of ERC-8004
registrations have dead URIs, only 67 of the first 10,000 mainnet agents expose
service records, and 6% ever received feedback — yet every explorer, ours
included, still headlines "registered agents" as if registration meant
existence. We already hold all three ingredients nobody joins: on-chain
identity, registration-file resolution outcomes, and classified x402 payment
attribution. Classifying every agent as inert / registered-only / reachable /
earning turns "who is actually alive" into a first-class, quotable metric —
the profile-depth counterpart of the real-commerce filter, and the first "Now"
item of the product-evolution thesis.

## What Changes

- Add a **liveness probe record**: a worker-owned enrichment table recording,
  per agent, the outcome of resolving its `agentURI` (ok / unreachable /
  invalid / no-uri) with probe timestamp — recording failures as facts, not
  just successes as decoration (today a failed fetch leaves no trace, making
  dead URIs indistinguishable from never-probed ones).
- Add a **liveness tier classification**: a deterministic `views`-schema
  derivation over probe outcomes + registration presence + the existing
  identity→payments join, assigning each agent exactly one tier: `earning`
  (attributed x402 settlements), `reachable` (latest probe resolved a valid
  registration file), `registered-only` (URI present, not yet probed),
  `inert` (no URI, or latest probe failed).
- Add a **liveness breakdown aggregate**: per-tier counts and the headline
  "functional share" (reachable + earning over total), exposed read-only via
  the API.
- Surface the tier on **agent list and profile** (tier chip + probe provenance:
  last-probed time and outcome) and the breakdown on the **landing page** stats,
  keeping index figures separated from ecosystem figures per the landing-page
  spec.
- Extend the enrichment worker's agent job to probe **all** registered agents
  on a cadence (re-probe stale ones), not only fetch registration files for
  decoration.

Non-goals: no new indexer handlers or chain-fact columns (probing is
enrichment); no reputation/feedback scoring (separate backlog item); no
multi-chain expansion; no changes to x402 classification.

## Capabilities

### New Capabilities

- `agent-liveness`: the probe outcome model, the four-tier liveness
  classification and its precedence rules, the liveness breakdown aggregate,
  and the read-only API exposure of tiers and breakdown.

### Modified Capabilities

- `agent-profile`: the agents list endpoint/page and profile endpoint/page gain
  the liveness tier and probe provenance; list becomes filterable by tier.
- `landing-page`: the stats surface gains the liveness breakdown ("X of Y
  registered agents are functional"), as an index figure with honest
  degradation when enrichment is absent.

## Impact

- **New code**: probe-outcome migration (`enrichment.agent_probe`), probe job in
  the enrichment worker (reuses the existing registration fetch/parse module),
  tier + breakdown views, API fields/endpoint additions, web UI tier chips and
  stats row.
- **Modified code**: worker agent job scheduling; `v_agent_list` /
  profile queries; landing-page stats fetch.
- **No impact**: indexer handlers and chain-fact schemas, the archive, x402
  classification, the reality sensor.
- **Deterministic core**: probing is a worker job (HTTP allowed, like
  registration fetch and facilitator sync); tier assignment and aggregates are
  pure view logic over recorded outcomes — reproducible from the same rows.
