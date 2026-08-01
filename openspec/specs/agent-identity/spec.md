# agent-identity Specification

## Purpose

Index the ERC-8004 Identity Registry on Base into chain facts and join agents to the x402
payments they already classify — turning anonymous payment addresses into named agents. Covers
identity indexing, the current-`agentWallet` derived view, the identity↔payments join,
registration-file enrichment, UUPS upgrade safety, and the API surface for agent counts. This is
the object the agent profile, feed, and leaderboards build on.

## Requirements

### Requirement: Identity Registry indexing into chain facts

The system SHALL index the ERC-8004 Identity Registry on Base into Ponder-managed chain-fact
tables, recording agent registrations (`Registered`), metadata writes (`MetadataSet`), URI
updates (`URIUpdated`), and ERC-721 ownership `Transfer`s. Agents SHALL be keyed by
`(chain_id, registry_address, agent_id)`. Handlers SHALL be deterministic (no HTTP, no clock,
no LLM). Because `string indexed` event parameters arrive in topics only as their keccak hash,
the system SHALL decode those values (e.g. `metadataKey`) from the event data, not the topic.

#### Scenario: Agent registered

- **WHEN** the Identity Registry emits `Registered(agentId, agentURI, owner)`
- **THEN** a chain-fact agent row is written keyed by `(chain_id, registry_address, agent_id)`
  with its owner and `agentURI`

#### Scenario: Metadata key decoded from data

- **WHEN** a `MetadataSet` event is indexed whose `metadataKey` is an indexed string
- **THEN** the plaintext key is read from the event data (not the keccak-hashed topic) and the
  key/value chain-fact row is written

#### Scenario: Handlers stay deterministic

- **WHEN** the Identity Registry handlers run (including a full re-sync from cache)
- **THEN** they perform no HTTP/LLM/clock-dependent work and produce identical chain-fact rows

### Requirement: agentWallet is the current-wallet derived view

The system SHALL expose each agent's current `agentWallet` (the reserved metadata key for "the
address where the agent receives payments") as a derived view over the indexed metadata and
ownership history, reflecting the latest `agentWallet` value and treating it as cleared when the
agent NFT is transferred. This SHALL be a view/derived table, never a column written onto a
chain-fact table.

#### Scenario: Latest agentWallet wins

- **WHEN** an agent's `agentWallet` metadata is set more than once
- **THEN** the derived view reflects the most recent value by block/log order

#### Scenario: Transfer clears agentWallet

- **WHEN** the agent NFT is transferred to a new owner
- **THEN** the derived view treats `agentWallet` as cleared until it is set again

### Requirement: Identity to payments join

The system SHALL provide a `views`-schema join linking an agent's current `agentWallet` to the
x402 settlement addresses from the classification views, attributing x402 activity (as seller
via `Transfer.to`, and as buyer where applicable) to the named agent. The join SHALL live in the
`views` schema and SHALL NOT write any column onto chain-fact tables.

#### Scenario: Agent attributed its x402 earnings

- **WHEN** an agent's `agentWallet` equals the `seller` of one or more `is_x402` settlements
- **THEN** those settlements are attributable to that agent through the join view

#### Scenario: Unlinked agent has no payment attribution

- **WHEN** an agent has no `agentWallet` set (or no matching settlements)
- **THEN** the join yields no x402 attribution for that agent, without error

### Requirement: Registration-file enrichment

The worker SHALL fetch each agent's registration file (`agentURI` → JSON, supporting `https`,
`ipfs://`, and `data:` URIs) into the `enrichment` schema, capturing at least name, description,
image, `services[]`, `x402Support`, and active status, keyed by agent. Fetch failures SHALL
degrade gracefully — logged and retried on a later run — and SHALL NEVER block or fail chain
indexing. This enrichment SHALL live only in the `enrichment` schema.

#### Scenario: Registration file fetched and stored

- **WHEN** the worker resolves an agent's `agentURI` to valid registration JSON
- **THEN** the parsed fields are upserted into an `enrichment` table keyed by agent

#### Scenario: Unreachable agentURI does not block indexing

- **WHEN** an agent's `agentURI` is unreachable or returns invalid JSON
- **THEN** the failure is logged, the agent remains indexed from chain facts, and the fetch is
  retried on a subsequent worker run

### Requirement: UUPS upgrade safety for the Identity Registry

The system SHALL subscribe to the Identity Registry proxy's UUPS `Upgraded(address)` event and
raise an operator alert when it fires, before continuing ABI-dependent processing. The
Validation Registry SHALL remain gated off on Base (its proxy points to an unactivated
placeholder implementation).

#### Scenario: Registry upgraded

- **WHEN** the Identity Registry proxy emits `Upgraded(implementation)`
- **THEN** an operator alert is raised naming the new implementation address

### Requirement: API surfaces agent counts

The API SHALL expose agent counts derived from the identity chain facts and the identity↔payments
join: the number of registered agents and the number of agents linked to x402 activity. These
SHALL be read from the `views` schema (the API never reads chain-fact tables directly) and added
to `/stats` without breaking the existing classified figures.

#### Scenario: Stats include registered-agent count

- **WHEN** a client requests `/stats`
- **THEN** the response includes the count of registered agents and the count of agents linked
  to x402 activity, alongside the existing x402 figures

#### Scenario: Agent counts read from views

- **WHEN** the API computes agent counts
- **THEN** it queries the `views` schema, not Identity Registry chain-fact tables directly
