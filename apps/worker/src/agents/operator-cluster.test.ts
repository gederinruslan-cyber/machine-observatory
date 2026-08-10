import { describe, expect, it } from "vitest";

import { type AgentControlRow, clusterOperators } from "./operator-cluster.js";

// Pure clustering unit tests (operator-clustering spec: edges, transitivity,
// null isolation, determinism, stable ids). No DB, no network.

const row = (
  agentKey: string,
  owner: string | null,
  agentWallet: string | null = null,
): AgentControlRow => ({ agentKey, owner, agentWallet });

const byAgent = (rows: AgentControlRow[]) =>
  Object.fromEntries(clusterOperators(rows).map((a) => [a.agentKey, a]));

describe("clusterOperators", () => {
  it("links agents sharing an owner, case-insensitively", () => {
    const a = byAgent([
      row("k1", "0xAAA"),
      row("k2", "0xaaa"),
      row("k3", "0xbbb"),
    ]);
    expect(a.k1!.operatorId).toBe("0xaaa");
    expect(a.k2!.operatorId).toBe("0xaaa");
    expect(a.k3!.operatorId).toBe("0xbbb");
  });

  it("links agents sharing a current agentWallet", () => {
    const a = byAgent([
      row("k1", "0xbbb", "0xShared"),
      row("k2", "0xccc", "0xshared"),
    ]);
    expect(a.k1!.operatorId).toBe("0xbbb");
    expect(a.k2!.operatorId).toBe("0xbbb"); // min owner across the cluster
  });

  it("closes transitively across edge types", () => {
    // A,B share owner; B,C share wallet; C,D share owner → one cluster of 4.
    const a = byAgent([
      row("kA", "0xddd"),
      row("kB", "0xddd", "0xw1"),
      row("kC", "0xbbb", "0xw1"),
      row("kD", "0xbbb"),
    ]);
    const ids = new Set(Object.values(a).map((x) => x.operatorId));
    expect(ids).toEqual(new Set(["0xbbb"]));
  });

  it("never links through NULL, empty, or zero-address owners/wallets", () => {
    const zero = "0x0000000000000000000000000000000000000000";
    const a = byAgent([
      row("k1", "0xaaa", zero),
      row("k2", "0xbbb", zero),
      row("k3", zero, "0xw1"),
      row("k4", zero, "0xw2"),
    ]);
    // Shared zero wallets/owners create no edges: k1,k2 stay separate; k3,k4
    // keep their (wallet-derived) owner-less isolation.
    expect(a.k1!.operatorId).toBe("0xaaa");
    expect(a.k2!.operatorId).toBe("0xbbb");
    expect(a.k1!.operatorId).not.toBe(a.k2!.operatorId);
  });

  it("emits no assignment for clusters without any owner wallet", () => {
    const assignments = clusterOperators([
      row("k1", null, "0xw1"),
      row("k2", null, "0xw1"),
      row("k3", null, null),
    ]);
    // Ownerless clusters degrade to "not yet clustered" (null operator at the
    // API), never a synthetic id.
    expect(assignments).toEqual([]);
  });

  it("is deterministic regardless of input order", () => {
    const rows = [
      row("k1", "0xccc", "0xw9"),
      row("k2", "0xaaa", "0xw9"),
      row("k3", "0xccc"),
      row("k4", "0xddd", "0xw2"),
    ];
    const forward = clusterOperators(rows);
    const reversed = clusterOperators([...rows].reverse());
    expect(reversed).toEqual(forward);
  });

  it("records edge evidence per agent, sorted", () => {
    const a = byAgent([row("k1", "0xBBB", "0xW1")]);
    expect(a.k1!.edges).toEqual(["owner:0xbbb", "wallet:0xw1"]);
  });

  it("adopts the one owner in a mixed ownerless/owned wallet cluster", () => {
    const a = byAgent([row("k2", null, "0xw1"), row("k1", "0xeee", "0xw1")]);
    expect(a.k1!.operatorId).toBe("0xeee");
    expect(a.k2!.operatorId).toBe("0xeee");
  });
});
