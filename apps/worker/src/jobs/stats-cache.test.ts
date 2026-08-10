import { beforeEach, describe, expect, it, vi } from "vitest";

// Refresh behavior (stats-cache spec: soft-fail per cache, concurrent-first).
// DB mocked at the pool boundary like the sibling job tests.

const queryMock = vi.hoisted(() => vi.fn().mockResolvedValue({ rows: [] }));
vi.mock("../db.js", () => ({
  pool: { query: queryMock },
}));

import { refreshStatsCache, STATS_CACHES } from "./stats-cache.js";

beforeEach(() => {
  queryMock.mockReset();
  queryMock.mockResolvedValue({ rows: [] });
});

describe("refreshStatsCache", () => {
  it("refreshes every cache concurrently when possible", async () => {
    await refreshStatsCache();
    const sqls = queryMock.mock.calls.map(([sql]) => String(sql));
    expect(sqls).toHaveLength(STATS_CACHES.length);
    for (const cache of STATS_CACHES) {
      expect(sqls).toContain(
        `REFRESH MATERIALIZED VIEW CONCURRENTLY views.${cache}`,
      );
    }
  });

  it("falls back to a plain refresh when concurrent refresh fails", async () => {
    queryMock.mockRejectedValueOnce(new Error("not populated"));
    await refreshStatsCache();
    const sqls = queryMock.mock.calls.map(([sql]) => String(sql));
    expect(sqls[0]).toContain(`CONCURRENTLY views.${STATS_CACHES[0]}`);
    expect(sqls[1]).toBe(`REFRESH MATERIALIZED VIEW views.${STATS_CACHES[0]}`);
    // Remaining caches still refreshed.
    expect(sqls.filter((s) => s.includes("mv_agent_stats"))).toHaveLength(1);
  });

  it("soft-fails a cache whose refresh fails entirely and continues", async () => {
    queryMock
      .mockRejectedValueOnce(new Error("no matview")) // concurrent mv_stats
      .mockRejectedValueOnce(new Error("no matview")); // plain mv_stats
    await expect(refreshStatsCache()).resolves.toBeUndefined();
    const sqls = queryMock.mock.calls.map(([sql]) => String(sql));
    // The other two caches were still attempted.
    expect(sqls.some((s) => s.includes("mv_commerce_breakdown"))).toBe(true);
    expect(sqls.some((s) => s.includes("mv_agent_stats"))).toBe(true);
  });
});
