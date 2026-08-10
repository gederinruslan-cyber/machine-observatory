import { afterAll, describe, expect, it } from "vitest";

import { pool } from "../db.js";
import { refreshStatsCache } from "./stats-cache.js";

// Cache-mirrors-live over real Postgres (stats-cache spec scenario "Cache
// mirrors its live view"): refresh, then compare each cache to its live view.
// Integration lane only. Refreshing the local caches is an idempotent,
// intended side effect — the caches exist to be refreshed.

const runIntegration =
  process.env.TEST_INTEGRATION === "1" && !!process.env.DATABASE_URL;

describe.skipIf(!runIntegration)("stats caches", () => {
  afterAll(async () => {
    await pool.end();
  });

  // Generous timeout: the refresh + live-side comparisons re-aggregate the
  // full settlement set (1.95M rows locally).
  it(
    "mirror their live views exactly after a refresh",
    { timeout: 120_000 },
    async () => {
      await refreshStatsCache();

      const stats = await pool.query<{ live: unknown; cached: unknown }>(
        `SELECT (SELECT row_to_json(v) FROM views.v_stats v) AS live,
              (SELECT row_to_json(m)::jsonb - 'refreshed_at' - 'cache_key' FROM views.mv_stats m) AS cached`,
      );
      expect(stats.rows[0]!.cached).toEqual(stats.rows[0]!.live);

      const agents = await pool.query<{ live: unknown; cached: unknown }>(
        `SELECT (SELECT row_to_json(v) FROM views.v_agent_stats v) AS live,
              (SELECT row_to_json(m)::jsonb - 'refreshed_at' - 'cache_key' FROM views.mv_agent_stats m) AS cached`,
      );
      expect(agents.rows[0]!.cached).toEqual(agents.rows[0]!.live);

      const breakdown = await pool.query<{ live: unknown; cached: unknown }>(
        `SELECT
         (SELECT json_agg(row_to_json(v) ORDER BY v.commerce_class)
            FROM views.v_commerce_breakdown v) AS live,
         (SELECT json_agg(row_to_json(m)::jsonb - 'refreshed_at' - 'cache_key' ORDER BY m.commerce_class)
            FROM views.mv_commerce_breakdown m) AS cached`,
      );
      expect(breakdown.rows[0]!.cached).toEqual(breakdown.rows[0]!.live);
    },
  );
});
