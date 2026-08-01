import { pool } from "../db.js";
import { log } from "../log.js";

// Correctness monitor (architecture spec: "Correctness monitors"). Compares our
// classified x402 count (archive + live, via views.v_x402_payments) against the
// x402scan public total and alerts on >1% divergence. Read-only: SELECTs only,
// never writes chain-fact or archive tables.

export const DIVERGENCE_THRESHOLD = 0.01; // 1%

export interface Divergence {
  divergencePct: number;
  exceeds: boolean;
}

/** Pure divergence math (unit-tested). Relative to the x402scan reference. */
export function evaluateDivergence(
  ourCount: number,
  referenceCount: number,
  threshold: number = DIVERGENCE_THRESHOLD,
): Divergence {
  if (referenceCount === 0) {
    return {
      divergencePct: ourCount === 0 ? 0 : Infinity,
      exceeds: ourCount !== 0,
    };
  }
  const divergencePct = Math.abs(ourCount - referenceCount) / referenceCount;
  return { divergencePct, exceeds: divergencePct > threshold };
}

/** Source of the x402scan public total — pluggable so the job is testable and
 *  the provider/endpoint (a design open question) can change without callers. */
export interface ReferenceSource {
  fetchX402Total(): Promise<number>;
}

const X402SCAN_TOTAL_URL = process.env.X402SCAN_TOTAL_URL;

export const httpReferenceSource: ReferenceSource = {
  async fetchX402Total() {
    if (!X402SCAN_TOTAL_URL) {
      throw new Error(
        "X402SCAN_TOTAL_URL unset — no reference to reconcile against",
      );
    }
    const res = await fetch(X402SCAN_TOTAL_URL, {
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok)
      throw new Error(`x402scan ${X402SCAN_TOTAL_URL} → HTTP ${res.status}`);
    const body = (await res.json()) as { total?: number; count?: number };
    const total = body.total ?? body.count;
    if (typeof total !== "number")
      throw new Error("x402scan response missing numeric total");
    return total;
  },
};

interface OurStats {
  x402_count: string;
  min_block: string | null;
  max_block: string | null;
}

export async function reconcileX402Scan(
  source: ReferenceSource = httpReferenceSource,
): Promise<void> {
  let ours: OurStats;
  try {
    const res = await pool.query<OurStats>(
      `SELECT count(*)::text AS x402_count,
              min(block_number)::text AS min_block,
              max(block_number)::text AS max_block
       FROM views.v_x402_payments
       WHERE is_x402`,
    );
    ours = res.rows[0]!;
  } catch (err) {
    log.warn(
      `x402scan-reconcile: our-count query failed (views.v_x402_payments missing?): ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return;
  }

  let referenceCount: number;
  try {
    referenceCount = await source.fetchX402Total();
  } catch (err) {
    log.warn(
      `x402scan-reconcile: reference fetch failed, skipping: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return;
  }

  const ourCount = Number(ours.x402_count);
  const { divergencePct, exceeds } = evaluateDivergence(
    ourCount,
    referenceCount,
  );
  const pct = (divergencePct * 100).toFixed(2);

  if (exceeds) {
    // Structured operator alert naming the divergent block range to investigate.
    log.warn(
      `x402scan-reconcile: DIVERGENCE ${pct}% (ours=${ourCount}, x402scan=${referenceCount}) ` +
        `over blocks [${ours.min_block ?? "?"}, ${ours.max_block ?? "?"}]`,
    );
  } else {
    log.info(
      `x402scan-reconcile: within ${(DIVERGENCE_THRESHOLD * 100).toFixed(0)}% ` +
        `(ours=${ourCount}, x402scan=${referenceCount}, divergence ${pct}%)`,
    );
  }
}
