import { CHAIN_IDS, TOPICS, USDC_BASE } from "@observatory/shared";

// One-shot historical backfill configuration (architecture spec: "Historical
// backfill via one-shot extraction"). These constants define the extraction
// filter and the archive/live seam. Not imported by the worker entry point —
// the backfill runs out-of-band via `pnpm --filter @observatory/worker seed:archive`.

/** Base. The backfill is single-chain today; CAIP-2 keeps rows chain-agnostic. */
export const CHAIN_ID = CHAIN_IDS.base;

/** Extraction filter — all traceable to docs/research/x402-onchain-anatomy.md. */
export const USDC_ADDRESS = USDC_BASE;
export const AUTHORIZATION_USED_TOPIC = TOPICS.authorizationUsed;

// The seam. Live indexing (apps/indexer/ponder.config.ts) starts at
// LIVE_START_BLOCK; the archive covers [ARCHIVE_START_BLOCK, ARCHIVE_END_BLOCK].
// ARCHIVE_END_BLOCK sits OVERLAP_BLOCKS past LIVE_START_BLOCK so there is no gap
// at the boundary; views.v_settlements dedups the overlap on settlement identity
// (live wins), so no row is double-counted.
//
// ARCHIVE_START_BLOCK is 0 for safety: the first USDC `AuthorizationUsed` on Base
// is ~Dec 2024 (x402rs, the oldest facilitator), so earlier blocks simply yield
// nothing. A production run can raise this to the USDC deploy block to save scan
// time without changing correctness.
export const ARCHIVE_START_BLOCK = 0n;
export const LIVE_START_BLOCK = 48509900n;
export const OVERLAP_BLOCKS = 5000n;
export const ARCHIVE_END_BLOCK = LIVE_START_BLOCK + OVERLAP_BLOCKS;

/** HyperSync Base endpoint; swappable for SQD Portal without touching callers. */
export const HYPERSYNC_URL =
  process.env.HYPERSYNC_URL ?? "https://base.hypersync.xyz";

/** HyperSync requires an API token (https://docs.envio.dev/docs/HyperSync/api-tokens);
 *  ENVIO_API_TOKEN is Envio's conventional env var name. */
export const HYPERSYNC_TOKEN =
  process.env.ENVIO_API_TOKEN ?? process.env.HYPERSYNC_TOKEN ?? null;

/** Request headers for HyperSync queries — bearer auth when a token is set. */
export function hyperSyncHeaders(): Record<string, string> {
  return {
    "content-type": "application/json",
    ...(HYPERSYNC_TOKEN ? { authorization: `Bearer ${HYPERSYNC_TOKEN}` } : {}),
  };
}
