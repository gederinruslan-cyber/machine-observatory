import type pg from "pg";

import type { MetricKey, Reference } from "./reference.js";

// Measured-side aggregates for the reality sensor. Reads views.v_x402_payments —
// the product view the API's stats are built on (migrations 004→006), so decode,
// archive/live dedup, and join-time classification all execute on the read path.
// Only count/sum/distinct happen here; no decode, classification, or dedup logic
// is reimplemented (reality-sensor spec: "no reimplemented logic").

export async function measureAggregates(
  client: pg.PoolClient | pg.Pool,
  ref: Reference,
): Promise<Record<MetricKey, bigint>> {
  const res = await client.query<{
    settlement_count: string;
    usdc_settled_volume: string;
    unique_agent_count: string;
  }>(
    `SELECT count(*)::text                          AS settlement_count,
            COALESCE(sum(amount), 0)::text          AS usdc_settled_volume,
            count(DISTINCT authorizer)::text        AS unique_agent_count
       FROM views.v_x402_payments
      WHERE chain_id = $1
        AND block_number BETWEEN $2 AND $3`,
    [ref.chainId, ref.startBlock, ref.endBlock],
  );
  const row = res.rows[0]!;
  return {
    settlementCount: BigInt(row.settlement_count),
    usdcSettledVolume: BigInt(row.usdc_settled_volume),
    uniqueAgentCount: BigInt(row.unique_agent_count),
  };
}
