import { beforeEach, describe, expect, it, vi } from "vitest";

// Reconciliation monitor tests: the pure divergence math, plus the job's
// alert/silent behavior with a stubbed pg client and reference source (no DB,
// no network).

const queryMock = vi.hoisted(() => vi.fn());
vi.mock("../db.js", () => ({ pool: { query: queryMock } }));

const warnMock = vi.hoisted(() => vi.fn());
const infoMock = vi.hoisted(() => vi.fn());
vi.mock("../log.js", () => ({
  log: { warn: warnMock, info: infoMock, error: vi.fn() },
}));

const { evaluateDivergence, reconcileX402Scan } =
  await import("./x402scan-reconcile.js");

beforeEach(() => {
  queryMock.mockReset();
  warnMock.mockReset();
  infoMock.mockReset();
});

describe("evaluateDivergence", () => {
  it("flags >1% divergence", () => {
    expect(evaluateDivergence(1020, 1000).exceeds).toBe(true); // 2%
    expect(evaluateDivergence(970, 1000).exceeds).toBe(true); // 3% under
  });

  it("stays silent within 1%", () => {
    expect(evaluateDivergence(1005, 1000).exceeds).toBe(false); // 0.5%
    expect(evaluateDivergence(1000, 1000).exceeds).toBe(false); // exact
  });

  it("handles a zero reference", () => {
    expect(evaluateDivergence(0, 0).exceeds).toBe(false);
    expect(evaluateDivergence(5, 0).exceeds).toBe(true);
  });
});

describe("reconcileX402Scan", () => {
  const stubOurCount = (count: number) =>
    queryMock.mockResolvedValue({
      rows: [{ x402_count: String(count), min_block: "100", max_block: "200" }],
    });

  it("raises a structured alert with the block range when divergence exceeds 1%", async () => {
    stubOurCount(1100);
    await reconcileX402Scan({ fetchX402Total: () => Promise.resolve(1000) });

    expect(warnMock).toHaveBeenCalledTimes(1);
    const msg = String(warnMock.mock.calls[0]?.[0]);
    expect(msg).toContain("DIVERGENCE");
    expect(msg).toContain("[100, 200]"); // divergent block range
    expect(infoMock).not.toHaveBeenCalled();
  });

  it("stays silent (info only) within threshold", async () => {
    stubOurCount(1004);
    await reconcileX402Scan({ fetchX402Total: () => Promise.resolve(1000) });

    expect(warnMock).not.toHaveBeenCalled();
    expect(infoMock).toHaveBeenCalledTimes(1);
  });

  it("skips gracefully when the reference fetch fails", async () => {
    stubOurCount(1000);
    await expect(
      reconcileX402Scan({
        fetchX402Total: () => Promise.reject(new Error("x402scan down")),
      }),
    ).resolves.toBeUndefined();
    expect(warnMock).toHaveBeenCalledTimes(1);
    expect(String(warnMock.mock.calls[0]?.[0])).toContain(
      "reference fetch failed",
    );
  });
});
