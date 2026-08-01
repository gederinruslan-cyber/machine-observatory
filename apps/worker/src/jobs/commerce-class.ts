import { pool } from "../db.js";
import {
  classifySettlements,
  type ClassifierSettlement,
} from "../classify/classifier.js";
import { RULE_VERSION } from "../classify/config.js";
import { log } from "../log.js";

// Real-commerce classification job (CLAUDE.md: "Real commerce filter"). Reads the
// x402 settlement set from the classification view, runs the pure classifier, and
// refreshes enrichment.commerce_class — a worker-owned derived table, so this is a
// refresh with no re-indexing and no write to any chain-fact table.

const UPSERT_CHUNK = 1000;

interface Row {
  id: string;
  buyer: string | null;
  seller: string | null;
  amount: string | null;
  block_timestamp: string;
}

/** Upsert one chunk of classified rows (idempotent per settlement_id). */
async function upsertChunk(
  entries: [string, string][], // [settlementId, commerceClass]
): Promise<void> {
  const tuples: string[] = [];
  const values: unknown[] = [];
  entries.forEach(([id, cls], i) => {
    tuples.push(`($${i * 2 + 1}, $${i * 2 + 2}, '${RULE_VERSION}', now())`);
    values.push(id, cls);
  });
  await pool.query(
    `INSERT INTO enrichment.commerce_class
       (settlement_id, commerce_class, rule_version, classified_at)
     VALUES ${tuples.join(", ")}
     ON CONFLICT (settlement_id) DO UPDATE SET
       commerce_class = EXCLUDED.commerce_class,
       rule_version   = EXCLUDED.rule_version,
       classified_at  = EXCLUDED.classified_at`,
    values,
  );
}

export async function classifyCommerce(): Promise<void> {
  let rows: Row[];
  try {
    const res = await pool.query<Row>(
      `SELECT id, buyer, seller, amount, block_timestamp
       FROM views.v_x402_payments
       WHERE is_x402`,
    );
    rows = res.rows;
  } catch (err) {
    // The classification view is absent until the indexer has run — degrade to a
    // warning instead of crashing the worker (mirrors facilitator-candidates).
    log.warn(
      `commerce-class: query failed (views.v_x402_payments missing?): ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return;
  }

  const settlements: ClassifierSettlement[] = rows.map((r) => ({
    id: r.id,
    buyer: r.buyer,
    seller: r.seller,
    amount: r.amount,
    blockTimestamp: Number(r.block_timestamp),
  }));

  const classified = classifySettlements(settlements);
  const entries = [...classified.entries()];
  for (let i = 0; i < entries.length; i += UPSERT_CHUNK) {
    await upsertChunk(entries.slice(i, i + UPSERT_CHUNK));
  }

  const counts = { real: 0, speculation: 0, wash: 0 };
  for (const cls of classified.values()) counts[cls] += 1;
  log.info(
    `commerce-class: classified ${entries.length} x402 settlements ` +
      `(real ${counts.real}, speculation ${counts.speculation}, wash ${counts.wash})`,
  );
}
