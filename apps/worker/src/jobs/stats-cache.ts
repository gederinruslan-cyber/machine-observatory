import { pool } from "../db.js";
import { log } from "../log.js";

// Headline-aggregate cache refresh (stats-cache spec: "Worker-owned refresh
// cadence"). Concurrent refresh first so API reads never block; plain refresh
// as the fallback for a never-populated cache; soft-failing per cache — a
// missing matview (fresh DB before the indexer runs) logs a warning and never
// crashes the worker.

export const STATS_CACHES = [
  // First: the attribution rollup — the caches below read views that join it.
  "mv_agent_activity",
  "mv_stats",
  "mv_commerce_breakdown",
  "mv_agent_stats",
  "mv_agent_liveness_breakdown",
  "mv_operator_stats",
] as const;

export async function refreshStatsCache(): Promise<void> {
  let refreshed = 0;
  for (const cache of STATS_CACHES) {
    try {
      await pool.query(`REFRESH MATERIALIZED VIEW CONCURRENTLY views.${cache}`);
      refreshed += 1;
    } catch {
      try {
        // First refresh after creation WITH NO DATA, or no unique index yet.
        await pool.query(`REFRESH MATERIALIZED VIEW views.${cache}`);
        refreshed += 1;
      } catch (err) {
        log.warn(
          `stats-cache: refresh of ${cache} failed (matview missing?): ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }
  }
  log.info(`stats-cache: refreshed ${refreshed}/${STATS_CACHES.length} caches`);
}
