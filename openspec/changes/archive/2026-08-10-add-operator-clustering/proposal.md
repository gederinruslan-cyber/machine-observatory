## Why

Agent counts overstate the number of independent actors: ecosystem-wide, 394
wallets control the first 10,000 ERC-8004 agents and the top-10 owner wallets
hold 51.4% (docs/research/market-actuality-2026-08.md). Our register currently
presents every agent as its own row with no hint that dozens may share one
operator — the same misread we criticize in raw registration counts. We
already index the linkage evidence (owner wallets, current `agentWallet`,
transfers); clustering it into "1 operator, N agents" is the anti-sybil depth
layer on top of liveness, and backlog item 2 of the product-evolution "Now"
phase.

## What Changes

- Add an **operator cluster derivation**: a deterministic worker job that
  unions agents into operator clusters over two conservative, on-chain edge
  types — same current owner wallet, and same current `agentWallet` — writing
  `agent_key → operator_id` (plus the edge evidence) into a worker-owned
  enrichment table. The operator id is the lexicographically smallest owner
  wallet in the cluster, so ids are stable and human-checkable.
- Add **operator views**: per-agent operator id + cluster size, a per-operator
  rollup (agents, liveness tiers, x402 earnings), and an operator
  concentration aggregate (unique operators, largest cluster, agents held by
  the top-10 operators) — counts only, percentages at render time.
- Surface the operator on **agent profiles** ("operated alongside N other
  agents", linking to the operator's agents), add an **operator filter** to
  the agents list endpoint/page, and show cluster size on the register.
- Expose the **concentration aggregate** on the agents stats surface,
  read-only from the views schema.

Non-goals: funding-lineage clustering (requires ETH-transfer history we do not
index), probabilistic/behavioral-ML clustering, cross-chain clustering, and
any claim that a cluster is a legal identity — an "operator" is precisely "a
set of agents linked by on-chain control evidence". Shared registration-file
hosting is NOT a clustering edge (shared infrastructure is not shared
control).

## Capabilities

### New Capabilities

- `operator-clustering`: the cluster model (edges, determinism, stable
  operator ids, evidence), the per-operator rollup, the concentration
  aggregate, and their read-only API exposure.

### Modified Capabilities

- `agent-profile`: the profile endpoint/page gains the operator object
  (operator id, cluster size, link to cluster members); the agents list
  endpoint/page gains an operator filter and per-row cluster size.

## Impact

- **New code**: enrichment migration (`enrichment.agent_operator`), a
  deterministic clustering job in the worker (no HTTP — pure derivation from
  indexed rows), operator views, API fields/filter, register/profile UI.
- **Modified code**: agents list/profile queries and DTOs; worker job
  scheduling.
- **No impact**: indexer handlers and chain-fact schemas, the archive, x402
  classification, liveness probing, the reality sensor.
- **Determinism**: clustering is a pure function of indexed chain facts;
  identical rows yield identical clusters — integration-testable without
  network.
