// Real-commerce classifier tuning (CLAUDE.md: "Real commerce filter"). All
// windows/thresholds live here so a rule change is a single-file edit + a
// classifier re-run (a refresh, never a re-index). Bump RULE_VERSION whenever
// these change so classified rows record which ruleset produced them.
export const RULE_VERSION = "v1";

export interface ClassifierConfig {
  /** Bidirectional A→B / B→A within this window reads as a wash swap. */
  washWindowSeconds: number;
  /** Pay-to-mint burst: many buyers → one seller at one price within this window. */
  speculationWindowSeconds: number;
  /** Distinct buyers paying an identical amount to one seller to call it a burst. */
  speculationMinBuyers: number;
}

// Conservative v1: favors explainability over recall. Reclassification is cheap,
// so we would rather under-flag (leave as `real`) than over-flag genuine commerce.
export const DEFAULT_CONFIG: ClassifierConfig = {
  washWindowSeconds: 3600,
  speculationWindowSeconds: 3600,
  speculationMinBuyers: 20,
};
