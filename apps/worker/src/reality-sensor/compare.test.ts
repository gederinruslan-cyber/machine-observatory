import { describe, expect, it } from "vitest";

import {
  allPass,
  compareMetrics,
  formatReport,
  type MetricResult,
} from "./compare.js";
import type { Reference } from "./reference.js";

// Tolerance comparison + report formatting (reality-sensor spec: "Tolerance
// comparison and drift verdict"). Pure math — no DB, no fixture.

function ref(overrides: Partial<Reference["metrics"]> = {}): Reference {
  const metric = (value: string, tolerance: number) => ({
    value,
    tolerance,
    source: "test",
    capturedAt: "2026-08-09",
  });
  return {
    chainId: "eip155:8453",
    startBlock: 100,
    endBlock: 200,
    metrics: {
      settlementCount: metric("1084", 0),
      usdcSettledVolume: metric("58930526", 0.001),
      uniqueAgentCount: metric("84", 0),
      ...overrides,
    },
  };
}

const exact = {
  settlementCount: 1084n,
  usdcSettledVolume: 58930526n,
  uniqueAgentCount: 84n,
};

describe("compareMetrics", () => {
  it("passes when every metric matches its reference exactly", () => {
    const results = compareMetrics(exact, ref());
    expect(results).toHaveLength(3);
    expect(results.every((r) => r.pass && r.drift === 0)).toBe(true);
    expect(allPass(results)).toBe(true);
  });

  it("passes within tolerance and fails outside it", () => {
    // 0.1% tolerance on volume: 58930526 * 1.0005 stays in, * 1.002 falls out.
    const within = compareMetrics(
      { ...exact, usdcSettledVolume: 58959991n },
      ref(),
    );
    expect(within.find((r) => r.metric === "usdcSettledVolume")?.pass).toBe(
      true,
    );

    const outside = compareMetrics(
      { ...exact, usdcSettledVolume: 59048387n },
      ref(),
    );
    const vol = outside.find((r) => r.metric === "usdcSettledVolume")!;
    expect(vol.pass).toBe(false);
    expect(vol.drift).toBeGreaterThan(0.001);
    expect(allPass(outside)).toBe(false);
  });

  it("fails a zero-tolerance metric on any drift at all", () => {
    const results = compareMetrics({ ...exact, uniqueAgentCount: 85n }, ref());
    expect(results.find((r) => r.metric === "uniqueAgentCount")?.pass).toBe(
      false,
    );
  });

  it("treats zero reference as zero drift only when measured is zero", () => {
    const zeroRef = ref({
      settlementCount: {
        value: "0",
        tolerance: 0,
        source: "test",
        capturedAt: "2026-08-09",
      },
    });
    expect(
      compareMetrics({ ...exact, settlementCount: 0n }, zeroRef).find(
        (r) => r.metric === "settlementCount",
      )?.pass,
    ).toBe(true);
    const drifted = compareMetrics(
      { ...exact, settlementCount: 5n },
      zeroRef,
    ).find((r) => r.metric === "settlementCount")!;
    expect(drifted.pass).toBe(false);
    expect(drifted.drift).toBe(Infinity);
  });
});

describe("formatReport", () => {
  it("lists measured, reference, tolerance and verdict for every metric", () => {
    const report = formatReport(compareMetrics(exact, ref()), ref());
    expect(report).toContain("blocks [100, 200]");
    for (const name of [
      "settlementCount",
      "usdcSettledVolume",
      "uniqueAgentCount",
    ]) {
      expect(report).toContain(name);
    }
    expect(report).toContain("1084");
    expect(report).toContain("58930526");
    expect(report).toMatch(/PASS/);
    expect(report).not.toMatch(/FAIL|DRIFT/);
  });

  it("names every drifted metric with measured value and drift size", () => {
    const results: MetricResult[] = compareMetrics(
      {
        settlementCount: 1200n,
        usdcSettledVolume: 58930526n,
        uniqueAgentCount: 90n,
      },
      ref(),
    );
    const report = formatReport(results, ref());
    expect(report).toContain(
      "settlementCount drifted 10.7011% (measured 1200, reference 1084)",
    );
    expect(report).toContain(
      "uniqueAgentCount drifted 7.1429% (measured 90, reference 84)",
    );
    expect(report).not.toContain("usdcSettledVolume drifted");
  });
});
