import "reflect-metadata";

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AppModule } from "../src/app.module";
import { DB } from "../src/db/db.module";
import {
  mvAgentLivenessBreakdown,
  mvAgentStats,
  mvCommerceBreakdown,
  mvOperatorStats,
  mvStats,
  vAgentActivity,
  vAgentList,
  vAgentLiveness,
  vAgentOperator,
  vAgentPayments,
  vAgentRegistration,
  vAgents,
  vFeed,
} from "../src/db/schema";
import { atomicToUsd } from "../src/usd";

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
  refreshedAt?: Date;
}
interface BreakdownRow {
  commerceClass: string;
  payments: number;
  volume: string;
}
interface AgentStatsRow {
  agentsRegistered: number;
  agentsX402Linked: number;
  refreshedAt?: Date;
}

const AGENTS: AgentStatsRow = {
  agentsRegistered: 128,
  agentsX402Linked: 47,
  refreshedAt: new Date("2026-08-10T07:30:00Z"),
};

// Routes a drizzle view to its stub rows. Keys are the imported view objects.
interface Routes {
  stats?: StatsRow[];
  breakdown?: BreakdownRow[];
  agentStats?: AgentStatsRow[];
  agentList?: unknown[];
  agent?: unknown[];
  agentReg?: unknown[];
  agentActivity?: unknown[];
  agentPayments?: unknown[];
  agentLiveness?: unknown[];
  livenessBreakdown?: unknown[];
  agentOperator?: unknown[];
  operatorStats?: unknown[];
  feed?: unknown[];
}

/** A thenable that is also chainable: the agents service calls
 *  `.orderBy().limit().offset()` / `.where()` / `.leftJoin()`, which are
 *  no-ops here, and the result resolves to the routed rows when awaited. */
function query(rows: unknown[]) {
  const q: Record<string, unknown> = {
    orderBy: () => q,
    limit: () => q,
    offset: () => q,
    where: () => q,
    leftJoin: () => q,
    then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
      Promise.resolve(rows).then(res, rej),
  };
  return q;
}

function dbStub(r: Routes) {
  // The list query selects {list, tier, clusterSize} over leftJoins; flat stub
  // rows carry optional `tier`/`clusterSize` that the wrap lifts into shape.
  const listRows = (r.agentList ?? []).map((row) => ({
    list: row,
    tier: (row as { tier?: string | null }).tier ?? null,
    clusterSize: (row as { clusterSize?: number | null }).clusterSize ?? null,
  }));
  const map = new Map<unknown, unknown[]>([
    [mvStats, r.stats ?? []],
    [mvCommerceBreakdown, r.breakdown ?? []],
    [mvAgentStats, r.agentStats ?? []],
    [vAgentList, listRows],
    [vAgents, r.agent ?? []],
    [vAgentRegistration, r.agentReg ?? []],
    [vAgentActivity, r.agentActivity ?? []],
    [vAgentPayments, r.agentPayments ?? []],
    [vAgentLiveness, r.agentLiveness ?? []],
    [mvAgentLivenessBreakdown, r.livenessBreakdown ?? []],
    [vAgentOperator, r.agentOperator ?? []],
    [mvOperatorStats, r.operatorStats ?? []],
    [vFeed, r.feed ?? []],
  ]);
  return {
    select: () => ({ from: (table: unknown) => query(map.get(table) ?? []) }),
  };
}

function http(app: INestApplication) {
  return request(app.getHttpServer() as App);
}

async function createApp(r: Routes): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DB)
    .useValue(dbStub(r))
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
  refreshedAt: new Date("2026-08-10T07:00:00Z"),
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
    app = await createApp({
      stats: [SAMPLE],
      breakdown: [
        { commerceClass: "real", payments: 1200, volume: "40000000" },
        { commerceClass: "unknown", payments: 296, volume: "21508792" },
      ],
      agentStats: [AGENTS],
      livenessBreakdown: [
        {
          earning: 12,
          reachable: 30,
          registeredOnly: 50,
          inert: 36,
          total: 128,
        },
      ],
      operatorStats: [
        {
          uniqueOperators: 40,
          largestCluster: 20,
          multiAgentOperators: 9,
          agentsInTop10Clusters: 70,
          clusteredAgents: 128,
        },
      ],
    });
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
      refreshedAt: "2026-08-10T07:30:00.000Z", // freshest cache wins
      x402Payments: 1496,
      x402VolumeUsd: "61.508792",
      uniqueBuyers: 60,
      uniqueSellers: 34,
      uniqueFacilitators: 6,
      realCommercePayments: 1200,
      realCommerceVolumeUsd: "40.000000",
      agentsRegistered: 128,
      agentsX402Linked: 47,
      agentLiveness: {
        earning: 12,
        reachable: 30,
        registeredOnly: 50,
        inert: 36,
        total: 128,
      },
      operatorConcentration: {
        uniqueOperators: 40,
        largestCluster: 20,
        multiAgentOperators: 9,
        agentsInTop10Clusters: 70,
        clusteredAgents: 128,
      },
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
    const empty = await createApp({});
    try {
      const res = await http(empty).get("/stats").expect(200);
      expect(res.body).toEqual({
        refreshedAt: null,
        x402Payments: 0,
        x402VolumeUsd: "0.000000",
        uniqueBuyers: 0,
        uniqueSellers: 0,
        uniqueFacilitators: 0,
        realCommercePayments: 0,
        realCommerceVolumeUsd: "0.000000",
        agentsRegistered: 0,
        agentsX402Linked: 0,
        agentLiveness: {
          earning: 0,
          reachable: 0,
          registeredOnly: 0,
          inert: 0,
          total: 0,
        },
        operatorConcentration: {
          uniqueOperators: 0,
          largestCluster: 0,
          multiAgentOperators: 0,
          agentsInTop10Clusters: 0,
          clusteredAgents: 0,
        },
        diagnostics: { indexedSettlements: 0, decodedPct: 0, uniqueSenders: 0 },
      });
    } finally {
      await empty.close();
    }
  });
});

describe("Agents API e2e (mocked drizzle provider)", () => {
  it("GET /agents returns a list with USDC-formatted earnings and applied meta", async () => {
    const app = await createApp({
      agentList: [
        {
          agentId: "1",
          name: "ClawNews",
          agentWallet: "0xabc",
          active: true,
          tier: "earning",
          clusterSize: 3,
          earningCount: 3,
          earningVolume: "12500000",
        },
      ],
    });
    try {
      const res = await http(app).get("/agents").expect(200);
      expect(res.body).toEqual({
        agents: [
          {
            agentId: "1",
            name: "ClawNews",
            agentWallet: "0xabc",
            active: true,
            livenessTier: "earning",
            clusterSize: 3,
            earningCount: 3,
            earningVolumeUsd: "12.500000",
          },
        ],
        limit: 50,
        offset: 0,
        sort: "earnings",
        tier: null,
        operator: null,
      });
    } finally {
      await app.close();
    }
  });

  it("GET /agents echoes an applied tier filter and rejects unknown tiers", async () => {
    const app = await createApp({ agentList: [] });
    try {
      const res = await http(app).get("/agents?tier=inert").expect(200);
      expect((res.body as { tier: string }).tier).toBe("inert");
      await http(app).get("/agents?tier=zombie").expect(400);
    } finally {
      await app.close();
    }
  });

  it("GET /agents lowercases and echoes an applied operator filter", async () => {
    const app = await createApp({ agentList: [] });
    try {
      const res = await http(app).get("/agents?operator=0xAbC").expect(200);
      expect((res.body as { operator: string }).operator).toBe("0xabc");
    } finally {
      await app.close();
    }
  });

  it("GET /agents clamps limit to the maximum", async () => {
    const app = await createApp({ agentList: [] });
    try {
      const res = await http(app)
        .get("/agents?limit=500&sort=recent")
        .expect(200);
      const body = res.body as { limit: number; sort: string };
      expect(body.limit).toBe(100);
      expect(body.sort).toBe("recent");
    } finally {
      await app.close();
    }
  });

  it("GET /agents/:id returns a populated profile", async () => {
    const app = await createApp({
      agent: [
        {
          agentKey: "k1",
          chainId: "eip155:8453",
          registryAddress: "0xreg",
          agentId: "1",
          owner: "0xowner",
          agentUri: "data:application/json,{}",
          agentWallet: "0xwallet",
        },
      ],
      agentReg: [
        {
          agentKey: "k1",
          name: "ClawNews",
          description: "Hacker News for AI agents",
          image: "https://img",
          services: [{ name: "web", endpoint: "https://clawnews.io" }],
          x402Support: false,
          active: true,
        },
      ],
      agentActivity: [
        {
          agentKey: "k1",
          agentId: "1",
          earningCount: 3,
          earningVolume: "12500000",
          spendCount: 1,
          spendVolume: "2000000",
        },
      ],
      agentPayments: [
        {
          agentKey: "k1",
          agentId: "1",
          settlementId: "s1",
          role: "earning",
          amount: "12493",
          blockTimestamp: "1783801947",
        },
      ],
      agentLiveness: [
        {
          agentKey: "k1",
          tier: "earning",
          probeOutcome: "ok",
          probedAt: new Date("2026-08-09T12:00:00Z"),
        },
      ],
      agentOperator: [
        { agentKey: "k1", operatorId: "0xowner1", clusterSize: 4 },
      ],
    });
    try {
      const res = await http(app).get("/agents/1").expect(200);
      const body = res.body as {
        agentId: string;
        agentWallet: string;
        registration: { name: string; services: unknown[] };
        liveness: unknown;
        operator: unknown;
        activity: unknown;
        recentSettlements: unknown[];
      };
      expect(body.agentId).toBe("1");
      expect(body.agentWallet).toBe("0xwallet");
      expect(body.registration.name).toBe("ClawNews");
      expect(body.registration.services).toEqual([
        { name: "web", endpoint: "https://clawnews.io" },
      ]);
      expect(body.liveness).toEqual({
        tier: "earning",
        probeOutcome: "ok",
        probedAt: "2026-08-09T12:00:00.000Z",
      });
      expect(body.operator).toEqual({
        operatorId: "0xowner1",
        clusterSize: 4,
      });
      expect(body.activity).toEqual({
        earningCount: 3,
        earningVolumeUsd: "12.500000",
        spendCount: 1,
        spendVolumeUsd: "2.000000",
      });
      expect(body.recentSettlements[0]).toEqual({
        settlementId: "s1",
        role: "earning",
        amountUsd: "0.012493",
        blockTimestamp: "1783801947",
      });
    } finally {
      await app.close();
    }
  });

  it("GET /agents/:id 404s for an unknown agent", async () => {
    const app = await createApp({ agent: [] });
    try {
      await http(app).get("/agents/999999").expect(404);
    } finally {
      await app.close();
    }
  });

  it("GET /agents/:id returns identity + zero activity when there is no registration", async () => {
    const app = await createApp({
      agent: [
        {
          agentKey: "k2",
          chainId: "eip155:8453",
          registryAddress: "0xreg",
          agentId: "2",
          owner: "0xowner2",
          agentUri: null,
          agentWallet: null,
        },
      ],
      agentReg: [],
      agentActivity: [],
      agentPayments: [],
    });
    try {
      const res = await http(app).get("/agents/2").expect(200);
      const body = res.body as {
        agentId: string;
        registration: { name: string | null; services: unknown[] | null };
        liveness: unknown;
        operator: unknown;
        activity: unknown;
        recentSettlements: unknown[];
      };
      expect(body.agentId).toBe("2");
      expect(body.registration.name).toBeNull();
      expect(body.registration.services).toBeNull();
      // Never probed: null tier and null provenance, no fabricated state.
      expect(body.liveness).toEqual({
        tier: null,
        probeOutcome: null,
        probedAt: null,
      });
      // Never clustered: null operator, no fabricated cluster.
      expect(body.operator).toEqual({
        operatorId: null,
        clusterSize: null,
      });
      expect(body.activity).toEqual({
        earningCount: 0,
        earningVolumeUsd: "0.000000",
        spendCount: 0,
        spendVolumeUsd: "0.000000",
      });
      expect(body.recentSettlements).toEqual([]);
    } finally {
      await app.close();
    }
  });
});

describe("Feed API e2e (mocked drizzle provider)", () => {
  const FEED_ROW = {
    kind: "newcomer",
    severity: "pos",
    title: "ClawNews breaks into the earners",
    body: "ClawNews has cleared $128.45 across 41 x402 settlements…",
    occurredAt: new Date("2026-08-02T03:14:00.000Z"),
    refs: { agentId: "1", earningUsd: "$128.45", settlements: 41 },
  };

  it("GET /feed returns items with ISO timestamps and applied meta", async () => {
    const app = await createApp({ feed: [FEED_ROW] });
    try {
      const res = await http(app).get("/feed").expect(200);
      expect(res.body).toEqual({
        items: [
          {
            kind: "newcomer",
            severity: "pos",
            title: "ClawNews breaks into the earners",
            body: "ClawNews has cleared $128.45 across 41 x402 settlements…",
            occurredAt: "2026-08-02T03:14:00.000Z",
            refs: { agentId: "1", earningUsd: "$128.45", settlements: 41 },
          },
        ],
        limit: 50,
        offset: 0,
        kind: null,
      });
    } finally {
      await app.close();
    }
  });

  it("GET /feed?kind= applies the filter to the response meta", async () => {
    const app = await createApp({ feed: [] });
    try {
      const res = await http(app)
        .get("/feed?kind=anomaly&offset=5")
        .expect(200);
      const body = res.body as {
        items: unknown[];
        kind: string;
        offset: number;
      };
      expect(body.kind).toBe("anomaly");
      expect(body.offset).toBe(5);
      expect(body.items).toEqual([]);
    } finally {
      await app.close();
    }
  });

  it("GET /feed clamps limit to the maximum", async () => {
    const app = await createApp({ feed: [] });
    try {
      const res = await http(app).get("/feed?limit=500").expect(200);
      expect((res.body as { limit: number }).limit).toBe(100);
    } finally {
      await app.close();
    }
  });

  it("GET /feed returns an empty feed when the view has no rows", async () => {
    const app = await createApp({});
    try {
      const res = await http(app).get("/feed").expect(200);
      expect(res.body).toEqual({ items: [], limit: 50, offset: 0, kind: null });
    } finally {
      await app.close();
    }
  });
});

const runIntegration =
  process.env.TEST_INTEGRATION === "1" && !!process.env.DATABASE_URL;

// Real-DB lane runs against whatever DATABASE_URL holds — locally that can be
// a production-sized dataset where the (uncached) agents list costs seconds.
describe.skipIf(!runIntegration)(
  "API e2e (real DATABASE_URL)",
  { timeout: 30_000 },
  () => {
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

    it("GET /stats liveness breakdown sums to its total (single-source rule)", async () => {
      const res = await http(app).get("/stats").expect(200);
      const b = (
        res.body as {
          agentLiveness: {
            earning: number;
            reachable: number;
            registeredOnly: number;
            inert: number;
            total: number;
          };
        }
      ).agentLiveness;
      expect(b.earning + b.reachable + b.registeredOnly + b.inert).toBe(
        b.total,
      );
    });

    it("GET /stats carries cache provenance", async () => {
      const res = await http(app).get("/stats").expect(200);
      const refreshedAt = (res.body as { refreshedAt: string | null })
        .refreshedAt;
      // CI refreshes the caches after seeding; a populated cache must be dated.
      if (refreshedAt !== null) {
        expect(Number.isNaN(Date.parse(refreshedAt))).toBe(false);
      }
    });

    it("GET /stats operator concentration reconciles internally", async () => {
      const res = await http(app).get("/stats").expect(200);
      const c = (
        res.body as {
          operatorConcentration: {
            uniqueOperators: number;
            largestCluster: number;
            multiAgentOperators: number;
            agentsInTop10Clusters: number;
            clusteredAgents: number;
          };
        }
      ).operatorConcentration;
      expect(c.uniqueOperators).toBeLessThanOrEqual(c.clusteredAgents);
      expect(c.largestCluster).toBeLessThanOrEqual(c.clusteredAgents);
      expect(c.multiAgentOperators).toBeLessThanOrEqual(c.uniqueOperators);
      expect(c.agentsInTop10Clusters).toBeLessThanOrEqual(c.clusteredAgents);
    });

    it("GET /agents?operator= returns exactly that cluster's agents", async () => {
      // Take any agent's operator from its profile; skip if not yet clustered.
      const list = await http(app).get("/agents?limit=1").expect(200);
      const first = (list.body as { agents: { agentId: string }[] }).agents[0];
      if (!first) return;
      const prof = await http(app).get(`/agents/${first.agentId}`).expect(200);
      const op = (
        prof.body as {
          operator: { operatorId: string | null; clusterSize: number | null };
        }
      ).operator;
      if (!op.operatorId) return;
      const filtered = await http(app)
        .get(`/agents?operator=${op.operatorId}&limit=100`)
        .expect(200);
      const body = filtered.body as {
        agents: { clusterSize: number | null }[];
        operator: string;
      };
      expect(body.operator).toBe(op.operatorId);
      expect(body.agents.length).toBeGreaterThanOrEqual(1);
      for (const a of body.agents) {
        expect(a.clusterSize).toBe(op.clusterSize);
      }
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

    it("GET /agents lists agents from the views schema", async () => {
      const res = await http(app).get("/agents?limit=5").expect(200);
      const body = res.body as {
        agents: {
          agentId: string;
          earningVolumeUsd: string;
          livenessTier: string | null;
        }[];
        limit: number;
        sort: string;
      };
      expect(Array.isArray(body.agents)).toBe(true);
      expect(body.limit).toBe(5);
      for (const a of body.agents) {
        expect(typeof a.agentId).toBe("string");
        expect(a.earningVolumeUsd).toMatch(/^-?\d+\.\d{6}$/);
        // Every listed agent carries a real tier from v_agent_liveness.
        expect(["earning", "reachable", "registered-only", "inert"]).toContain(
          a.livenessTier,
        );
      }
    });

    it("GET /agents?tier= filters to the requested tier and rejects unknown tiers", async () => {
      const res = await http(app)
        .get("/agents?tier=earning&limit=5")
        .expect(200);
      const body = res.body as {
        agents: { livenessTier: string | null }[];
        tier: string;
      };
      expect(body.tier).toBe("earning");
      for (const a of body.agents) {
        expect(a.livenessTier).toBe("earning");
      }
      await http(app).get("/agents?tier=zombie").expect(400);
    });

    it("GET /agents/:id returns a profile for a listed agent and 404 for unknown", async () => {
      const list = await http(app).get("/agents?limit=1").expect(200);
      const first = (list.body as { agents: { agentId: string }[] }).agents[0];
      if (first) {
        const res = await http(app).get(`/agents/${first.agentId}`).expect(200);
        const p = res.body as {
          agentId: string;
          registration: unknown;
          activity: { earningVolumeUsd: string; spendVolumeUsd: string };
          recentSettlements: unknown[];
        };
        expect(p.agentId).toBe(first.agentId);
        expect(p.registration).toBeTypeOf("object");
        expect(p.activity.earningVolumeUsd).toMatch(/^-?\d+\.\d{6}$/);
        expect(p.activity.spendVolumeUsd).toMatch(/^-?\d+\.\d{6}$/);
        expect(Array.isArray(p.recentSettlements)).toBe(true);
      }
      await http(app).get("/agents/999999999").expect(404);
    });

    it("GET /feed returns newest-first observations from the views schema", async () => {
      const res = await http(app).get("/feed?limit=5").expect(200);
      const body = res.body as {
        items: { kind: string; severity: string; occurredAt: string }[];
        limit: number;
        offset: number;
        kind: string | null;
      };
      expect(Array.isArray(body.items)).toBe(true);
      expect(body.limit).toBe(5);
      expect(body.items.length).toBeGreaterThan(0); // CI seeds observation rows
      const times = body.items.map((i) => Date.parse(i.occurredAt));
      for (let i = 1; i < times.length; i += 1) {
        expect(times[i - 1] ?? 0).toBeGreaterThanOrEqual(times[i] ?? 0); // newest first
      }
      for (const item of body.items) {
        expect(["registration", "newcomer", "earnings", "anomaly"]).toContain(
          item.kind,
        );
        expect(["hi", "pos", "note"]).toContain(item.severity);
      }
    });

    it("GET /feed?kind= filters to a single kind", async () => {
      const res = await http(app)
        .get("/feed?kind=registration&limit=10")
        .expect(200);
      const body = res.body as {
        items: { kind: string }[];
        kind: string | null;
      };
      expect(body.kind).toBe("registration");
      for (const item of body.items) {
        expect(item.kind).toBe("registration");
      }
    });
  },
);
