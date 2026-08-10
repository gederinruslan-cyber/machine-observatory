import type { PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { pool } from "../db.js";

// Tier classification + breakdown over real views (agent-liveness spec:
// "Four-tier liveness classification", "Liveness breakdown aggregate").
// Runs only in the integration lane; everything happens inside a rolled-back
// transaction, so it needs no seeded fixtures and leaves no rows behind.

const runIntegration =
  process.env.TEST_INTEGRATION === "1" && !!process.env.DATABASE_URL;

// Synthetic registry so test rows can never collide with live-indexed agents.
const REGISTRY = "0x1e570000000000000000000000000000000000ab";
const key = (n: number) => `eip155:8453:${REGISTRY}:99${n}`;

describe.skipIf(!runIntegration)("v_agent_liveness", () => {
  let client: PoolClient;

  beforeAll(async () => {
    client = await pool.connect();
  });

  afterAll(async () => {
    client.release();
    await pool.end();
  });

  const insertAgent = async (n: number, uri: string | null) => {
    await client.query(
      `INSERT INTO public.agents
         (id, chain_id, registry_address, agent_id, owner, agent_uri,
          last_transfer_block, last_transfer_log_index, created_block, created_timestamp)
       VALUES ($1, 'eip155:8453', $2, $3, '0xliveownr', $4, 1, 0, 1, 1)`,
      [key(n), REGISTRY, 990 + n, uri],
    );
  };

  const insertProbe = async (n: number, outcome: string) => {
    await client.query(
      `INSERT INTO enrichment.agent_probe
         (agent_key, outcome, probed_uri, http_status, consecutive_failures, probed_at)
       VALUES ($1, $2, 'https://live-test', NULL, 0, now())`,
      [key(n), outcome],
    );
  };

  // Production-sized local datasets push this well past the 5s default.
  it(
    "classifies all four tiers with earning dominating a failed probe",
    { timeout: 60_000 },
    async () => {
      await client.query("BEGIN");
      try {
        const wallet = "0x99f1e57e990000000000000000000000000000ab";

        // (1) earning: agentWallet + an is_x402 settlement as seller — despite a
        // FAILED probe (precedence: payments dominate metadata).
        await insertAgent(1, "https://stale.example/1.json");
        await client.query(
          `INSERT INTO public.agent_metadata
           (id, agent_key, chain_id, registry_address, agent_id,
            metadata_key, metadata_value, block_number, log_index, block_timestamp)
         VALUES ('livetest:m1', $1, 'eip155:8453', $2, 991,
                 'agentWallet', $3, 10, 0, 1)`,
          [key(1), REGISTRY, `0x000000000000000000000000${wallet.slice(2)}`],
        );
        await client.query(
          `INSERT INTO enrichment.facilitator_wallets
           (address, facilitator_id, facilitator_name, chain_id, synced_at)
         VALUES ('0xlivetestfacilitator', 'live-test', 'Live Test',
                 'eip155:8453', now())
         ON CONFLICT (address) DO NOTHING`,
        );
        // Archive, not public.settlements: the live table is Ponder-owned (its
        // triggers reject psql inserts locally); v_settlements unions both sides.
        await client.query("SET LOCAL app.archive_seeding = 'on'");
        await client.query(
          `INSERT INTO archive.payments_archive
           (id, chain_id, tx_hash, log_index, block_number, block_timestamp,
            tx_from, authorizer, nonce, buyer, seller, amount, decode_source, confidence)
         VALUES ('eip155:8453:0xlivetest:0', 'eip155:8453', '0xlivetest', 0, 2, 2,
                 '0xlivetestfacilitator', '0xbuyer', '0xnonce',
                 '0xbuyer', $1, 42, 'calldata', 'confirmed')`,
          [wallet],
        );
        await insertProbe(1, "unreachable");
        // The earning tier reads the cached activity rollup — refresh it inside
        // this transaction so it sees the rows seeded above (rolled back after).
        await client.query("REFRESH MATERIALIZED VIEW views.mv_agent_activity");

        // (2) registered-only: URI present, never probed.
        await insertAgent(2, "https://pending.example/2.json");
        // (3) reachable: probe ok, no payments.
        await insertAgent(3, "https://alive.example/3.json");
        await insertProbe(3, "ok");
        // (4) inert twice over: no URI, and URI-with-dead-probe.
        await insertAgent(4, null);
        await insertProbe(4, "no_uri");
        await insertAgent(5, "https://dead.example/5.json");
        await insertProbe(5, "invalid");

        const tiers = await client.query<{ agent_key: string; tier: string }>(
          `SELECT agent_key, tier FROM views.v_agent_liveness
         WHERE agent_key = ANY($1) ORDER BY agent_key`,
          [[key(1), key(2), key(3), key(4), key(5)]],
        );
        expect(
          Object.fromEntries(tiers.rows.map((r) => [r.agent_key, r.tier])),
        ).toEqual({
          [key(1)]: "earning",
          [key(2)]: "registered-only",
          [key(3)]: "reachable",
          [key(4)]: "inert",
          [key(5)]: "inert",
        });

        // Breakdown sums to total and reflects every agent exactly once.
        const bd = await client.query<{
          earning: string;
          reachable: string;
          registered_only: string;
          inert: string;
          total: string;
        }>(`SELECT * FROM views.v_agent_liveness_breakdown`);
        const b = bd.rows[0]!;
        expect(
          Number(b.earning) +
            Number(b.reachable) +
            Number(b.registered_only) +
            Number(b.inert),
        ).toBe(Number(b.total));
        const agents = await client.query<{ n: string }>(
          `SELECT count(*)::text AS n FROM views.v_agents`,
        );
        expect(Number(b.total)).toBe(Number(agents.rows[0]!.n));
      } finally {
        await client.query("ROLLBACK");
      }
    },
  );
});
