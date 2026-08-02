import { describe, expect, it } from "vitest";

import {
  excludedVolumeMilestones,
  facilitatorRotation,
  registerMilestones,
  runRules,
  topEarners,
  usd,
  whaleSettlements,
  type RuleInput,
} from "./rules.js";

const NOW = new Date("2026-08-02T03:14:00Z");

function input(overrides: Partial<RuleInput>): RuleInput {
  return {
    now: NOW,
    agentsRegistered: 0,
    excludedVolumeAtomic: 0n,
    whales: [],
    facilitators: [],
    topEarners: [],
    ...overrides,
  };
}

describe("usd", () => {
  it("formats atomic USDC (6 decimals) with thousands separators", () => {
    expect(usd(50_000_000n)).toBe("$50.00");
    expect(usd(4_210_000_000n)).toBe("$4,210.00");
    expect(usd(12_493n)).toBe("$0.01"); // truncates to cents
    expect(usd(0n)).toBe("$0.00");
  });
});

describe("registerMilestones", () => {
  it("emits one observation per 10k boundary reached", () => {
    const obs = registerMilestones(input({ agentsRegistered: 60_221 }));
    expect(obs).toHaveLength(6);
    expect(obs.map((o) => o.dedupKey)).toEqual([
      "register-milestone:10000",
      "register-milestone:20000",
      "register-milestone:30000",
      "register-milestone:40000",
      "register-milestone:50000",
      "register-milestone:60000",
    ]);
    expect(obs[5]?.title).toContain("60,000");
    expect(obs[0]?.kind).toBe("registration");
  });

  it("emits nothing below the first boundary", () => {
    expect(registerMilestones(input({ agentsRegistered: 9_999 }))).toHaveLength(
      0,
    );
  });

  it("fires exactly at the boundary and is stable across the same input", () => {
    const a = registerMilestones(input({ agentsRegistered: 10_000 }));
    const b = registerMilestones(input({ agentsRegistered: 10_000 }));
    expect(a).toHaveLength(1);
    expect(a).toEqual(b);
  });
});

describe("whaleSettlements", () => {
  const whale = {
    settlementId: "s1",
    amountAtomic: 75_000_000n,
    blockTimestamp: 1_783_801_947,
    sellerAgentId: "1",
    sellerName: "ClawNews",
  };

  it("emits for settlements at or above the threshold, dated by block time", () => {
    const obs = whaleSettlements(input({ whales: [whale] }));
    expect(obs).toHaveLength(1);
    expect(obs[0]?.dedupKey).toBe("whale:s1");
    expect(obs[0]?.occurredAt).toEqual(new Date(1_783_801_947 * 1000));
    expect(obs[0]?.title).toContain("$75.00");
    expect(obs[0]?.refs).toMatchObject({ settlementId: "s1", agentId: "1" });
  });

  it("skips settlements below the threshold", () => {
    const small = { ...whale, settlementId: "s2", amountAtomic: 49_999_999n };
    expect(whaleSettlements(input({ whales: [small] }))).toHaveLength(0);
  });

  it("falls back to a generic subject when the seller is unlinked", () => {
    const anon = { ...whale, sellerName: null, sellerAgentId: null };
    expect(whaleSettlements(input({ whales: [anon] }))[0]?.body).toContain(
      "An agent",
    );
  });
});

describe("excludedVolumeMilestones", () => {
  it("emits one anomaly per $1,000 of excluded volume reached", () => {
    const obs = excludedVolumeMilestones(
      input({ excludedVolumeAtomic: 4_210_000_000n }),
    );
    expect(obs.map((o) => o.dedupKey)).toEqual([
      "wash-excluded:1000000000",
      "wash-excluded:2000000000",
      "wash-excluded:3000000000",
      "wash-excluded:4000000000",
    ]);
    expect(obs[0]?.kind).toBe("anomaly");
    expect(obs[0]?.severity).toBe("hi");
  });

  it("emits nothing below the first step", () => {
    expect(
      excludedVolumeMilestones(input({ excludedVolumeAtomic: 999_999_999n })),
    ).toHaveLength(0);
  });
});

describe("facilitatorRotation", () => {
  it("emits one observation per facilitator with counts", () => {
    const obs = facilitatorRotation(
      input({
        facilitators: [
          {
            facilitatorId: "cdp",
            facilitatorName: "Coinbase",
            walletCount: 3,
            settlementCount: 1_204,
            firstDate: new Date("2026-01-15T00:00:00Z"),
          },
        ],
      }),
    );
    expect(obs).toHaveLength(1);
    expect(obs[0]?.dedupKey).toBe("facilitator:cdp");
    expect(obs[0]?.occurredAt).toEqual(new Date("2026-01-15T00:00:00Z"));
    expect(obs[0]?.title).toContain("1,204");
    expect(obs[0]?.refs).toMatchObject({ wallets: 3, settlements: 1_204 });
  });

  it("dates by now when the facilitator has no first date", () => {
    const obs = facilitatorRotation(
      input({
        facilitators: [
          {
            facilitatorId: "x",
            facilitatorName: "X",
            walletCount: 1,
            settlementCount: 5,
            firstDate: null,
          },
        ],
      }),
    );
    expect(obs[0]?.occurredAt).toEqual(NOW);
  });

  it("skips facilitators that classify no settlements", () => {
    const obs = facilitatorRotation(
      input({
        facilitators: [
          {
            facilitatorId: "idle",
            facilitatorName: "Idle",
            walletCount: 1,
            settlementCount: 0,
            firstDate: null,
          },
        ],
      }),
    );
    expect(obs).toHaveLength(0);
  });
});

describe("topEarners", () => {
  const earner = {
    agentKey: "k1",
    agentId: "1",
    name: "ClawNews",
    earningAtomic: 128_450_000n,
    earningCount: 41,
  };

  it("emits for agents at or above the earnings threshold", () => {
    const obs = topEarners(input({ topEarners: [earner] }));
    expect(obs).toHaveLength(1);
    expect(obs[0]?.dedupKey).toBe("top-earner:k1");
    expect(obs[0]?.kind).toBe("newcomer");
    expect(obs[0]?.title).toContain("ClawNews");
    expect(obs[0]?.refs).toMatchObject({ agentId: "1", settlements: 41 });
  });

  it("skips agents below the threshold and names unlinked agents by id", () => {
    const below = { ...earner, agentKey: "k2", earningAtomic: 1_000_000n };
    expect(topEarners(input({ topEarners: [below] }))).toHaveLength(0);
    const noName = { ...earner, agentKey: "k3", name: null };
    expect(topEarners(input({ topEarners: [noName] }))[0]?.title).toContain(
      "Agent 1",
    );
  });
});

describe("runRules", () => {
  it("composes every rule over one snapshot", () => {
    const obs = runRules(
      input({
        agentsRegistered: 20_000,
        excludedVolumeAtomic: 1_000_000_000n,
        whales: [
          {
            settlementId: "s1",
            amountAtomic: 60_000_000n,
            blockTimestamp: 1_783_801_947,
            sellerAgentId: null,
            sellerName: null,
          },
        ],
        topEarners: [
          {
            agentKey: "k1",
            agentId: "1",
            name: "ClawNews",
            earningAtomic: 128_450_000n,
            earningCount: 41,
          },
        ],
      }),
    );
    // 2 register milestones + 1 whale + 1 excluded + 1 top-earner = 5.
    expect(obs).toHaveLength(5);
    // Dedup keys are unique across the whole set.
    const keys = obs.map((o) => o.dedupKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("is deterministic — same input yields identical observations", () => {
    const i = input({ agentsRegistered: 30_000 });
    expect(runRules(i)).toEqual(runRules(i));
  });
});
