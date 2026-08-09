import { readFile } from "node:fs/promises";

import {
  type ArchiveRow,
  type ExtractionSource,
  mapToArchiveRow,
  type RawBlock,
  type RawLog,
  type RawTx,
} from "../backfill/extraction-source.js";
import { FIXTURE_PATH } from "./reference.js";

// Offline ExtractionSource over the committed golden-range fixture (reality-sensor
// spec: "Pinned golden-range reality eval"). The fixture holds RAW {block, tx, log}
// triples; decoding happens HERE at eval time via mapToArchiveRow → the shared
// decodeSettlementCalldata — the same code the live indexer and backfill use — so a
// decode regression changes the measured aggregates and trips the sensor.

export interface GoldenEntry {
  block: RawBlock;
  tx: RawTx;
  log: RawLog;
}

export class FixtureSource implements ExtractionSource {
  constructor(private readonly entries: GoldenEntry[]) {}

  // The ExtractionSource contract mandates an async stream; the fixture is
  // already in memory, so this generator is synchronous by design.
  // eslint-disable-next-line @typescript-eslint/require-await
  async *stream(fromBlock: bigint, toBlock: bigint): AsyncIterable<ArchiveRow> {
    for (const { block, tx, log } of this.entries) {
      const n = BigInt(block.number);
      if (n < fromBlock || n > toBlock) continue;
      const row = mapToArchiveRow(log, tx, block);
      if (row) yield row;
    }
  }
}

export async function loadFixture(): Promise<GoldenEntry[]> {
  return JSON.parse(await readFile(FIXTURE_PATH, "utf8")) as GoldenEntry[];
}
