// Pure ERC-8004 identity helpers (no `ponder:*` imports, unit-testable). Keeps
// the handler thin and lets the agentWallet value encoding be tested against a
// real Base MetadataSet log fixture — the "agrees with reality" bar.

/** Reserved metadata key: "the address where the agent receives payments". */
export const AGENT_WALLET_KEY = "agentWallet";

/** Canonical agent identity key: (chain, registry, agentId). Registry lowercased. */
export function agentKey(
  chainId: string,
  registryAddress: string,
  agentId: bigint,
): string {
  return `${chainId}:${registryAddress.toLowerCase()}:${agentId}`;
}

/**
 * Extract the address from an `agentWallet` metadata value. The value is stored
 * as raw bytes; whether it is 32-byte ABI-padded or 20-byte raw, the address is
 * the low 20 bytes — the last 40 hex chars. Returns a lowercased 0x address, or
 * null if the value has no 20-byte tail.
 *
 * This is the tested canonical form of the extraction that the SQL view
 * `views.v_current_agent_wallet` (migration 008) performs with `right(...,40)`;
 * keep the two in sync.
 */
export function parseAgentWalletValue(value: string): `0x${string}` | null {
  const hex = value.startsWith("0x") ? value.slice(2) : value;
  if (hex.length < 40) return null;
  return `0x${hex.slice(-40).toLowerCase()}`;
}
