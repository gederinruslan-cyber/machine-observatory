# agent-liveness Specification

## Purpose
Classify every indexed ERC-8004 identity by observed liveness — probe outcomes
recorded as facts (failures included), a deterministic four-tier classification
(earning / reachable / registered-only / inert) with payments dominating
metadata, and a single-source breakdown feeding the API, the register, and the
landing page. The profile-depth counterpart of the real-commerce filter:
registration is not existence, and our surfaces say which is which.

## Requirements

### Requirement: Probe outcomes recorded for every agent

The system SHALL record, in a worker-owned enrichment table, the latest liveness probe outcome
for every indexed agent: one of `ok` (registration file fetched and parsed), `unreachable`
(fetch failed), `invalid` (fetched but not a parseable registration file), or `no_uri` (agent
has no non-empty `agentURI`), together with the URI probed (null for `no_uri`), the probe
timestamp, and a consecutive-failure count. Failed probes SHALL be recorded as facts, not
discarded. Probing SHALL live in the enrichment worker (never in indexer handlers) and SHALL
reuse the existing registration fetch/resolution path so probe outcomes and registration
decoration cannot drift apart.

#### Scenario: Dead URI becomes a recorded fact

- **WHEN** the probe job fetches an agent's `agentURI` and the host is unreachable
- **THEN** an outcome row records `unreachable` with the probed URI and timestamp, and the
  consecutive-failure count increments

#### Scenario: Success records outcome and decoration from one fetch

- **WHEN** the probe job successfully fetches and parses a registration file
- **THEN** the outcome row records `ok` (resetting consecutive failures) and the registration
  enrichment row is upserted from the same fetch

#### Scenario: Agent without a URI is probed without HTTP

- **WHEN** the probe job processes an agent whose `agentURI` is absent or empty
- **THEN** a `no_uri` outcome is recorded without any HTTP request

### Requirement: Four-tier liveness classification

The system SHALL classify every indexed agent into exactly one liveness tier via a
`views`-schema derivation (never a column on chain-fact tables), with precedence:
`earning` when the identity→payments join attributes at least one x402 settlement to the
agent; else `reachable` when the latest probe outcome is `ok`; else `registered-only` when the
agent has a non-empty `agentURI` but no probe outcome yet; else `inert` (no URI, or latest
probe failed). An agent whose latest outcome is `no_uri` but which now has a
non-empty `agentURI` SHALL classify as `registered-only` (the new URI is
not yet probed). The classification SHALL be deterministic: identical enrichment and chain-fact
rows yield identical tiers.

#### Scenario: Payments dominate metadata

- **WHEN** an agent has attributed x402 settlements but its latest probe failed
- **THEN** its tier is `earning`

#### Scenario: Probed-dead is distinct from not-yet-probed

- **WHEN** two agents both have an `agentURI`, one with a failed probe outcome and one never
  probed
- **THEN** the first is `inert` and the second is `registered-only`

#### Scenario: Reachable without payments

- **WHEN** an agent's latest probe outcome is `ok` and it has no attributed settlements
- **THEN** its tier is `reachable`

### Requirement: Liveness breakdown aggregate

The system SHALL expose a single-source breakdown view with per-tier agent counts and the
total, and the API SHALL serve it read-only from the `views` schema. All surfaces that display
liveness figures SHALL derive from this one breakdown so no two surfaces can disagree.
Percentages (e.g. functional share = reachable + earning over total) SHALL be computed at
render time from the counts, not stored.

#### Scenario: Breakdown sums to total

- **WHEN** the breakdown is queried
- **THEN** the four tier counts sum to the total number of indexed agents

#### Scenario: API serves the breakdown

- **WHEN** a client requests the agents stats surface
- **THEN** the response includes the per-tier counts and total, read from the views schema

### Requirement: Stale-first probe cadence

The probe job SHALL run on a schedule, selecting agents never probed first and then agents
whose latest probe is older than the staleness threshold, bounded by a per-run cap. Partial
probe coverage SHALL never misclassify agents as dead or alive: unprobed agents remain
`registered-only` until an outcome exists. The job SHALL be re-runnable on demand and
idempotent for a given probe result.

#### Scenario: Never-probed agents go first

- **WHEN** the probe job runs while some agents have no outcome row
- **THEN** those agents are probed before any re-probe of agents with fresh outcomes

#### Scenario: Partial coverage stays honest

- **WHEN** only part of the population has been probed
- **THEN** the breakdown reports the unprobed remainder as `registered-only`, not as `inert`
  or `reachable`
