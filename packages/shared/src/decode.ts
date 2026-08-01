// Pure calldata decoding shared by the indexer (live settlements) and the worker
// backfill (archived settlements) so both decode identically — the "agrees with
// reality" bar depends on archive and live rows never drifting apart. No Ponder
// imports (quality spec: decoding is a pure, fixture-tested unit); the indexer
// re-exports this from apps/indexer/src/decode.ts to keep that path stable.
import { decodeFunctionData } from "viem";

/** Native Circle USDC on Base, lowercased for comparison against tx.to. */
export const USDC_BASE_LOWER = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";

// The two transferWithAuthorization variants x402 settles through (EIP-3009):
// (…v,r,s) selector 0xe3ee160e and (…bytes signature) selector 0xcf092995.
// Fixed by EIP-3009; see docs/research/x402-onchain-anatomy.md.
const TRANSFER_WITH_AUTHORIZATION_ABI = [
  {
    type: "function",
    name: "transferWithAuthorization",
    stateMutability: "nonpayable",
    inputs: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "value", type: "uint256" },
      { name: "validAfter", type: "uint256" },
      { name: "validBefore", type: "uint256" },
      { name: "nonce", type: "bytes32" },
      { name: "v", type: "uint8" },
      { name: "r", type: "bytes32" },
      { name: "s", type: "bytes32" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "transferWithAuthorization",
    stateMutability: "nonpayable",
    inputs: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "value", type: "uint256" },
      { name: "validAfter", type: "uint256" },
      { name: "validBefore", type: "uint256" },
      { name: "nonce", type: "bytes32" },
      { name: "signature", type: "bytes" },
    ],
    outputs: [],
  },
] as const;

/** transferWithAuthorization selectors: (…v,r,s) and (…bytes signature). */
const SELECTORS = new Set(["0xe3ee160e", "0xcf092995"]);

export interface DecodedSettlement {
  buyer: `0x${string}` | null;
  seller: `0x${string}` | null;
  amount: bigint | null;
  decodeSource: "calldata" | "needs_receipt";
}

const NEEDS_RECEIPT: DecodedSettlement = {
  buyer: null,
  seller: null,
  amount: null,
  decodeSource: "needs_receipt",
};

/**
 * Calldata-first decoding (architecture design decision 3): direct
 * transferWithAuthorization calls to USDC decode in-process; anything else
 * (multicall, batching, proxied settlements) returns `needs_receipt` and is
 * completed asynchronously by the enrichment worker via the tx receipt.
 *
 * Note: viem tolerates trailing bytes after the ABI-encoded args — CDP
 * facilitators append a CBOR marker (e.g. {"w":"cdp_facil1"}) to their
 * calldata, and those transactions still decode on the happy path.
 */
export function decodeSettlementCalldata(
  to: `0x${string}` | null | undefined,
  input: `0x${string}`,
): DecodedSettlement {
  const selector = input.slice(0, 10);
  if (to?.toLowerCase() !== USDC_BASE_LOWER || !SELECTORS.has(selector)) {
    return NEEDS_RECEIPT;
  }
  try {
    const { args } = decodeFunctionData({
      abi: TRANSFER_WITH_AUTHORIZATION_ABI,
      data: input,
    });
    return {
      buyer: args[0],
      seller: args[1],
      amount: args[2],
      decodeSource: "calldata",
    };
  } catch {
    // Non-standard encoding — leave for receipt completion.
    return NEEDS_RECEIPT;
  }
}
