# agent-profile Specification

## Purpose

The first product UI surfacing "who, what, and why is this interesting" per agent: a per-agent
x402 activity rollup, the `/agents` list (browse/leaderboard-lite) and `/agents/:id` profile
endpoints (read-only over the `views` schema), and the agents index + profile pages. Composes the
already-indexed identity, registration, and classification data into the canonical agent object.

## Requirements

### Requirement: Per-agent x402 activity rollup

The system SHALL provide a `views`-schema per-agent rollup of x402 activity over
`views.v_agent_payments`: for each agent, the count and USDC volume of `earning` settlements and
of `spend` settlements. This rollup SHALL be a view/derived table in the `views` schema, never a
column written onto a chain-fact table, and SHALL be defined so an agent with no linked activity
still resolves (as zeros) rather than being absent where the profile needs it.

#### Scenario: Earnings and spend rolled up per agent

- **WHEN** an agent has `is_x402` settlements attributed to it as `earning` and/or `spend`
- **THEN** the rollup reports its earning count and USDC volume and its spend count and USDC
  volume

#### Scenario: Agent with no x402 activity

- **WHEN** an agent has no linked x402 settlements
- **THEN** its earnings and spend resolve to zero counts and zero volume, without error

### Requirement: Agents list endpoint

The API SHALL expose `GET /agents` returning a paginated list of agents read only from the
`views` schema (never chain-fact tables). Each item SHALL include the agent id, name (from
registration, may be null), current `agentWallet` (may be null), active flag, liveness tier,
operator cluster size (null when not yet clustered), and x402 earnings total volume and count.
The endpoint SHALL support pagination (limit/offset with a bounded maximum limit), sorting by
x402 earnings and by registration/identity recency (defaulting to a deterministic order),
filtering by liveness tier, and filtering by operator id (lowercased; returns exactly that
cluster's agents). USDC volume SHALL be rendered from atomic units and labeled in USDC, never
as raw atomic integers.

#### Scenario: List returns agents with earnings, paginated

- **WHEN** a client requests `GET /agents` with a limit and offset
- **THEN** the response returns at most `limit` agents with their name, wallet, active flag,
  liveness tier, cluster size, and x402 earnings (USDC volume + count), in the requested sort
  order

#### Scenario: Sort by earnings

- **WHEN** a client requests the list sorted by x402 earnings
- **THEN** agents are ordered by descending earnings volume

#### Scenario: Filter by liveness tier

- **WHEN** a client requests `GET /agents` filtered to a tier (e.g. `earning`)
- **THEN** only agents whose liveness tier matches are returned

#### Scenario: Filter by operator

- **WHEN** a client requests `GET /agents` filtered by an operator id
- **THEN** exactly the agents in that operator's cluster are returned

#### Scenario: Limit is bounded

- **WHEN** a client requests a limit above the maximum
- **THEN** the endpoint clamps to the maximum rather than returning an unbounded result set

### Requirement: Agent profile endpoint

The API SHALL expose `GET /agents/:id` returning a single canonical agent profile read only from
the `views` schema. The profile SHALL join ERC-8004 identity (agent_id, owner, agentURI, current
`agentWallet`), registration enrichment (name, description, image, services, `x402Support`,
active), liveness (tier plus probe provenance: latest probe outcome and timestamp, null when
never probed), operator (operator id and cluster size, null when not yet clustered), and x402
behavior (earning and best-effort spend totals and counts, plus a bounded list of recent
attributed settlements). The endpoint SHALL return HTTP 404 for an unknown agent id. USDC
volume SHALL be rendered from atomic units and labeled in USDC.

#### Scenario: Profile joins identity, registration, liveness, operator, and payments

- **WHEN** a client requests `GET /agents/:id` for a known agent
- **THEN** the response includes its identity fields, its registration fields (where present),
  its liveness tier with probe provenance, its operator id and cluster size (where clustered),
  and its x402 earning/spend totals with a bounded list of recent settlements

#### Scenario: Unknown agent

- **WHEN** a client requests `GET /agents/:id` for an id with no indexed agent
- **THEN** the API responds 404

#### Scenario: Agent without a registration file

- **WHEN** a known agent has no registration enrichment yet
- **THEN** the profile still returns its identity and x402 behavior, with registration fields
  null and liveness reflecting its tier (e.g. `registered-only` or `inert`)

### Requirement: Agents index and profile pages

The web app SHALL provide an agents index page listing agents (linking each to its profile) and
an agent profile page rendering the profile object. The index SHALL display each agent's
liveness tier, SHALL offer tier filtering, and SHALL indicate multi-agent operators (cluster
size ≥ 2) with a link that filters the register to that operator's agents; singleton clusters
stay visually quiet. The profile SHALL display the tier with its probe provenance ("last
probed", outcome) and, when the agent belongs to a multi-agent cluster, an operator section
("operated alongside N other agents") linking to the operator-filtered register. Both SHALL
inherit the existing landing-page visual identity and SHALL degrade gracefully when the API is
unavailable (a calibrating/offline state), consistent with the landing page; absent liveness or
operator data SHALL degrade to an unlabeled state, never a fabricated tier or cluster. The
profile page SHALL show a not-found state for an unknown agent.

#### Scenario: Browse agents and open a profile

- **WHEN** a visitor opens the agents index and selects an agent
- **THEN** they navigate to that agent's profile page showing its identity, registration,
  liveness tier with probe provenance, operator (where clustered), and x402 activity

#### Scenario: Filter the register by tier

- **WHEN** a visitor filters the agents index to `earning`
- **THEN** the list shows only earning-tier agents

#### Scenario: Follow an operator link

- **WHEN** a visitor opens a profile of an agent in a multi-agent cluster and follows the
  operator link
- **THEN** the register shows exactly that operator's agents

#### Scenario: API unavailable

- **WHEN** the API is unreachable while rendering the agents index or a profile
- **THEN** the page renders its graceful offline state instead of failing

#### Scenario: Unknown agent page

- **WHEN** a visitor opens a profile page for an unknown agent id
- **THEN** the page shows a not-found state
