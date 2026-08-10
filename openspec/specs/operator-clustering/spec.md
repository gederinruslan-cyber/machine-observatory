# operator-clustering Specification

## Purpose
Answer "who's behind this agent": deterministic operator clusters over
conservative on-chain control evidence (shared current owner, shared current
agentWallet), with inspectable operator ids, per-operator rollups composing
liveness and earnings, and a concentration aggregate. The anti-sybil depth
layer over agent identity — cluster figures are floors, not ceilings, and a
false same-operator claim is treated as worse than a missed link.

## Requirements

### Requirement: Deterministic operator clusters over control evidence

The system SHALL group indexed agents into operator clusters as the transitive closure over
exactly two edge types: agents sharing the same lowercased non-null current owner wallet, and
agents sharing the same lowercased non-null current `agentWallet`. NULL owners or wallets SHALL
never form links. The derivation SHALL be a pure function of indexed rows — no HTTP, no clock
dependence in the result — so identical inputs yield identical clusters. Assignments SHALL be
written by the enrichment worker into a worker-owned table (never chain-fact columns), each row
carrying the agent, its operator id, the edge evidence that linked it, and the computation
timestamp. Each run SHALL fully re-derive assignments so ownership transfers and wallet changes
self-heal on the next run. Shared registration-file hosting SHALL NOT be a clustering edge.

#### Scenario: Shared owner links agents

- **WHEN** two agents have the same current owner wallet
- **THEN** they belong to the same operator cluster

#### Scenario: Transitive closure across edge types

- **WHEN** agents A and B share an owner, and agents B and C share a current `agentWallet`
- **THEN** A, B, and C are one cluster

#### Scenario: Determinism

- **WHEN** the clustering job runs twice over identical indexed rows
- **THEN** both runs produce identical cluster assignments and operator ids

#### Scenario: Transfer re-clusters on the next run

- **WHEN** an agent NFT is transferred to a wallet that owns other agents and the job re-runs
- **THEN** the agent's assignment moves to the acquiring operator's cluster

### Requirement: Stable, inspectable operator ids

The operator id of a cluster SHALL be the lexicographically smallest lowercased owner wallet
among the cluster's agents — a real, publicly inspectable address rather than a synthetic id.
Operator ids are handles, not permanent keys: a merge of two clusters MAY change the id, and
every assignment SHALL carry its computation timestamp so consumers can date any answer.

#### Scenario: Operator id is a member owner wallet

- **WHEN** a cluster's operator id is inspected
- **THEN** it equals the smallest lowercased owner wallet among that cluster's agents

### Requirement: Operator rollups and concentration aggregate

The system SHALL expose views-schema rollups derived solely from the assignment table: a
per-agent view (operator id and cluster size), a per-operator view (agent count, liveness-tier
counts, and summed x402 earnings for the cluster), and a concentration aggregate (unique
operators, size of the largest cluster, number of multi-agent operators, and the number of
agents held by the ten largest clusters). Aggregates SHALL be counts — percentages are computed
at render time — and every operator figure on any surface SHALL derive from the one assignment
table so no two surfaces can disagree.

#### Scenario: Concentration aggregate reflects assignments

- **WHEN** the concentration aggregate is queried
- **THEN** unique operators equals the number of distinct clusters and the top-10 holdings
  count equals the summed sizes of the ten largest clusters

#### Scenario: Per-operator rollup composes liveness and earnings

- **WHEN** the per-operator view is queried for an operator
- **THEN** it reports the cluster's agent count, its liveness-tier counts, and its summed
  x402 earnings

### Requirement: Read-only API exposure of operators

The API SHALL expose, read-only from the views schema: the operator object (operator id and
cluster size) on the agent profile; an operator filter on the agents list (accepting the
lowercased operator id) returning exactly the cluster's agents; and the concentration aggregate
on the agents stats surface. Absent clustering data SHALL degrade to null/empty — never a
fabricated cluster.

#### Scenario: Profile carries the operator

- **WHEN** a client requests a profile for an agent in a multi-agent cluster
- **THEN** the response includes the operator id and the cluster size

#### Scenario: List filtered by operator

- **WHEN** a client requests `GET /agents` filtered by an operator id
- **THEN** exactly the agents assigned to that operator are returned

#### Scenario: Not yet clustered

- **WHEN** an agent has no assignment row yet
- **THEN** its profile returns a null operator object rather than an invented cluster
