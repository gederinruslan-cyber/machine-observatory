import type { MetricKey, Reference } from "./reference.js";
import { METRIC_KEYS } from "./reference.js";

// Pure tolerance comparison + reporting (reality-sensor spec: "Tolerance
// comparison and drift verdict"). No I/O so the drift math is unit-testable.

export interface MetricResult {
  metric: MetricKey;
  measured: bigint;
  reference: bigint;
  tolerance: number;
  /** |measured - reference| / reference; Infinity when reference is 0 and measured is not. */
  drift: number;
  pass: boolean;
}

export function compareMetrics(
  measured: Record<MetricKey, bigint>,
  ref: Reference,
): MetricResult[] {
  return METRIC_KEYS.map((metric) => {
    const m = measured[metric];
    const r = BigInt(ref.metrics[metric].value);
    const tolerance = ref.metrics[metric].tolerance;
    const drift =
      r === 0n
        ? m === 0n
          ? 0
          : Infinity
        : Number(m > r ? m - r : r - m) / Number(r);
    return {
      metric,
      measured: m,
      reference: r,
      tolerance,
      drift,
      pass: drift <= tolerance,
    };
  });
}

const pct = (x: number) =>
  x === Infinity ? "∞" : `${(x * 100).toFixed(4).replace(/\.?0+$/, "")}%`;

/** Measured-vs-reference table, one line per metric, verdict on each. */
export function formatReport(results: MetricResult[], ref: Reference): string {
  const lines = [
    `reality-sensor: ${ref.chainId} blocks [${ref.startBlock}, ${ref.endBlock}]`,
    "metric              measured        reference       tolerance  drift      verdict",
  ];
  for (const r of results) {
    lines.push(
      [
        r.metric.padEnd(19),
        r.measured.toString().padEnd(15),
        r.reference.toString().padEnd(15),
        pct(r.tolerance).padEnd(10),
        pct(r.drift).padEnd(10),
        r.pass ? "PASS" : "FAIL",
      ].join(" "),
    );
  }
  const drifted = results.filter((r) => !r.pass);
  if (drifted.length > 0) {
    lines.push(
      "DRIFT: " +
        drifted
          .map(
            (r) =>
              `${r.metric} drifted ${pct(r.drift)} (measured ${r.measured}, reference ${r.reference})`,
          )
          .join("; "),
    );
  }
  return lines.join("\n");
}

export function allPass(results: MetricResult[]): boolean {
  return results.every((r) => r.pass);
}
