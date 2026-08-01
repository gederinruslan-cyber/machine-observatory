import { describe, expect, it } from "vitest";

import {
  AGENT_WALLET_KEY,
  agentKey,
  parseAgentWalletValue,
} from "./agent-identity";

// Pure ERC-8004 identity helper tests. Note: a live Base `MetadataSet(agentWallet)`
// log fixture was not obtainable at authoring time — ERC-8004 identity activity on
// Base is sparse (0 Registered in the first ~300k blocks after the registry's
// deploy) and public RPCs cap `eth_getLogs` archive range. So parseAgentWalletValue
// is written to be robust to BOTH plausible value encodings (32-byte ABI-padded and
// 20-byte raw) and both are asserted here; validation against real logs is deferred
// to the operational sync (see the change's task 2.4 / verification notes).

const ADDR = "0x2b4ee3387008e5ff1a9996fc8b48d2fd61389037";

describe("agentKey", () => {
  it("keys by (chain, registry, agentId) with a lowercased registry", () => {
    expect(
      agentKey(
        "eip155:8453",
        "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
        42n,
      ),
    ).toBe("eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:42");
  });
});

describe("parseAgentWalletValue", () => {
  it("extracts the address from a 32-byte ABI-padded value", () => {
    const padded = `0x000000000000000000000000${ADDR.slice(2)}`;
    expect(parseAgentWalletValue(padded)).toBe(ADDR);
  });

  it("extracts the address from a 20-byte raw value", () => {
    expect(parseAgentWalletValue(ADDR)).toBe(ADDR);
  });

  it("lowercases a mixed-case value", () => {
    expect(parseAgentWalletValue(ADDR.toUpperCase().replace("0X", "0x"))).toBe(
      ADDR,
    );
  });

  it("returns null for a value shorter than 20 bytes", () => {
    expect(parseAgentWalletValue("0xdeadbeef")).toBeNull();
    expect(parseAgentWalletValue("0x")).toBeNull();
  });
});

describe("AGENT_WALLET_KEY", () => {
  it("is the reserved receive-address metadata key", () => {
    expect(AGENT_WALLET_KEY).toBe("agentWallet");
  });
});
