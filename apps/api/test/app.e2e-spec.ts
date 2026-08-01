import "reflect-metadata";

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AppModule } from "../src/app.module";
import { DB } from "../src/db/db.module";
import { vAgentStats, vCommerceBreakdown, vStats } from "../src/db/schema";
import { atomicToUsd } from "../src/stats/stats.service";

// One suite, two lanes (quality spec: "API endpoint tests with a mocked and a
// real database lane"):
// - unit: drizzle mocked at the DB provider boundary — controllers, routing,
//   and DTO serialization stay real; no database needed (CI unit lane).
// - integration: `pnpm test:integration` sets TEST_INTEGRATION=1 and the same
//   endpoints run against the real DATABASE_URL; skipped gracefully when the
//   env var is absent.

interface StatsRow {
  x402Payments: number;
  x402Volume: string;
  uniqueBuyers: number;
  uniqueSellers: number;
  uniqueFacilitators: number;
  realCommercePayments: number;
  realCommerceVolume: string;
  indexedSettlements: number;
  decoded: number;
  uniqueSenders: number;
}
interface BreakdownRow {
  commerceClass: string;
  payments: number;
  volume: string;
}
interface AgentStatsRow {
  agentsRegistered: number;
  agentsX402Linked: number;
}

const AGENTS: AgentStatsRow = { agentsRegistered: 128, agentsX402Linked: 47 };

/** Narrow drizzle stub: `select().from(view)` routed by which view is queried. */
function dbStub(
  stats: StatsRow[],
  breakdown: BreakdownRow[],
  agents: AgentStatsRow[],
) {
  return {
    select: () => ({
      from: (table: unknown) =>
        Promise.resolve(
          table === vStats
            ? stats
            : table === vCommerceBreakdown
              ? breakdown
              : table === vAgentStats
                ? agents
                : [],
        ),
    }),
  };
}

function http(app: INestApplication) {
  return request(app.getHttpServer() as App);
}

async function createApp(
  stats: StatsRow[],
  breakdown: BreakdownRow[] = [],
  agents: AgentStatsRow[] = [AGENTS],
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DB)
    .useValue(dbStub(stats, breakdown, agents))
    .compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

const SAMPLE: StatsRow = {
  x402Payments: 1496,
  x402Volume: "61508792",
  uniqueBuyers: 60,
  uniqueSellers: 34,
  uniqueFacilitators: 6,
  realCommercePayments: 1200,
  realCommerceVolume: "40000000",
  indexedSettlements: 1514,
  decoded: 1448,
  uniqueSenders: 36,
};

describe("atomicToUsd", () => {
  it("formats atomic USDC (6 decimals) as a decimal string", () => {
    expect(atomicToUsd("61508792")).toBe("61.508792");
    expect(atomicToUsd("0")).toBe("0.000000");
    expect(atomicToUsd("500")).toBe("0.000500");
  });

  it("handles values beyond JS Number.MAX_SAFE_INTEGER without precision loss", () => {
    // 9_007_199_254_740_993 atomic = 9_007_199_254.740993 USDC (unsafe as a number).
    expect(atomicToUsd("9007199254740993")).toBe("9007199254.740993");
  });
});

describe("API e2e (mocked drizzle provider)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp(
      [SAMPLE],
      [
        { commerceClass: "real", payments: 1200, volume: "40000000" },
        { commerceClass: "unknown", payments: 296, volume: "21508792" },
      ],
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /health returns ok", async () => {
    const res = await http(app).get("/health").expect(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("GET /stats reports classified x402 figures with raw diagnostics", async () => {
    const res = await http(app).get("/stats").expect(200);
    expect(res.body).toEqual({
      x402Payments: 1496,
      x402VolumeUsd: "61.508792",
      uniqueBuyers: 60,
      uniqueSellers: 34,
      uniqueFacilitators: 6,
      realCommercePayments: 1200,
      realCommerceVolumeUsd: "40.000000",
      agentsRegistered: 128,
      agentsX402Linked: 47,
      diagnostics: {
        indexedSettlements: 1514,
        decodedPct: 95.64, // 1448/1514
        uniqueSenders: 36,
      },
    });
  });

  it("GET /stats/commerce returns the commerce-class breakdown", async () => {
    const res = await http(app).get("/stats/commerce").expect(200);
    expect(res.body).toEqual([
      { commerceClass: "real", payments: 1200, volumeUsd: "40.000000" },
      { commerceClass: "unknown", payments: 296, volumeUsd: "21.508792" },
    ]);
  });

  it("GET /stats handles an empty (all-zero) aggregate", async () => {
    const empty = await createApp([], [], []);
    try {
      const res = await http(empty).get("/stats").expect(200);
      expect(res.body).toEqual({
        x402Payments: 0,
        x402VolumeUsd: "0.000000",
        uniqueBuyers: 0,
        uniqueSellers: 0,
        uniqueFacilitators: 0,
        realCommercePayments: 0,
        realCommerceVolumeUsd: "0.000000",
        agentsRegistered: 0,
        agentsX402Linked: 0,
        diagnostics: { indexedSettlements: 0, decodedPct: 0, uniqueSenders: 0 },
      });
    } finally {
      await empty.close();
    }
  });
});

const runIntegration =
  process.env.TEST_INTEGRATION === "1" && !!process.env.DATABASE_URL;

describe.skipIf(!runIntegration)("API e2e (real DATABASE_URL)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /health returns ok", async () => {
    const res = await http(app).get("/health").expect(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("GET /stats reads classified figures from the views schema", async () => {
    const res = await http(app).get("/stats").expect(200);
    const body = res.body as {
      x402Payments: number;
      x402VolumeUsd: string;
      agentsRegistered: number;
      agentsX402Linked: number;
      diagnostics: { indexedSettlements: number; decodedPct: number };
    };
    // Contract assertions, not exact counts — the tables keep growing.
    expect(Number.isInteger(body.x402Payments)).toBe(true);
    expect(body.x402Payments).toBeGreaterThanOrEqual(0);
    expect(body.x402VolumeUsd).toMatch(/^-?\d+\.\d{6}$/);
    expect(body.diagnostics.indexedSettlements).toBeGreaterThan(0);
    expect(body.diagnostics.decodedPct).toBeGreaterThanOrEqual(0);
    expect(body.diagnostics.decodedPct).toBeLessThanOrEqual(100);
    // x402 is a subset of the indexed superset.
    expect(body.x402Payments).toBeLessThanOrEqual(
      body.diagnostics.indexedSettlements,
    );
    // Agent counts present; x402-linked is a subset of registered.
    expect(Number.isInteger(body.agentsRegistered)).toBe(true);
    expect(body.agentsRegistered).toBeGreaterThanOrEqual(0);
    expect(body.agentsX402Linked).toBeGreaterThanOrEqual(0);
    expect(body.agentsX402Linked).toBeLessThanOrEqual(body.agentsRegistered);
  });

  it("GET /stats/commerce returns USDC-formatted class rows", async () => {
    const res = await http(app).get("/stats/commerce").expect(200);
    const body = res.body as { commerceClass: string; volumeUsd: string }[];
    expect(Array.isArray(body)).toBe(true);
    for (const item of body) {
      expect(["real", "speculation", "wash", "unknown"]).toContain(
        item.commerceClass,
      );
      expect(item.volumeUsd).toMatch(/^-?\d+\.\d{6}$/);
    }
  });
});
