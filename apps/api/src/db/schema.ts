import {
  bigint,
  boolean,
  jsonb,
  numeric,
  pgSchema,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// The API reads only the stable `views` schema (architecture spec: "API decoupled
// from indexer" — never chain-fact tables directly). These map the aggregate
// views created by the worker migrations; classification (is_x402, commerce_class)
// and the archive+live union happen inside those views.
const views = pgSchema("views");

// Single-row headline aggregate. Counts are bigint (safe as JS numbers at this
// scale); volumes are numeric(78,0) USDC atomic units read as strings — never
// coerced to a JS number.
export const vStats = views.table("v_stats", {
  x402Payments: bigint("x402_payments", { mode: "number" }),
  x402Volume: numeric("x402_volume"),
  uniqueBuyers: bigint("unique_buyers", { mode: "number" }),
  uniqueSellers: bigint("unique_sellers", { mode: "number" }),
  uniqueFacilitators: bigint("unique_facilitators", { mode: "number" }),
  realCommercePayments: bigint("real_commerce_payments", { mode: "number" }),
  realCommerceVolume: numeric("real_commerce_volume"),
  indexedSettlements: bigint("indexed_settlements", { mode: "number" }),
  decoded: bigint("decoded", { mode: "number" }),
  uniqueSenders: bigint("unique_senders", { mode: "number" }),
});

// Counts and USDC volume grouped by commerce_class, over x402 payments only.
export const vCommerceBreakdown = views.table("v_commerce_breakdown", {
  commerceClass: text("commerce_class"),
  payments: bigint("payments", { mode: "number" }),
  volume: numeric("volume"),
});

// Materialized caches of the headline aggregates (stats-cache spec) — same
// shapes as their live views plus refreshed_at. The API's stats surface reads
// these; audit tooling keeps reading the live views.
export const mvStats = views.table("mv_stats", {
  x402Payments: bigint("x402_payments", { mode: "number" }),
  x402Volume: numeric("x402_volume"),
  uniqueBuyers: bigint("unique_buyers", { mode: "number" }),
  uniqueSellers: bigint("unique_sellers", { mode: "number" }),
  uniqueFacilitators: bigint("unique_facilitators", { mode: "number" }),
  realCommercePayments: bigint("real_commerce_payments", { mode: "number" }),
  realCommerceVolume: numeric("real_commerce_volume"),
  indexedSettlements: bigint("indexed_settlements", { mode: "number" }),
  decoded: bigint("decoded", { mode: "number" }),
  uniqueSenders: bigint("unique_senders", { mode: "number" }),
  refreshedAt: timestamp("refreshed_at", { withTimezone: true }),
});

export const mvCommerceBreakdown = views.table("mv_commerce_breakdown", {
  commerceClass: text("commerce_class"),
  payments: bigint("payments", { mode: "number" }),
  volume: numeric("volume"),
  refreshedAt: timestamp("refreshed_at", { withTimezone: true }),
});

export const mvAgentStats = views.table("mv_agent_stats", {
  agentsRegistered: bigint("agents_registered", { mode: "number" }),
  agentsX402Linked: bigint("agents_x402_linked", { mode: "number" }),
  refreshedAt: timestamp("refreshed_at", { withTimezone: true }),
});

export const mvAgentLivenessBreakdown = views.table(
  "mv_agent_liveness_breakdown",
  {
    earning: bigint("earning", { mode: "number" }),
    reachable: bigint("reachable", { mode: "number" }),
    registeredOnly: bigint("registered_only", { mode: "number" }),
    inert: bigint("inert", { mode: "number" }),
    total: bigint("total", { mode: "number" }),
    refreshedAt: timestamp("refreshed_at", { withTimezone: true }),
  },
);

export const mvOperatorStats = views.table("mv_operator_stats", {
  uniqueOperators: bigint("unique_operators", { mode: "number" }),
  largestCluster: bigint("largest_cluster", { mode: "number" }),
  multiAgentOperators: bigint("multi_agent_operators", { mode: "number" }),
  agentsInTop10Clusters: bigint("agents_in_top10_clusters", { mode: "number" }),
  clusteredAgents: bigint("clustered_agents", { mode: "number" }),
  refreshedAt: timestamp("refreshed_at", { withTimezone: true }),
});

// ERC-8004 agent counts: registered agents and agents linked to x402 activity.
export const vAgentStats = views.table("v_agent_stats", {
  agentsRegistered: bigint("agents_registered", { mode: "number" }),
  agentsX402Linked: bigint("agents_x402_linked", { mode: "number" }),
});

// Agents list/sort source: identity + registration + earnings/spend rollup.
// Volumes are numeric(78,0) USDC atomic strings; counts are bigint.
export const vAgentList = views.table("v_agent_list", {
  agentKey: text("agent_key"),
  chainId: text("chain_id"),
  registryAddress: text("registry_address"),
  agentId: numeric("agent_id"),
  owner: text("owner"),
  agentWallet: text("agent_wallet"),
  name: text("name"),
  active: boolean("active"),
  createdBlock: numeric("created_block"),
  earningCount: bigint("earning_count", { mode: "number" }),
  earningVolume: numeric("earning_volume"),
  spendCount: bigint("spend_count", { mode: "number" }),
  spendVolume: numeric("spend_volume"),
});

// Agent identity + current wallet (profile identity section).
export const vAgents = views.table("v_agents", {
  agentKey: text("agent_key"),
  chainId: text("chain_id"),
  registryAddress: text("registry_address"),
  agentId: numeric("agent_id"),
  owner: text("owner"),
  agentUri: text("agent_uri"),
  createdBlock: numeric("created_block"),
  createdTimestamp: numeric("created_timestamp"),
  agentWallet: text("agent_wallet"),
});

// Registration detail incl. services (profile registration section).
export const vAgentRegistration = views.table("v_agent_registration", {
  agentKey: text("agent_key"),
  name: text("name"),
  description: text("description"),
  image: text("image"),
  services: jsonb("services"),
  x402Support: boolean("x402_support"),
  active: boolean("active"),
});

// Per-agent earning/spend rollup (profile totals).
export const vAgentActivity = views.table("v_agent_activity", {
  agentKey: text("agent_key"),
  agentId: numeric("agent_id"),
  earningCount: bigint("earning_count", { mode: "number" }),
  earningVolume: numeric("earning_volume"),
  spendCount: bigint("spend_count", { mode: "number" }),
  spendVolume: numeric("spend_volume"),
});

// Per-agent liveness tier + probe provenance (agent-liveness spec: "Four-tier
// liveness classification"). Tier is derived in the view; the API never
// recomputes it.
export const vAgentLiveness = views.table("v_agent_liveness", {
  agentKey: text("agent_key"),
  chainId: text("chain_id"),
  agentId: numeric("agent_id"),
  tier: text("tier"),
  probeOutcome: text("probe_outcome"),
  probedAt: timestamp("probed_at", { withTimezone: true }),
});

// Single-source liveness breakdown (agent-liveness spec: "Liveness breakdown
// aggregate") — every surface derives its figures from this one row.
export const vAgentLivenessBreakdown = views.table(
  "v_agent_liveness_breakdown",
  {
    earning: bigint("earning", { mode: "number" }),
    reachable: bigint("reachable", { mode: "number" }),
    registeredOnly: bigint("registered_only", { mode: "number" }),
    inert: bigint("inert", { mode: "number" }),
    total: bigint("total", { mode: "number" }),
  },
);

// Per-agent operator assignment + cluster size (operator-clustering spec).
export const vAgentOperator = views.table("v_agent_operator", {
  agentKey: text("agent_key"),
  operatorId: text("operator_id"),
  clusterSize: bigint("cluster_size", { mode: "number" }),
  computedAt: timestamp("computed_at", { withTimezone: true }),
});

// Operator concentration aggregate (operator-clustering spec) — counts only,
// derived from the single assignment table.
export const vOperatorStats = views.table("v_operator_stats", {
  uniqueOperators: bigint("unique_operators", { mode: "number" }),
  largestCluster: bigint("largest_cluster", { mode: "number" }),
  multiAgentOperators: bigint("multi_agent_operators", { mode: "number" }),
  agentsInTop10Clusters: bigint("agents_in_top10_clusters", { mode: "number" }),
  clusteredAgents: bigint("clustered_agents", { mode: "number" }),
});

// Narrated observation feed (feed spec: "Feed view and read-only API endpoint").
// The API reads this view only — never enrichment.observations directly. occurred_at
// is the event's real time; refs is a jsonb of related entity ids.
export const vFeed = views.table("v_feed", {
  kind: text("kind"),
  severity: text("severity"),
  title: text("title"),
  body: text("body"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }),
  refs: jsonb("refs"),
});

// Per-settlement attribution (profile recent-activity list).
export const vAgentPayments = views.table("v_agent_payments", {
  agentKey: text("agent_key"),
  agentId: numeric("agent_id"),
  settlementId: text("settlement_id"),
  role: text("role"),
  amount: numeric("amount"),
  blockTimestamp: numeric("block_timestamp"),
});
