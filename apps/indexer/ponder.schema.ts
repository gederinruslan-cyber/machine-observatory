import { onchainTable } from "ponder";

// Chain facts only (architecture spec: "Two schema domains"). Interpretations
// (is_x402, agent linkage, commerce_class) are joins/views — never columns here.
export const settlements = onchainTable("settlements", (t) => ({
  /** `${chainId}:${txHash}:${logIndex}` */
  id: t.text().primaryKey(),
  /** CAIP-2, e.g. eip155:8453 */
  chainId: t.text().notNull(),
  txHash: t.hex().notNull(),
  logIndex: t.integer().notNull(),
  blockNumber: t.bigint().notNull(),
  blockTimestamp: t.bigint().notNull(),
  /** Transaction sender — facilitator attribution key (superset indexing). */
  txFrom: t.hex().notNull(),
  /** EIP-3009 authorizer (== buyer for direct settlements). */
  authorizer: t.hex().notNull(),
  nonce: t.hex().notNull(),
  /** Decoded from calldata when possible; completed via receipt otherwise. */
  buyer: t.hex(),
  seller: t.hex(),
  /** USDC atomic units (6 decimals). */
  amount: t.bigint(),
  /** 'calldata' | 'needs_receipt' | 'receipt' */
  decodeSource: t.text().notNull(),
  /** 'confirmed' (EIP-3009 corroborated) | 'probable' */
  confidence: t.text().notNull(),
}));

// ERC-8004 agent identities (chain facts). Current owner/URI are first-class
// ERC-721 state (mutated by Transfer/URIUpdated); the agentWallet metadata key
// and the identity↔payments join are interpretations derived in views — never
// columns here (architecture spec: "Two schema domains").
export const agents = onchainTable("agents", (t) => ({
  /** `${chainId}:${registryAddress}:${agentId}` */
  id: t.text().primaryKey(),
  /** CAIP-2, e.g. eip155:8453 */
  chainId: t.text().notNull(),
  registryAddress: t.hex().notNull(),
  agentId: t.bigint().notNull(),
  /** Current ERC-721 owner. */
  owner: t.hex().notNull(),
  /** Current tokenURI (agentURI → registration file). */
  agentUri: t.text(),
  /** Ordinal of the latest ownership Transfer — the agentWallet-clear boundary. */
  lastTransferBlock: t.bigint().notNull(),
  lastTransferLogIndex: t.integer().notNull(),
  createdBlock: t.bigint().notNull(),
  createdTimestamp: t.bigint().notNull(),
}));

// Append-only metadata log (MetadataSet). Current agentWallet is derived from
// the latest agentWallet row per agent, gated by lastTransfer ordinal.
export const agentMetadata = onchainTable("agent_metadata", (t) => ({
  /** `${chainId}:${txHash}:${logIndex}` */
  id: t.text().primaryKey(),
  /** FK to agents.id */
  agentKey: t.text().notNull(),
  chainId: t.text().notNull(),
  registryAddress: t.hex().notNull(),
  agentId: t.bigint().notNull(),
  /** Plaintext key, decoded from event data (not the keccak-hashed topic). */
  metadataKey: t.text().notNull(),
  /** Raw value bytes; interpreted per key (e.g. agentWallet → address) in views. */
  metadataValue: t.hex().notNull(),
  blockNumber: t.bigint().notNull(),
  logIndex: t.integer().notNull(),
  blockTimestamp: t.bigint().notNull(),
}));

// Append-only ERC-721 ownership log (Transfer), including the registration mint.
export const agentTransfers = onchainTable("agent_transfers", (t) => ({
  /** `${chainId}:${txHash}:${logIndex}` */
  id: t.text().primaryKey(),
  /** FK to agents.id */
  agentKey: t.text().notNull(),
  chainId: t.text().notNull(),
  registryAddress: t.hex().notNull(),
  agentId: t.bigint().notNull(),
  from: t.hex().notNull(),
  to: t.hex().notNull(),
  blockNumber: t.bigint().notNull(),
  logIndex: t.integer().notNull(),
  blockTimestamp: t.bigint().notNull(),
}));
