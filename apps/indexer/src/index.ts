import { ponder } from "ponder:registry";
import {
  agentMetadata,
  agents,
  agentTransfers,
  settlements,
} from "ponder:schema";

import { agentKey } from "./agent-identity";
import { decodeSettlementCalldata } from "./decode";

const CHAIN_ID = "eip155:8453";

ponder.on("Usdc:AuthorizationUsed", async ({ event, context }) => {
  const { transaction } = event;

  // Calldata-first decoding (design decision 3): direct transferWithAuthorization
  // calls decode in-process; batched/multicall settlements fall back to the
  // enrichment worker's receipt-completion job. Pure logic lives in decode.ts
  // so it is unit-testable against real Base calldata fixtures.
  const { buyer, seller, amount, decodeSource } = decodeSettlementCalldata(
    transaction.to,
    transaction.input,
  );

  await context.db.insert(settlements).values({
    id: `${CHAIN_ID}:${event.transaction.hash}:${event.log.logIndex}`,
    chainId: CHAIN_ID,
    txHash: event.transaction.hash,
    logIndex: event.log.logIndex,
    blockNumber: event.block.number,
    blockTimestamp: event.block.timestamp,
    txFrom: transaction.from,
    authorizer: event.args.authorizer,
    nonce: event.args.nonce,
    buyer,
    seller,
    amount,
    decodeSource,
    confidence: "confirmed", // AuthorizationUsed IS the EIP-3009 corroboration
  });
});

// --- ERC-8004 Identity Registry -------------------------------------------
// Handlers are deterministic (no HTTP/LLM/clock). Registration-file fetch and
// upgrade alerting live in the enrichment worker / views, not here.

ponder.on("AgentIdentity:Registered", async ({ event, context }) => {
  const registry = event.log.address;
  const id = agentKey(CHAIN_ID, registry, event.args.agentId);
  // The registration mint (Transfer 0x0→owner) may fire before or after this in
  // the same tx — upsert so whichever lands first creates the row.
  await context.db
    .insert(agents)
    .values({
      id,
      chainId: CHAIN_ID,
      registryAddress: registry,
      agentId: event.args.agentId,
      owner: event.args.owner,
      agentUri: event.args.agentURI,
      lastTransferBlock: event.block.number,
      lastTransferLogIndex: event.log.logIndex,
      createdBlock: event.block.number,
      createdTimestamp: event.block.timestamp,
    })
    .onConflictDoUpdate(() => ({
      owner: event.args.owner,
      agentUri: event.args.agentURI,
    }));
});

ponder.on("AgentIdentity:Transfer", async ({ event, context }) => {
  const registry = event.log.address;
  const id = agentKey(CHAIN_ID, registry, event.args.tokenId);

  await context.db.insert(agentTransfers).values({
    id: `${CHAIN_ID}:${event.transaction.hash}:${event.log.logIndex}`,
    agentKey: id,
    chainId: CHAIN_ID,
    registryAddress: registry,
    agentId: event.args.tokenId,
    from: event.args.from,
    to: event.args.to,
    blockNumber: event.block.number,
    logIndex: event.log.logIndex,
    blockTimestamp: event.block.timestamp,
  });

  // Current owner + the latest-transfer ordinal (the agentWallet-clear boundary).
  await context.db
    .insert(agents)
    .values({
      id,
      chainId: CHAIN_ID,
      registryAddress: registry,
      agentId: event.args.tokenId,
      owner: event.args.to,
      agentUri: null,
      lastTransferBlock: event.block.number,
      lastTransferLogIndex: event.log.logIndex,
      createdBlock: event.block.number,
      createdTimestamp: event.block.timestamp,
    })
    .onConflictDoUpdate(() => ({
      owner: event.args.to,
      lastTransferBlock: event.block.number,
      lastTransferLogIndex: event.log.logIndex,
    }));
});

ponder.on("AgentIdentity:MetadataSet", async ({ event, context }) => {
  const registry = event.log.address;
  // metadataKey is the plaintext copy from event data (the indexed topic is only
  // its keccak hash); metadataValue is raw bytes, interpreted per key in views.
  await context.db.insert(agentMetadata).values({
    id: `${CHAIN_ID}:${event.transaction.hash}:${event.log.logIndex}`,
    agentKey: agentKey(CHAIN_ID, registry, event.args.agentId),
    chainId: CHAIN_ID,
    registryAddress: registry,
    agentId: event.args.agentId,
    metadataKey: event.args.metadataKey,
    metadataValue: event.args.metadataValue,
    blockNumber: event.block.number,
    logIndex: event.log.logIndex,
    blockTimestamp: event.block.timestamp,
  });
});

ponder.on("AgentIdentity:URIUpdated", async ({ event, context }) => {
  const registry = event.log.address;
  await context.db
    .update(agents, {
      id: agentKey(CHAIN_ID, registry, event.args.agentId),
    })
    .set({ agentUri: event.args.newURI });
});

ponder.on("AgentIdentity:Upgraded", ({ event }) => {
  // Operator alert (grep-able WARN, like the worker's log-based alerts). The
  // registry ABI may have changed — surface before trusting later decoding.
  console.warn(
    `ALERT AgentIdentity Upgraded implementation=${event.args.implementation} ` +
      `block=${event.block.number} — verify registry ABI`,
  );
});
