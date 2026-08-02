// Observation generator thresholds (feed spec: "thresholds SHALL be defined in a
// single configuration module"). Tuning the feed never touches rule logic. USDC
// amounts are atomic units (6 decimals), consistent with the rest of the pipeline;
// bump these against live numbers once the operational backfills have run.

/** Registered-agent count step at which a register-milestone observation fires. */
export const MILESTONE_STEP = 10_000;

/** A single x402 settlement at or above this USDC atomic amount is a "whale". */
export const WHALE_ATOMIC = 50_000_000n; // $50.00

/** Cumulative excluded (wash + speculation) volume step for anomaly milestones. */
export const EXCLUDED_STEP_ATOMIC = 1_000_000_000n; // $1,000.00

/** An agent first seen with x402 earnings at or above this is a top-earner. */
export const TOP_EARNER_ATOMIC = 50_000_000n; // $50.00

/** Cap on whale / top-earner rows examined per run (newest first) — bounded work. */
export const SCAN_LIMIT = 200;

/** Observation kinds — also the API `?kind=` filter values and the page chips. */
export const KINDS = [
  "registration",
  "newcomer",
  "earnings",
  "anomaly",
] as const;
export type ObservationKind = (typeof KINDS)[number];

/** Timeline node colour. */
export type ObservationSeverity = "hi" | "pos" | "note";
