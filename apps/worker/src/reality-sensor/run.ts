import { pool } from "../db.js";
import { seedPaymentsArchive } from "../backfill/seed.js";
import { measureAggregates } from "./aggregates.js";
import { allPass, compareMetrics, formatReport } from "./compare.js";
import { FixtureSource, loadFixture } from "./fixture-source.js";
import { loadReference } from "./reference.js";

// Reality-sensor eval entry point (reality-sensor spec). Offline and
// deterministic: seeds the committed golden-range fixture through the existing
// archive seed path (decode runs at eval time inside FixtureSource), reads the
// product views, compares against the versioned reference figures, and exits
// non-zero on out-of-tolerance drift. No live JSON-RPC — the only inputs are
// the committed fixture, the committed reference file, and DATABASE_URL.
//   pnpm --filter @observatory/worker reality-sensor

async function run(): Promise<void> {
  const ref = await loadReference();
  const entries = await loadFixture();

  // Seed only when the golden range is absent or incomplete (fresh CI database,
  // first local run). On a DB whose archive already covers the range — notably
  // production, seeded by the sanctioned one-shot backfill — the eval performs
  // no writes at all, preserving the archive's "no recurring writer" property.
  const present = await pool.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM archive.payments_archive
      WHERE chain_id = $1 AND block_number BETWEEN $2 AND $3`,
    [ref.chainId, ref.startBlock, ref.endBlock],
  );
  if (Number(present.rows[0]!.n) >= entries.length) {
    console.log(
      `reality-sensor: golden range already present (${present.rows[0]!.n} rows), skipping seed`,
    );
  } else {
    const seeded = await seedPaymentsArchive(
      new FixtureSource(entries),
      BigInt(ref.startBlock),
      BigInt(ref.endBlock),
    );
    console.log(
      `reality-sensor: seeded ${seeded} golden-range rows ` +
        `(idempotent; existing identities skipped)`,
    );
  }

  const measured = await measureAggregates(pool, ref);
  const results = compareMetrics(measured, ref);
  console.log(formatReport(results, ref));

  if (!allPass(results)) {
    process.exitCode = 1;
  }
}

// Executed only when run directly, never on import.
if (import.meta.url === `file://${process.argv[1]}`) {
  run()
    .then(() => pool.end())
    .catch((err: unknown) => {
      console.error("reality-sensor failed", err);
      process.exitCode = 1;
      return pool.end();
    });
}
