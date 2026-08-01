import { type ClassifierConfig, DEFAULT_CONFIG } from "./config.js";

// Pure real-commerce classification: given the x402 settlement set, decide which
// are genuine service payments vs. speculation vs. wash loops. No DB or clock —
// deterministic over its inputs, so it is unit-testable against labeled fixtures
// and re-runnable as a refresh (architecture spec: "Interpretation change").

export type CommerceClass = "real" | "speculation" | "wash";

export interface ClassifierSettlement {
  id: string;
  buyer: string | null;
  seller: string | null;
  amount: string | null; // USDC atomic units
  blockTimestamp: number; // unix seconds
}

const addr = (a: string | null): string => (a ?? "").toLowerCase();

/**
 * Wash: an A→B settlement with a matching reverse B→A settlement within
 * washWindowSeconds — value cycling back to its source, not a real purchase.
 * Both directions are flagged.
 */
function findWash(
  settlements: ClassifierSettlement[],
  windowSeconds: number,
): Set<string> {
  const flagged = new Set<string>();
  // Group settlements by the directed (buyer→seller) edge.
  const byEdge = new Map<string, ClassifierSettlement[]>();
  for (const s of settlements) {
    if (!s.buyer || !s.seller) continue;
    const edge = `${addr(s.buyer)}>${addr(s.seller)}`;
    (byEdge.get(edge) ?? byEdge.set(edge, []).get(edge)!).push(s);
  }

  for (const s of settlements) {
    if (!s.buyer || !s.seller) continue;
    if (addr(s.buyer) === addr(s.seller)) continue; // self-transfer, not a pair
    const reverse = byEdge.get(`${addr(s.seller)}>${addr(s.buyer)}`);
    if (!reverse) continue;
    const hasReverseInWindow = reverse.some(
      (r) => Math.abs(r.blockTimestamp - s.blockTimestamp) <= windowSeconds,
    );
    if (hasReverseInWindow) flagged.add(s.id);
  }
  return flagged;
}

/**
 * Speculation: a pay-to-mint burst — many distinct buyers paying the SAME amount
 * to one seller inside speculationWindowSeconds (the PING frenzy pattern).
 * Grouped by (seller, amount); a group with >= minBuyers distinct buyers is a burst.
 */
function findSpeculation(
  settlements: ClassifierSettlement[],
  windowSeconds: number,
  minBuyers: number,
): Set<string> {
  const flagged = new Set<string>();
  const byGroup = new Map<string, ClassifierSettlement[]>();
  for (const s of settlements) {
    if (!s.seller || !s.buyer || s.amount === null) continue;
    const key = `${addr(s.seller)}|${s.amount}`;
    (byGroup.get(key) ?? byGroup.set(key, []).get(key)!).push(s);
  }

  for (const group of byGroup.values()) {
    const sorted = [...group].sort(
      (a, b) => a.blockTimestamp - b.blockTimestamp,
    );
    // Sliding window over time; count distinct buyers inside it.
    for (let i = 0; i < sorted.length; i++) {
      const windowRows = sorted.filter(
        (s) =>
          s.blockTimestamp >= sorted[i]!.blockTimestamp &&
          s.blockTimestamp <= sorted[i]!.blockTimestamp + windowSeconds,
      );
      const distinctBuyers = new Set(windowRows.map((s) => addr(s.buyer)));
      if (distinctBuyers.size >= minBuyers) {
        for (const s of windowRows) flagged.add(s.id);
      }
    }
  }
  return flagged;
}

/**
 * Classify every settlement. Precedence: wash (clearest manipulation) > speculation
 * > real (the conservative default for anything unflagged).
 */
export function classifySettlements(
  settlements: ClassifierSettlement[],
  config: ClassifierConfig = DEFAULT_CONFIG,
): Map<string, CommerceClass> {
  const wash = findWash(settlements, config.washWindowSeconds);
  const speculation = findSpeculation(
    settlements,
    config.speculationWindowSeconds,
    config.speculationMinBuyers,
  );

  const result = new Map<string, CommerceClass>();
  for (const s of settlements) {
    if (wash.has(s.id)) result.set(s.id, "wash");
    else if (speculation.has(s.id)) result.set(s.id, "speculation");
    else result.set(s.id, "real");
  }
  return result;
}
