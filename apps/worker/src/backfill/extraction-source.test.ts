import { describe, expect, it } from "vitest";

import {
  buildQuery,
  mapToArchiveRow,
  topicToAddress,
} from "./extraction-source.js";

// Pure-mapper unit tests for the backfill extraction (no network, no DB). The
// decode path is the shared one, already fixture-tested in the indexer; here we
// verify the log/tx/block → archive-row shaping and the extraction query filter.

const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

// Real Base transferWithAuthorization(v,r,s) calldata to USDC (from the indexer
// decode fixtures, tx 0x7dcdd07c4a5fd13957b7fc471f8b5eba0a88d3281b994534902fd1fc6e67bc34,
// block 48502984) — buyer/seller/amount are the on-chain values.
const PLAIN_INPUT =
  "0xe3ee160e000000000000000000000000725a6871423596fd5a6e3e92f49db97978dd9b590000000000000000000000007dbb4bdcfe614398d1a68ecc219f15280d0959e0000000000000000000000000000000000000000000000000000000000eb06c7d0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000006a52aa8988b5b2942d29af628638b677f2adca95ddc36c3e29038a1843cb8de6a8684de5000000000000000000000000000000000000000000000000000000000000001c2fc22203f0ff3623e7f0ebc9e0b9057e2d63dc66b5a4c9b3ba2a5f8f98de8b6a7f67c33f5b93bf0bc3cbb5e95d49435e6011faffd781271a3fb7045cd5569ee3";

const AUTHORIZER = "0x323ae8934f15f8b75c0231364fb8b4afe870a4f2";
const AUTHORIZER_TOPIC = `0x000000000000000000000000${AUTHORIZER.slice(2)}`;
const NONCE =
  "0x6a52aa8988b5b2942d29af628638b677f2adca95ddc36c3e29038a1843cb8de6";

function log(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    block_number: 48502984,
    log_index: 7,
    transaction_hash: "0xabc",
    topics: [
      "0x98de503528ee59b575ef0c0a2576a82497bfc029a5685b209e9ec333479b10a5",
      AUTHORIZER_TOPIC,
      NONCE,
    ],
    data: "0x",
    ...overrides,
  };
}
const block = { number: 48502984, timestamp: 1_733_000_000 };

describe("topicToAddress", () => {
  it("takes the low 20 bytes of a padded topic", () => {
    expect(topicToAddress(AUTHORIZER_TOPIC)).toBe(AUTHORIZER);
  });
});

describe("mapToArchiveRow", () => {
  it("decodes a direct USDC settlement into a fully-populated archive row", () => {
    const tx = {
      hash: "0xabc",
      from: "0x323AE8934F15F8B75C0231364FB8B4AFE870A4F2",
      to: USDC,
      input: PLAIN_INPUT,
    };
    const row = mapToArchiveRow(log(), tx, block);

    expect(row).not.toBeNull();
    // Every classification-ready field is present (spec: "Archive rows carry
    // classification-ready fields").
    expect(row).toMatchObject({
      id: "eip155:8453:0xabc:7",
      chainId: "eip155:8453",
      txHash: "0xabc",
      logIndex: 7,
      blockNumber: "48502984",
      blockTimestamp: "1733000000",
      txFrom: "0x323ae8934f15f8b75c0231364fb8b4afe870a4f2", // lowercased
      authorizer: AUTHORIZER,
      nonce: NONCE,
      // Lowercased to match Ponder's t.hex() normalization on live rows.
      buyer: "0x725a6871423596fd5a6e3e92f49db97978dd9b59",
      seller: "0x7dbb4bdcfe614398d1a68ecc219f15280d0959e0",
      amount: "246443133",
      decodeSource: "calldata",
      confidence: "confirmed",
    });
  });

  it("falls back to needs_receipt when calldata is not decodable to USDC", () => {
    const tx = {
      hash: "0xabc",
      from: "0xFAC",
      to: "0x6d27486790ce5918f1bc68be3fccc25304d09d31",
      input: "0xcf092995dead",
    };
    const row = mapToArchiveRow(log(), tx, block);

    expect(row).toMatchObject({
      buyer: null,
      seller: null,
      amount: null,
      decodeSource: "needs_receipt",
      confidence: "confirmed", // AuthorizationUsed still corroborates EIP-3009
    });
  });

  it("returns null for a malformed log missing indexed topics", () => {
    const tx = { hash: "0xabc", from: "0xFAC", to: USDC, input: PLAIN_INPUT };
    expect(
      mapToArchiveRow(log({ topics: [log().topics[0]] }), tx, block),
    ).toBeNull();
  });
});

describe("buildQuery", () => {
  it("filters USDC AuthorizationUsed over an inclusive block range", () => {
    const q = buildQuery(100n, 200n);
    expect(q.from_block).toBe(100);
    expect(q.to_block).toBe(201); // HyperSync upper bound is exclusive
    expect(q.logs[0]?.address).toEqual([
      "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
    ]);
    expect(q.logs[0]?.topics).toEqual([
      ["0x98de503528ee59b575ef0c0a2576a82497bfc029a5685b209e9ec333479b10a5"],
    ]);
  });
});
