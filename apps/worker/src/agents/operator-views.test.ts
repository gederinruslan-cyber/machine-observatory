import type { PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { clusterOperators } from "./operator-cluster.js";
import { pool } from "../db.js";

// Operator views over real Postgres (operator-clustering spec: "Operator
// rollups and concentration aggregate"). Runs only in the integration lane;
// everything happens inside a rolled-back transaction. Agents use a synthetic
// registry so rows can never collide with live-indexed data.

const runIntegration =
  process.env.TEST_INTEGRATION === "1" && !!process.env.DATABASE_URL;

const REGISTRY = "0x0be7a70000000000000000000000000000000ab1";
const key = (n: number) => `eip155:8453:${REGISTRY}:88${n}`;

describe.skipIf(!runIntegration)("operator views", () => {
  let client: PoolClient;

  beforeAll(async () => {
    client = await pool.connect();
  });

  afterAll(async () => {
    client.release();
    await pool.end();
  });

  // Production-sized local datasets push this well past the 5s default.
  it(
    "derives clusters, sizes, and concentration from one assignment table",
    { timeout: 60_000 },
    async () => {
      await client.query("BEGIN");
      try {
        // Chain-fact agents: A,B share an owner; B,C share a wallet (via
        // metadata); D is a singleton.
        const insertAgent = (n: number, owner: string) =>
          client.query(
            `INSERT INTO public.agents
             (id, chain_id, registry_address, agent_id, owner, agent_uri,
              last_transfer_block, last_transfer_log_index, created_block, created_timestamp)
           VALUES ($1, 'eip155:8453', $2, $3, $4, NULL, 1, 0, 1, 1)`,
            [key(n), REGISTRY, 880 + n, owner],
          );
        const setWallet = (n: number, wallet: string) =>
          client.query(
            `INSERT INTO public.agent_metadata
             (id, agent_key, chain_id, registry_address, agent_id,
              metadata_key, metadata_value, block_number, log_index, block_timestamp)
           VALUES ($1, $2, 'eip155:8453', $3, $4, 'agentWallet', $5, 10, 0, 1)`,
            [
              `optest:m${n}`,
              key(n),
              REGISTRY,
              880 + n,
              `0x000000000000000000000000${wallet.slice(2)}`,
            ],
          );

        await insertAgent(1, "0x00aa000000000000000000000000000000000001");
        await insertAgent(2, "0x00aa000000000000000000000000000000000001");
        await setWallet(2, "0x00cc000000000000000000000000000000000002");
        await insertAgent(3, "0x00bb000000000000000000000000000000000003");
        await setWallet(3, "0x00cc000000000000000000000000000000000002");
        await insertAgent(4, "0x00dd000000000000000000000000000000000004");

        // Rollup joins read the cached activity — refresh inside this txn.
        await client.query("REFRESH MATERIALIZED VIEW views.mv_agent_activity");

        // Derive assignments with the real pure module over the real views.
        const rows = await client.query<{
          agent_key: string;
          owner: string | null;
          agent_wallet: string | null;
        }>(
          `SELECT agent_key, owner, agent_wallet FROM views.v_agents
         WHERE agent_key = ANY($1)`,
          [[key(1), key(2), key(3), key(4)]],
        );
        const assignments = clusterOperators(
          rows.rows.map((r) => ({
            agentKey: r.agent_key,
            owner: r.owner,
            agentWallet: r.agent_wallet,
          })),
        );
        for (const a of assignments) {
          await client.query(
            `INSERT INTO enrichment.agent_operator
             (agent_key, operator_id, edges, computed_at)
           VALUES ($1, $2, $3, now())`,
            [a.agentKey, a.operatorId, a.edges],
          );
        }

        // Transitive cluster {1,2,3} under the min owner; 4 is a singleton.
        const per = await client.query<{
          agent_key: string;
          operator_id: string;
          cluster_size: string;
        }>(
          `SELECT agent_key, operator_id, cluster_size FROM views.v_agent_operator
         WHERE agent_key = ANY($1) ORDER BY agent_key`,
          [[key(1), key(2), key(3), key(4)]],
        );
        const byKey = Object.fromEntries(per.rows.map((r) => [r.agent_key, r]));
        expect(byKey[key(1)]!.operator_id).toBe(
          "0x00aa000000000000000000000000000000000001",
        );
        expect(byKey[key(3)]!.operator_id).toBe(
          "0x00aa000000000000000000000000000000000001",
        );
        expect(Number(byKey[key(2)]!.cluster_size)).toBe(3);
        expect(Number(byKey[key(4)]!.cluster_size)).toBe(1);

        // Per-operator rollup counts the cluster's agents.
        const op = await client.query<{ agents: string }>(
          `SELECT agents FROM views.v_operator_list WHERE operator_id = $1`,
          ["0x00aa000000000000000000000000000000000001"],
        );
        expect(Number(op.rows[0]!.agents)).toBe(3);

        // Concentration reconciles with assignments.
        const stats = await client.query<{
          unique_operators: string;
          largest_cluster: string;
          multi_agent_operators: string;
          agents_in_top10_clusters: string;
          clustered_agents: string;
        }>(`SELECT * FROM views.v_operator_stats`);
        const s = stats.rows[0]!;
        const sizes = await client.query<{ n: string }>(
          `SELECT count(*) AS n FROM enrichment.agent_operator GROUP BY operator_id`,
        );
        expect(Number(s.unique_operators)).toBe(sizes.rows.length);
        expect(Number(s.largest_cluster)).toBeGreaterThanOrEqual(3);
        expect(Number(s.clustered_agents)).toBe(
          sizes.rows.reduce((acc, r) => acc + Number(r.n), 0),
        );
        expect(Number(s.multi_agent_operators)).toBeGreaterThanOrEqual(1);
      } finally {
        await client.query("ROLLBACK");
      }
    },
  );
});
