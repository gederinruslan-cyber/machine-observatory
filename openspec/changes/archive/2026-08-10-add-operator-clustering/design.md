## Context

Chain facts already indexed: `public.agents` (current owner per agent, updated
on Transfer), `agent_metadata` (agentWallet writes), `agent_transfers`; derived
views give current `agentWallet` (`v_current_agent_wallet`), liveness tiers
(`v_agent_liveness`), and x402 attribution (`v_agent_activity`). The linkage
evidence for "same operator" is therefore already local and deterministic —
no new data source is required for a conservative v1.

Constraints:
- Two schema domains: the cluster assignment is an interpretation → worker-owned
  derived table + views, never chain-fact columns.
- Transitive closure (union-find) is awkward and expensive as a per-read
  recursive view; the established pattern for computed interpretations is a
  worker job writing a derived table (`commerce_class` precedent).
- Credibility rule: conservative edges only; a false "same operator" claim on
  a profile is worse than a missed link.

## Goals / Non-Goals

**Goals:**
- Deterministic clusters over two edge types: shared current owner, shared
  current `agentWallet`. Transitive: A,B share an owner and B,C share a
  wallet → one cluster.
- Stable, human-checkable operator ids (smallest lowercased owner wallet in
  the cluster).
- Per-agent evidence trail: which edge(s) put the agent in its cluster.
- Rollups: per-operator (agents, tier counts, earnings) and concentration
  (unique operators, largest cluster, top-10 holdings) — counts only.
- Full re-derivation each run (idempotent, self-healing after transfers).

**Non-Goals:**
- Funding lineage (ETH transfer history is outside our indexed superset).
- Behavioral/probabilistic edges (registration bursts, URI domains) — signal
  candidates for a later change, surfaced only as evidence, never merged in v1.
- Operator naming/labeling (a later enrichment; v1 shows the wallet-derived id).
- Historical cluster timelines (current state only).

## Decisions

### Decision: Worker job + derived table, not a recursive view
`enrichment.agent_operator` (agent_key PK, operator_id, cluster_size denorm?,
no — size derived in views; columns: agent_key, operator_id, edges text[],
computed_at). The job loads (agent_key, owner, agent_wallet) from the views,
runs union-find in process, and rewrites assignments in one transaction
(DELETE + INSERT, or upsert-all + delete-stale).
*Why:* transitive closure in SQL recursion is quadratic-ish on skewed data and
re-runs per read; the job is O(n α(n)) and runs on the existing daily cadence.
*Alternative rejected:* `WITH RECURSIVE` view — correctness identical but
unbounded read cost and harder to test evidence emission.

### Decision: Edges = current owner, current agentWallet — nothing else
Same lowercased non-null owner links agents; same lowercased non-null current
`agentWallet` links agents. NULL wallets never link. Burn/zero addresses are
excluded as link keys (owner 0x0 after burns, wallet cleared by transfer is
NULL already).
*Why:* both are direct control facts from the registry itself; either one
alone already reproduces the research's "394 wallets / 10k agents" method and
strengthens it with the payment-wallet join. *Alternative rejected:*
registration-file domain sharing — conflates hosting with control (ipfs
gateways, launchpad platforms would merge unrelated operators).

### Decision: operator_id = min(lowercased owner) over the cluster
*Why:* stable under re-runs and insertion order, meaningful (a real wallet you
can inspect), and cheap. Cluster membership changes (a transfer merges two
clusters) can change the id — acceptable; the id is a handle, not a permanent
key, and `computed_at` dates every assignment. *Alternative rejected:*
synthetic sequential ids — stable only with extra bookkeeping and opaque to
users.

### Decision: Rollups as views over the assignment table
`views.v_agent_operator` (per-agent: operator_id, cluster_size),
`views.v_operator_list` (per-operator: agent count, earning/reachable counts
via the liveness view, summed earnings via activity), and
`views.v_operator_stats` (unique_operators, largest_cluster,
agents_in_top10_clusters, multi_agent_operators, total_clustered_agents).
*Why:* joins over the small assignment table are cheap; keeps the API
read-only over views per the architecture. Percentages computed at render
time (single-source rule mirrors the liveness breakdown).

## Risks / Trade-offs

- [Under-clustering: operators splitting wallets evade linkage] → accepted by
  design; conservative edges make the numbers floors, not ceilings, and the
  UI wording says "at least". Behavioral edges can tighten this in a later
  change.
- [A transfer to an exchange-style custodial wallet over-clusters] → owner
  edges use the registry's current owner; custodial patterns are rare for
  agent NFTs today. Evidence array + inspectable operator id keep any merge
  auditable; a denylist of known custodial wallets can be added to enrichment
  without schema change.
- [Cluster ids shift when clusters merge] → `computed_at` on every row; API
  consumers treat operator_id as a handle. Documented in the spec.
- [Job cost as agents grow] → union-find is near-linear; input is one row per
  agent. Full rewrite per run is fine at 10^5 scale.
- [Stats disagree between surfaces] → all operator figures derive from the one
  assignment table through the views (single-source rule, as liveness).

## Migration Plan

1. Migration 018: `enrichment.agent_operator` table.
2. Worker: clustering job (pure function extracted for unit tests: union-find
   + edge builder), wired into the daily run after the probe job (so wallet
   data is fresh); `RUN_ON_STARTUP` covers dev.
3. Migration 019: the three operator views (guarded like other agent views).
4. CI fixture: seed multi-agent operator scenarios (shared owner, shared
   wallet, transitive chain, singleton) post-migration.
5. API: profile operator object, list operator filter + cluster size, stats
   concentration block; integration tests.
6. Web: profile "operator" panel + register cluster-size column and
   operator-filter link-through.

Rollback: drop the table + views; API fields degrade to null; no chain-fact
impact.

## Open Questions

- Should the operator filter on `GET /agents` accept the operator id (owner
  wallet) verbatim, or an opaque param? Proposal: verbatim lowercased wallet —
  it is already public data.
- Cluster-size display threshold on the register (show chip only when ≥ 2?)
  — proposal: yes, singletons stay visually quiet.
