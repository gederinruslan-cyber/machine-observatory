import { pool } from "../db.js";
import { log } from "../log.js";
import { ARCHIVE_END_BLOCK, ARCHIVE_START_BLOCK } from "./config.js";
import {
  type ArchiveRow,
  type ExtractionSource,
  HyperSyncSource,
} from "./extraction-source.js";

// One-shot historical seed of archive.payments_archive (architecture spec:
// "Historical backfill via one-shot extraction"). Run out-of-band, never from
// the worker entry point:
//   pnpm --filter @observatory/worker seed:archive
// Idempotent: ON CONFLICT (id) DO NOTHING, so a re-run resumes without dupes.

const COLUMNS = [
  "id",
  "chain_id",
  "tx_hash",
  "log_index",
  "block_number",
  "block_timestamp",
  "tx_from",
  "authorizer",
  "nonce",
  "buyer",
  "seller",
  "amount",
  "decode_source",
  "confidence",
] as const;

const BATCH_SIZE = 1000;

function rowValues(row: ArchiveRow): unknown[] {
  return [
    row.id,
    row.chainId,
    row.txHash,
    row.logIndex,
    row.blockNumber,
    row.blockTimestamp,
    row.txFrom,
    row.authorizer,
    row.nonce,
    row.buyer,
    row.seller,
    row.amount,
    row.decodeSource,
    row.confidence,
  ];
}

/** Multi-row parameterized upsert for one batch. */
function buildInsert(rowCount: number): string {
  const cols = COLUMNS.length;
  const tuples: string[] = [];
  for (let r = 0; r < rowCount; r++) {
    const ph = Array.from({ length: cols }, (_, c) => `$${r * cols + c + 1}`);
    tuples.push(`(${ph.join(", ")})`);
  }
  return `INSERT INTO archive.payments_archive (${COLUMNS.join(", ")})
    VALUES ${tuples.join(", ")}
    ON CONFLICT (id) DO NOTHING`;
}

/**
 * Seed the archive from an extraction source. The archive is read-only after
 * seed (a trigger rejects writes) unless the session sets app.archive_seeding;
 * we set it on the dedicated seeding connection only. Callers that manage their
 * own transaction (the reality-sensor determinism test) pass `existingClient`;
 * the range defaults to the full archive span.
 */
export async function seedPaymentsArchive(
  source: ExtractionSource = new HyperSyncSource(),
  fromBlock: bigint = ARCHIVE_START_BLOCK,
  toBlock: bigint = ARCHIVE_END_BLOCK,
  existingClient?: import("pg").PoolClient,
): Promise<number> {
  const client = existingClient ?? (await pool.connect());
  let inserted = 0;
  try {
    await client.query("SET app.archive_seeding = 'on'");

    let batch: ArchiveRow[] = [];
    const flush = async () => {
      if (batch.length === 0) return;
      await client.query(buildInsert(batch.length), batch.flatMap(rowValues));
      inserted += batch.length;
      log.info(`seed-archive: inserted ${inserted} rows so far`);
      batch = [];
    };

    for await (const row of source.stream(fromBlock, toBlock)) {
      batch.push(row);
      if (batch.length >= BATCH_SIZE) await flush();
    }
    await flush();
  } finally {
    // Drop the session flag before returning the connection to the pool.
    await client.query("RESET app.archive_seeding").catch(() => undefined);
    if (!existingClient) client.release();
  }
  log.info(`seed-archive: done — ${inserted} rows seeded`);
  return inserted;
}

// Executed only when run directly (tsx src/backfill/seed.ts), never on import.
if (import.meta.url === `file://${process.argv[1]}`) {
  seedPaymentsArchive()
    .then(() => pool.end())
    .catch((err: unknown) => {
      log.error("seed-archive failed", err);
      process.exitCode = 1;
      return pool.end();
    });
}
