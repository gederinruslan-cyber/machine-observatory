import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Reference-file access for the reality sensor (reality-sensor spec: "Versioned
// reference figures with provenance"). This module only READS the reference file;
// no code path in the sensor may write it — reference values come from external
// explorers at authoring time and change only via a reviewed edit.

const HERE = dirname(fileURLToPath(import.meta.url));

/** Committed fixture + reference, colocated under apps/worker/fixtures/. */
export const FIXTURE_DIR = join(HERE, "..", "..", "fixtures", "reality-sensor");
export const FIXTURE_PATH = join(FIXTURE_DIR, "golden-range.json");
export const REFERENCE_PATH = join(FIXTURE_DIR, "reference.json");

export const METRIC_KEYS = [
  "settlementCount",
  "usdcSettledVolume",
  "uniqueAgentCount",
] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];

export interface MetricReference {
  /** Expected value, as a decimal string (volume is numeric(78,0) atomic USDC). */
  value: string;
  /** Allowed relative drift, e.g. 0.001 = 0.1%. */
  tolerance: number;
  /** Public-explorer source the value was cross-checked against. */
  source: string;
  /** ISO date the value was captured from the source. */
  capturedAt: string;
}

export interface Reference {
  chainId: string;
  /** Inclusive bounds of the pinned golden range. */
  startBlock: number;
  endBlock: number;
  metrics: Record<MetricKey, MetricReference>;
}

export async function loadReference(): Promise<Reference> {
  const ref = JSON.parse(await readFile(REFERENCE_PATH, "utf8")) as Reference;
  if (
    !ref.chainId ||
    !Number.isInteger(ref.startBlock) ||
    !Number.isInteger(ref.endBlock)
  ) {
    throw new Error(
      `reference file ${REFERENCE_PATH} missing chainId/block bounds`,
    );
  }
  for (const key of METRIC_KEYS) {
    const m = ref.metrics?.[key];
    if (
      !m ||
      !/^\d+$/.test(m.value) ||
      !(m.tolerance >= 0) ||
      !m.source ||
      !m.capturedAt
    ) {
      throw new Error(
        `reference file ${REFERENCE_PATH} metric "${key}" needs value/tolerance/source/capturedAt`,
      );
    }
  }
  return ref;
}
