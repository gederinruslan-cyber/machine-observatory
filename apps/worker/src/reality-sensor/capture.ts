import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { HYPERSYNC_URL } from "../backfill/config.js";
import {
  buildQuery,
  normalizeLog,
  type RawBlock,
  type RawLogRaw,
  type RawTx,
} from "../backfill/extraction-source.js";
import { FIXTURE_PATH, loadReference } from "./reference.js";
import type { GoldenEntry } from "./fixture-source.js";

// One-shot authoring-time capture of the reality-sensor golden range (reality-sensor
// spec: "Pinned golden-range reality eval"). Dumps RAW {block, tx, log} triples —
// deliberately NOT decoded rows — so the eval replays the real decode path on every
// run; a pre-decoded fixture would hide decode regressions. Never runs in CI and is
// never imported by the worker entry point:
//   pnpm --filter @observatory/worker reality-sensor:capture
// Range bounds come from the reference file, the single pinned source of truth.

interface HyperSyncResponse {
  data: { blocks?: RawBlock[]; logs?: RawLogRaw[]; transactions?: RawTx[] }[];
  next_block: number;
}

async function captureGoldenRange(): Promise<void> {
  const ref = await loadReference();
  const fromBlock = BigInt(ref.startBlock);
  const toBlock = BigInt(ref.endBlock);
  const entries: GoldenEntry[] = [];

  let cursor = fromBlock;
  while (cursor <= toBlock) {
    const res = await fetch(`${HYPERSYNC_URL}/query`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(buildQuery(cursor, toBlock)),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) {
      throw new Error(`HyperSync query ${cursor} → HTTP ${res.status}`);
    }
    const body = (await res.json()) as HyperSyncResponse;

    for (const batch of body.data) {
      const txByHash = new Map(
        (batch.transactions ?? []).map((t) => [t.hash, t]),
      );
      const blockByNumber = new Map(
        (batch.blocks ?? []).map((b) => [b.number, b]),
      );
      for (const rawLog of batch.logs ?? []) {
        const log = normalizeLog(rawLog);
        const tx = txByHash.get(log.transaction_hash);
        const block = blockByNumber.get(rawLog.block_number);
        if (!tx || !block) continue;
        // buildQuery's to_block is exclusive-adjusted; clamp to the pinned range.
        if (BigInt(block.number) < fromBlock || BigInt(block.number) > toBlock)
          continue;
        entries.push({ block, tx, log });
      }
    }

    if (body.next_block <= Number(cursor)) break;
    cursor = BigInt(body.next_block);
  }

  // Deterministic fixture ordering: (block, log_index).
  entries.sort(
    (a, b) =>
      a.block.number - b.block.number || a.log.log_index - b.log.log_index,
  );

  await mkdir(dirname(FIXTURE_PATH), { recursive: true });
  await writeFile(FIXTURE_PATH, JSON.stringify(entries, null, 1) + "\n");
  console.log(
    `reality-sensor capture: ${entries.length} raw settlements over blocks ` +
      `[${ref.startBlock}, ${ref.endBlock}] → ${FIXTURE_PATH}`,
  );
}

// Executed only when run directly, never on import.
if (import.meta.url === `file://${process.argv[1]}`) {
  captureGoldenRange().catch((err: unknown) => {
    console.error("reality-sensor capture failed", err);
    process.exitCode = 1;
  });
}
