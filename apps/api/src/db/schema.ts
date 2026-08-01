import { bigint, numeric, pgSchema, text } from "drizzle-orm/pg-core";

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

// ERC-8004 agent counts: registered agents and agents linked to x402 activity.
export const vAgentStats = views.table("v_agent_stats", {
  agentsRegistered: bigint("agents_registered", { mode: "number" }),
  agentsX402Linked: bigint("agents_x402_linked", { mode: "number" }),
});
