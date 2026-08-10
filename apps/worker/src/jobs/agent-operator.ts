import { clusterOperators } from "../agents/operator-cluster.js";
import { pool } from "../db.js";
import { log } from "../log.js";

// Operator clustering job (operator-clustering spec). Loads control evidence
// from the views, runs the pure union-find derivation, and rewrites
// enrichment.agent_operator in one transaction — a full re-derivation each run
// so transfers and wallet changes self-heal. No HTTP; soft-failing like the
// sibling enrichment jobs.

const BATCH = 1000;

export async function clusterAgentOperators(): Promise<void> {
  let rows: {
    agent_key: string;
    owner: string | null;
    agent_wallet: string | null;
  }[];
  try {
    const res = await pool.query<{
      agent_key: string;
      owner: string | null;
      agent_wallet: string | null;
    }>(`SELECT agent_key, owner, agent_wallet FROM views.v_agents`);
    rows = res.rows;
  } catch (err) {
    // Agent views absent until the indexer has run — degrade to a warning.
    log.warn(
      `agent-operator: query failed (views.v_agents missing?): ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return;
  }

  const assignments = clusterOperators(
    rows.map((r) => ({
      agentKey: r.agent_key,
      owner: r.owner,
      agentWallet: r.agent_wallet,
    })),
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM enrichment.agent_operator");
    for (let i = 0; i < assignments.length; i += BATCH) {
      const batch = assignments.slice(i, i + BATCH);
      const tuples: string[] = [];
      const params: unknown[] = [];
      batch.forEach((a, j) => {
        tuples.push(`($${j * 3 + 1}, $${j * 3 + 2}, $${j * 3 + 3}, now())`);
        params.push(a.agentKey, a.operatorId, a.edges);
      });
      await client.query(
        `INSERT INTO enrichment.agent_operator
           (agent_key, operator_id, edges, computed_at)
         VALUES ${tuples.join(", ")}`,
        params,
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  const clusters = new Set(assignments.map((a) => a.operatorId)).size;
  log.info(
    `agent-operator: ${assignments.length} agents assigned to ${clusters} operators`,
  );
}
