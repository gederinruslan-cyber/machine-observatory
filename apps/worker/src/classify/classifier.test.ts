import { describe, expect, it } from "vitest";

import {
  classifySettlements,
  type ClassifierSettlement,
} from "./classifier.js";
import { DEFAULT_CONFIG } from "./config.js";

// Pure classifier fixtures (no DB): a labeled pay-to-mint burst, a wash loop, and
// ordinary commerce, asserting each class and the conservative `real` default.

function s(
  id: string,
  buyer: string,
  seller: string,
  amount: string,
  ts: number,
): ClassifierSettlement {
  return { id, buyer, seller, amount, blockTimestamp: ts };
}

describe("classifySettlements", () => {
  it("defaults ordinary, unrelated payments to real", () => {
    const settlements = [
      s("1", "0xaa", "0xseller1", "1000", 100),
      s("2", "0xbb", "0xseller2", "2500", 200),
      s("3", "0xcc", "0xseller3", "9999", 300),
    ];
    const out = classifySettlements(settlements);
    expect([...out.values()]).toEqual(["real", "real", "real"]);
  });

  it("flags a pay-to-mint burst (many buyers, one seller, one price) as speculation", () => {
    // PING pattern: 25 distinct buyers each pay 500 to one seller within an hour.
    const burst: ClassifierSettlement[] = Array.from({ length: 25 }, (_, i) =>
      s(`p${i}`, `0xbuyer${i}`, "0xping", "500", 1000 + i * 60),
    );
    // A genuine unrelated payment in the same set stays real.
    burst.push(s("real1", "0xzz", "0xshop", "777", 5000));

    const out = classifySettlements(burst);
    expect(out.get("p0")).toBe("speculation");
    expect(out.get("p24")).toBe("speculation");
    expect(out.get("real1")).toBe("real");
  });

  it("does NOT flag a small group below the buyer threshold", () => {
    const few: ClassifierSettlement[] = Array.from({ length: 5 }, (_, i) =>
      s(`f${i}`, `0xbuyer${i}`, "0xseller", "500", 1000 + i * 60),
    );
    const out = classifySettlements(few);
    expect([...out.values()].every((c) => c === "real")).toBe(true);
  });

  it("flags a bidirectional wash loop within the window", () => {
    const settlements = [
      s("a", "0xA", "0xB", "1000", 100),
      s("b", "0xB", "0xA", "1000", 200), // reverse within 1h → wash
    ];
    const out = classifySettlements(settlements);
    expect(out.get("a")).toBe("wash");
    expect(out.get("b")).toBe("wash");
  });

  it("does NOT flag a reverse payment outside the wash window as wash", () => {
    const settlements = [
      s("a", "0xA", "0xB", "1000", 100),
      s("b", "0xB", "0xA", "1000", 100 + DEFAULT_CONFIG.washWindowSeconds + 1),
    ];
    const out = classifySettlements(settlements);
    expect(out.get("a")).toBe("real");
    expect(out.get("b")).toBe("real");
  });

  it("gives wash precedence over speculation", () => {
    // A burst that is also bidirectional: wash should win.
    const settlements: ClassifierSettlement[] = Array.from(
      { length: 25 },
      (_, i) => s(`p${i}`, `0xbuyer${i}`, "0xping", "500", 1000 + i * 60),
    );
    // Make 0xping pay 0xbuyer0 back at the same price within the window.
    settlements.push(s("rev", "0xping", "0xbuyer0", "500", 1100));
    const out = classifySettlements(settlements);
    // p0 is in the burst AND has a reverse edge with 0xping → wash wins.
    expect(out.get("p0")).toBe("wash");
  });
});
