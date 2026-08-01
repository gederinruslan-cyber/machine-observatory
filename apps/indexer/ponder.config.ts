import { ERC8004_MAINNET } from "@observatory/shared";
import { createConfig } from "ponder";

import { AgentIdentityAbi } from "./abis/AgentIdentity";
import { UsdcAbi } from "./abis/Usdc";

const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

export default createConfig({
  chains: {
    base: {
      id: 8453,
      rpc: process.env.PONDER_RPC_URL_8453!,
    },
  },
  contracts: {
    Usdc: {
      chain: "base",
      abi: UsdcAbi,
      address: USDC_BASE,
      // Recent block for the skeleton proof run; full history arrives via the
      // payments_archive backfill seed (architecture spec: "Historical backfill").
      startBlock: 48509900,
      filter: { event: "AuthorizationUsed", args: {} },
    },
    // ERC-8004 Identity Registry (same CREATE2 address on every mainnet). Index
    // all identity events from its verified Base deployment block (~2026-02-03).
    AgentIdentity: {
      chain: "base",
      abi: AgentIdentityAbi,
      address: ERC8004_MAINNET.identityRegistry,
      startBlock: 41663783,
    },
  },
});
