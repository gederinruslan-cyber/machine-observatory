import { decodeSettlementCalldata } from "@observatory/shared";

import {
  ARCHIVE_START_BLOCK,
  AUTHORIZATION_USED_TOPIC,
  CHAIN_ID,
  HYPERSYNC_URL,
  hyperSyncHeaders,
  USDC_ADDRESS,
} from "./config.js";

// Historical extraction of USDC `AuthorizationUsed` settlements. Provider-swappable
// via the ExtractionSource interface (HyperSync today; SQD Portal is a drop-in) and
// dependency-light on purpose — a fetch-based HTTP client, not a native/runtime SDK,
// so the archive keeps "no recurring dependency on the extraction provider": nothing
// but this one-shot seed ever touches the provider.

/** A settlement row ready to insert into archive.payments_archive. */
export interface ArchiveRow {
  id: string;
  chainId: string;
  txHash: string;
  logIndex: number;
  blockNumber: string;
  blockTimestamp: string;
  txFrom: string;
  authorizer: string;
  nonce: string;
  buyer: string | null;
  seller: string | null;
  amount: string | null;
  decodeSource: string;
  confidence: string;
}

export interface ExtractionSource {
  /** Yields every AuthorizationUsed settlement in [fromBlock, toBlock]. */
  stream(fromBlock: bigint, toBlock: bigint): AsyncIterable<ArchiveRow>;
}

// --- Pure helpers (unit-tested; no network) -------------------------------

/** Indexed address topics are left-padded to 32 bytes — take the low 20. */
export function topicToAddress(topic: string): `0x${string}` {
  return `0x${topic.slice(-40)}`;
}

export interface RawLog {
  log_index: number;
  transaction_hash: string;
  topics: string[];
  data: string;
}
export interface RawTx {
  hash: string;
  from: string;
  to: string | null;
  input: string;
}
export interface RawBlock {
  number: number;
  timestamp: number;
}

/**
 * Build one archive row from an AuthorizationUsed log + its transaction + block.
 * Decodes via the shared calldata path so archived rows are byte-for-byte
 * consistent with live-indexed rows. Returns null if the log is malformed.
 */
export function mapToArchiveRow(
  log: RawLog,
  tx: RawTx,
  block: RawBlock,
): ArchiveRow | null {
  const authorizerTopic = log.topics[1];
  const nonce = log.topics[2];
  if (!authorizerTopic || !nonce) return null;

  const decoded = decodeSettlementCalldata(
    tx.to as `0x${string}` | null,
    tx.input as `0x${string}`,
  );

  return {
    id: `${CHAIN_ID}:${tx.hash}:${log.log_index}`,
    chainId: CHAIN_ID,
    txHash: tx.hash,
    logIndex: log.log_index,
    blockNumber: BigInt(block.number).toString(),
    blockTimestamp: BigInt(block.timestamp).toString(),
    // Lowercased to match the indexer's facilitator-join convention.
    txFrom: tx.from.toLowerCase(),
    authorizer: topicToAddress(authorizerTopic),
    nonce,
    // Lowercased to match Ponder's t.hex() normalization on live rows — decode
    // returns checksummed addresses, and a casing split across the archive/live
    // seam would double-count buyers/sellers in count(DISTINCT ...) stats.
    buyer: decoded.buyer === null ? null : decoded.buyer.toLowerCase(),
    seller: decoded.seller === null ? null : decoded.seller.toLowerCase(),
    amount: decoded.amount === null ? null : decoded.amount.toString(),
    decodeSource: decoded.decodeSource,
    // AuthorizationUsed IS the EIP-3009 corroboration (same as the live handler).
    confidence: "confirmed",
  };
}

/** HyperSync query body selecting exactly the fields mapToArchiveRow needs. */
export function buildQuery(fromBlock: bigint, toBlock: bigint) {
  return {
    from_block: Number(fromBlock),
    to_block: Number(toBlock) + 1, // HyperSync to_block is exclusive
    logs: [
      {
        address: [USDC_ADDRESS.toLowerCase()],
        topics: [[AUTHORIZATION_USED_TOPIC]],
      },
    ],
    field_selection: {
      block: ["number", "timestamp"],
      log: [
        "block_number",
        "log_index",
        "transaction_hash",
        "topic0",
        "topic1",
        "topic2",
        "data",
      ],
      transaction: ["hash", "from", "to", "input"],
    },
  };
}

// --- HyperSync HTTP source ------------------------------------------------

interface HyperSyncResponse {
  data: { blocks?: RawBlock[]; logs?: RawLogRaw[]; transactions?: RawTx[] }[];
  next_block: number;
  archive_height: number;
}
// HyperSync returns topics as topic0..topic3 fields, not an array — normalize.
export interface RawLogRaw {
  block_number: number;
  log_index: number;
  transaction_hash: string;
  topic0?: string;
  topic1?: string;
  topic2?: string;
  data: string;
}

export function normalizeLog(raw: RawLogRaw): RawLog {
  return {
    log_index: raw.log_index,
    transaction_hash: raw.transaction_hash,
    topics: [raw.topic0, raw.topic1, raw.topic2].filter(
      (t): t is string => typeof t === "string",
    ),
    data: raw.data,
  };
}

export class HyperSyncSource implements ExtractionSource {
  constructor(private readonly url: string = HYPERSYNC_URL) {}

  async *stream(fromBlock: bigint, toBlock: bigint): AsyncIterable<ArchiveRow> {
    let cursor = fromBlock;
    while (cursor <= toBlock) {
      const res = await fetch(`${this.url}/query`, {
        method: "POST",
        headers: hyperSyncHeaders(),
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
          const row = mapToArchiveRow(log, tx, block);
          if (row) yield row;
        }
      }

      // Provider advances the cursor; stop when it stalls or passes the range.
      if (body.next_block <= Number(cursor)) break;
      cursor = BigInt(body.next_block);
    }
  }
}

export { ARCHIVE_START_BLOCK };
