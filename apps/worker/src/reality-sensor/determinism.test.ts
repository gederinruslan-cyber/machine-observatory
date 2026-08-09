import type { PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { seedPaymentsArchive } from "../backfill/seed.js";
import { pool } from "../db.js";
import { measureAggregates } from "./aggregates.js";
import { allPass, compareMetrics } from "./compare.js";
import { FixtureSource, loadFixture } from "./fixture-source.js";
import { loadReference } from "./reference.js";

// Determinism on replay (reality-sensor spec scenario): two runs over the same
// fixture and code yield identical aggregates and identical verdicts, with no
// network access — FixtureSource reads the committed file and decode is pure.
// Runs only in the integration lane; everything happens inside a rolled-back
// transaction so no rows are left behind.

const runIntegration =
  process.env.TEST_INTEGRATION === "1" && !!process.env.DATABASE_URL;

describe.skipIf(!runIntegration)("reality-sensor determinism", () => {
  let client: PoolClient;

  beforeAll(async () => {
    client = await pool.connect();
  });

  afterAll(async () => {
    client.release();
    await pool.end();
  });

  it("replaying the golden fixture twice yields identical aggregates and verdict", async () => {
    const ref = await loadReference();
    const entries = await loadFixture();
    const from = BigInt(ref.startBlock);
    const to = BigInt(ref.endBlock);

    await client.query("BEGIN");
    try {
      const run = async () => {
        await seedPaymentsArchive(new FixtureSource(entries), from, to, client);
        const measured = await measureAggregates(client, ref);
        return { measured, results: compareMetrics(measured, ref) };
      };

      const first = await run();
      const second = await run();

      expect(second.measured).toEqual(first.measured);
      expect(second.results).toEqual(first.results);
      expect(allPass(second.results)).toBe(allPass(first.results));

      // The fixture itself is non-trivial: the aggregates are real numbers.
      expect(first.measured.settlementCount).toBeGreaterThan(0n);
      expect(first.measured.usdcSettledVolume).toBeGreaterThan(0n);
    } finally {
      await client.query("ROLLBACK");
    }
  });
});
