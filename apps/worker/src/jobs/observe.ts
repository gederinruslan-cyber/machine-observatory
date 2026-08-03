import { pool } from "../db.js";
import { log } from "../log.js";
import {
  SCAN_LIMIT,
  TOP_EARNER_ATOMIC,
  WHALE_ATOMIC,
} from "../observe/config.js";
import {
  runRules,
  type FacilitatorRow,
  type Observation,
  type RuleInput,
  type TopEarnerRow,
  type WhaleRow,
} from "../observe/rules.js";

// Observation generator (feed spec: "Deterministic idempotent observation
// generator"). Loads a snapshot from the classified x402 + agent views, runs the
// pure rules (observe/rules.ts), and persists the result with ON CONFLICT DO NOTHING
// so re-runs never duplicate. Soft-failing and guarded like the other jobs — a
// missing upstream view degrades that section to empty rather than crashing the
// worker; the rest of the feed still generates.

const INSERT_CHUNK = 500;

/** Run a loader, degrading to a fallback (with a warning) if its view is absent. */
async function loadSection<T>(
  name: string,
  fn: () => Promise<T>,
  fallback: T,
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    log.warn(
      `observe: ${name} load failed (view missing?): ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return fallback;
  }
}

async function loadAgentsRegistered(): Promise<number> {
  const res = await pool.query<{ agents_registered: string | null }>(
    `SELECT agents_registered FROM views.v_agent_stats`,
  );
  return Number(res.rows[0]?.agents_registered ?? 0);
}

async function loadExcludedVolume(): Promise<bigint> {
  const res = await pool.query<{ excluded: string }>(
    `SELECT COALESCE(sum(volume), 0)::text AS excluded
       FROM views.v_commerce_breakdown
      WHERE commerce_class IN ('wash', 'speculation')`,
  );
  return BigInt(res.rows[0]?.excluded ?? "0");
}

async function loadWhales(): Promise<WhaleRow[]> {
  const res = await pool.query<{
    id: string;
    amount: string | null;
    block_timestamp: string;
    agent_id: string | null;
    name: string | null;
  }>(
    `SELECT p.id, p.amount, p.block_timestamp, al.agent_id, al.name
       FROM views.v_x402_payments p
       LEFT JOIN views.v_agent_list al
         ON lower(al.agent_wallet) = lower(p.seller)
      WHERE p.is_x402 AND p.amount >= $1
      ORDER BY p.block_timestamp DESC
      LIMIT $2`,
    [WHALE_ATOMIC.toString(), SCAN_LIMIT],
  );
  return res.rows.map((r) => ({
    settlementId: r.id,
    amountAtomic: BigInt(r.amount ?? "0"),
    blockTimestamp: Number(r.block_timestamp),
    sellerAgentId: r.agent_id,
    sellerName: r.name,
  }));
}

async function loadFacilitators(): Promise<FacilitatorRow[]> {
  const res = await pool.query<{
    facilitator_id: string;
    facilitator_name: string;
    wallet_count: number;
    first_date: string | Date | null;
    settlement_count: string;
  }>(
    `SELECT fw.facilitator_id,
            min(fw.facilitator_name) AS facilitator_name,
            count(*)::int            AS wallet_count,
            min(fw.first_tx_date)    AS first_date,
            (SELECT count(*) FROM views.v_x402_payments p
              WHERE p.facilitator_id = fw.facilitator_id) AS settlement_count
       FROM enrichment.facilitator_wallets fw
      GROUP BY fw.facilitator_id`,
  );
  return res.rows.map((r) => ({
    facilitatorId: r.facilitator_id,
    facilitatorName: r.facilitator_name,
    walletCount: Number(r.wallet_count),
    settlementCount: Number(r.settlement_count),
    firstDate: r.first_date ? new Date(r.first_date) : null,
  }));
}

async function loadTopEarners(): Promise<TopEarnerRow[]> {
  const res = await pool.query<{
    agent_key: string;
    agent_id: string | null;
    name: string | null;
    earning_volume: string | null;
    earning_count: string | null;
  }>(
    `SELECT agent_key, agent_id, name, earning_volume, earning_count
       FROM views.v_agent_list
      WHERE earning_volume >= $1
      ORDER BY earning_volume DESC
      LIMIT $2`,
    [TOP_EARNER_ATOMIC.toString(), SCAN_LIMIT],
  );
  return res.rows.map((r) => ({
    agentKey: r.agent_key,
    agentId: r.agent_id ?? "0",
    name: r.name,
    earningAtomic: BigInt(r.earning_volume ?? "0"),
    earningCount: Number(r.earning_count ?? 0),
  }));
}

/** Insert observations, skipping any whose dedup_key already exists. */
async function persist(observations: Observation[]): Promise<number> {
  let inserted = 0;
  for (let i = 0; i < observations.length; i += INSERT_CHUNK) {
    const chunk = observations.slice(i, i + INSERT_CHUNK);
    const tuples: string[] = [];
    const values: unknown[] = [];
    chunk.forEach((o, j) => {
      const b = j * 7;
      tuples.push(
        `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7})`,
      );
      values.push(
        o.dedupKey,
        o.kind,
        o.severity,
        o.title,
        o.body,
        o.occurredAt,
        JSON.stringify(o.refs),
      );
    });
    const res = await pool.query(
      `INSERT INTO enrichment.observations
         (dedup_key, kind, severity, title, body, occurred_at, refs)
       VALUES ${tuples.join(", ")}
       ON CONFLICT (dedup_key) DO NOTHING`,
      values,
    );
    inserted += res.rowCount ?? 0;
  }
  return inserted;
}

export async function generateObservations(): Promise<void> {
  const input: RuleInput = {
    now: new Date(),
    agentsRegistered: await loadSection("agents", loadAgentsRegistered, 0),
    excludedVolumeAtomic: await loadSection("excluded", loadExcludedVolume, 0n),
    whales: await loadSection("whales", loadWhales, []),
    facilitators: await loadSection("facilitators", loadFacilitators, []),
    topEarners: await loadSection("top-earners", loadTopEarners, []),
  };

  const observations = runRules(input, (rule, err) =>
    log.warn(
      `observe: rule ${rule} failed: ${
        err instanceof Error ? err.message : String(err)
      }`,
    ),
  );

  if (observations.length === 0) {
    log.info("observe: no observations generated (index still calibrating)");
    return;
  }

  let inserted: number;
  try {
    inserted = await persist(observations);
  } catch (err) {
    // observations table absent (fresh DB before migrations) — soft-fail.
    log.warn(
      `observe: persist failed (enrichment.observations missing?): ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return;
  }

  log.info(
    `observe: ${observations.length} candidate observations, ${inserted} new`,
  );
}
