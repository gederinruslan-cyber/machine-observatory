import type { PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { pool } from "../db.js";

// Real-data continuity test for the archive/live seam (historical-backfill spec:
// "Seam-free union of archive and live"). Runs only in the integration lane
// (`pnpm --filter @observatory/worker test:integration` with DATABASE_URL);
// skipped in the unit lane. Everything happens inside a rolled-back transaction,
// so it leaves no rows behind and needs no seeded archive.

const runIntegration =
  process.env.TEST_INTEGRATION === "1" && !!process.env.DATABASE_URL;

describe.skipIf(!runIntegration)("v_settlements archive/live seam", () => {
  let client: PoolClient;

  beforeAll(async () => {
    client = await pool.connect();
  });

  afterAll(async () => {
    client.release();
    await pool.end();
  });

  it("dedups the overlap (live wins) and spans the seam with no gap", async () => {
    await client.query("BEGIN");
    try {
      // The archive table is read-only unless this session flag is set.
      await client.query("SET LOCAL app.archive_seeding = 'on'");

      // An existing live settlement — the archive will deliberately duplicate it.
      const live = await client.query<{ id: string; block_number: string }>(
        "SELECT id, block_number FROM public.settlements ORDER BY block_number LIMIT 1",
      );
      expect(live.rows.length).toBe(1);
      const overlapId = live.rows[0]!.id;

      // DO NOTHING: on a DB whose archive is already seeded (production-shaped,
      // or after a local reality-sensor run) the overlap id may legitimately
      // exist — the dedup assertions below hold either way.
      const insert = `
        INSERT INTO archive.payments_archive
          (id, chain_id, tx_hash, log_index, block_number, block_timestamp,
           tx_from, authorizer, nonce, decode_source, confidence)
        VALUES ($1,'eip155:8453',$2,$3,$4,$5,'0xfac','0xauth','0xnonce','receipt','confirmed')
        ON CONFLICT (id) DO NOTHING`;

      // (a) Archive row duplicating a live settlement — same identity.
      await client.query(insert, [overlapId, "0xdup", 0, 1, 1]);
      // (b) Archive-only row below the live start block (historical tail).
      const archiveOnlyId = "eip155:8453:0xseamtest:0";
      await client.query(insert, [archiveOnlyId, "0xseamtest", 0, 100, 1]);

      // No double-count: every settlement identity appears exactly once.
      const counts = await client.query<{
        total: string;
        distinct_ids: string;
      }>(
        "SELECT count(*) AS total, count(DISTINCT id) AS distinct_ids FROM views.v_settlements",
      );
      expect(counts.rows[0]!.total).toBe(counts.rows[0]!.distinct_ids);

      // Overlap resolves to the live row (live wins).
      const overlap = await client.query<{ source: string; n: string }>(
        "SELECT source, count(*) OVER () AS n FROM views.v_settlements WHERE id = $1",
        [overlapId],
      );
      expect(overlap.rows.length).toBe(1);
      expect(overlap.rows[0]!.source).toBe("live");

      // Archive-only tail row is present exactly once, marked 'archive' —
      // the union spans both sides of the seam with no gap.
      const tail = await client.query<{ source: string }>(
        "SELECT source FROM views.v_settlements WHERE id = $1",
        [archiveOnlyId],
      );
      expect(tail.rows.length).toBe(1);
      expect(tail.rows[0]!.source).toBe("archive");
    } finally {
      await client.query("ROLLBACK");
    }
  });
});
