## 1. Cluster model

- [x] 1.1 Migration 018: `enrichment.agent_operator` (agent_key PK, operator_id,
  edges text[], computed_at) — worker-owned, idempotent, replayed on startup
- [x] 1.2 Pure clustering module in the worker: edge builder (owner +
  current-agentWallet, lowercased, NULLs never link) + union-find, operator_id
  = min lowercased owner in cluster; unit tests for shared-owner,
  shared-wallet, transitive chain, null isolation, determinism, and id
  stability
- [x] 1.3 Clustering job: load (agent_key, owner, agent_wallet) from the views,
  run the pure module, rewrite `enrichment.agent_operator` in one transaction;
  wire into the daily run after the probe job; soft-fail like sibling jobs

## 2. Operator views

- [x] 2.1 Migration 019: `views.v_agent_operator` (per-agent operator_id +
  cluster_size), `views.v_operator_list` (per-operator agent count,
  liveness-tier counts, summed earnings), `views.v_operator_stats`
  (unique_operators, largest_cluster, multi_agent_operators,
  agents_in_top10_clusters) — guarded like other agent views
- [x] 2.2 Integration tests in a rolled-back transaction: transitive
  owner+wallet chain clusters correctly, operator id is min owner, singleton
  isolation, stats reconcile with assignments

## 3. CI fixture

- [x] 3.1 `scripts/ci/seed-agent-operators.sql`: post-migration assignments
  placing fixture agents in one multi-agent cluster + singletons; wire into
  ci.yml after the probe fixture

## 4. API

- [x] 4.1 `GET /agents`: add operator cluster size to items and an `operator`
  filter param (lowercased id, exact match)
- [x] 4.2 `GET /agents/:id`: add operator object {operatorId, clusterSize},
  null when not yet clustered
- [x] 4.3 Agents stats surface: expose the concentration aggregate from
  `v_operator_stats`, zeroed until the views exist
- [x] 4.4 API tests (mocked + real lanes): operator on list/profile, operator
  filter returns exactly the cluster, stats concentration shape and
  reconciliation

## 5. Web

- [x] 5.1 Register: cluster-size chip on rows with size ≥ 2, linking to
  `?operator=` filtered view; singletons unmarked
- [x] 5.2 Profile: operator section ("operated alongside N other agents") with
  link to the operator-filtered register; absent data renders nothing
- [x] 5.3 Operator-filtered register view: header notes the operator id and
  count

## 6. Validation

- [x] 6.1 Quality gates green: lint, typecheck, format:check, unit tests,
  integration tests (local DATABASE_URL)
- [x] 6.2 Run the clustering job against the live local DB; sanity-check
  concentration against the research expectation (heavy ownership
  concentration) and record the measured local figures in docs/research
- [x] 6.3 Run `spec-reviewer` and `chain-reviewer` on the diff; confirm
  conformance and constant traceability
