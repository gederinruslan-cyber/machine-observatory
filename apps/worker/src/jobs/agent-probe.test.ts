import { beforeEach, describe, expect, it, vi } from "vitest";

// Probe job unit tests (agent-liveness spec: outcome recording, stale-first
// cadence, no_uri short-circuit). DB and probe are mocked; SQL is asserted on
// shape and parameters, mirroring the facilitator-sync test approach.

const queryMock = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
);
vi.mock("../db.js", () => ({
  pool: { query: queryMock },
}));

const probeMock = vi.hoisted(() => vi.fn());
vi.mock("../agents/registration.js", () => ({
  probeRegistration: probeMock,
}));

import { PROBE_BATCH, probeAgentLiveness, STALE_DAYS } from "./agent-probe.js";

/** Calls whose SQL touches enrichment.agent_probe (the outcome upserts). */
function outcomeCalls(): { params: unknown[] }[] {
  return queryMock.mock.calls
    .filter(([sql]) =>
      String(sql).includes("INSERT INTO enrichment.agent_probe"),
    )
    .map(([, params]) => ({ params: params as unknown[] }));
}

beforeEach(() => {
  queryMock.mockClear();
  queryMock.mockResolvedValue({ rows: [], rowCount: 0 });
  probeMock.mockReset();
});

describe("probeAgentLiveness", () => {
  it("selects stale-first with never-probed leading and a bounded cap", async () => {
    await probeAgentLiveness();
    const call = queryMock.mock.calls[0] as unknown[];
    const sql = String(call[0]);
    expect(sql).toContain("p.agent_key IS NULL");
    expect(sql).toContain("ORDER BY (p.agent_key IS NULL) DESC");
    expect(sql).toContain("LIMIT $2");
    expect(call[1]).toEqual([STALE_DAYS, PROBE_BATCH]);
  });

  it("records no_uri without any probe call", async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: "eip155:8453:0xreg:1", agent_uri: null }],
    });
    await probeAgentLiveness();
    expect(probeMock).not.toHaveBeenCalled();
    const [outcome] = outcomeCalls();
    // agent_key, outcome, probed_uri, http_status, isFailure
    expect(outcome!.params).toEqual([
      "eip155:8453:0xreg:1",
      "no_uri",
      null,
      null,
      false,
    ]);
  });

  it("records ok and upserts registration decoration from the same probe", async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: "eip155:8453:0xreg:2", agent_uri: "https://a/reg.json" }],
    });
    probeMock.mockResolvedValue({
      outcome: "ok",
      fields: {
        name: "Alive",
        description: null,
        image: null,
        services: [{ name: "svc" }],
        x402Support: true,
        active: true,
      },
    });
    await probeAgentLiveness();

    const [outcome] = outcomeCalls();
    expect(outcome!.params).toEqual([
      "eip155:8453:0xreg:2",
      "ok",
      "https://a/reg.json",
      null,
      false,
    ]);

    const regCall = queryMock.mock.calls.find(([sql]) =>
      String(sql).includes("INSERT INTO enrichment.agent_registration"),
    );
    expect(regCall).toBeDefined();
    expect(regCall![1]).toEqual([
      "eip155:8453:0xreg:2",
      "Alive",
      null,
      null,
      JSON.stringify([{ name: "svc" }]),
      true,
      true,
      "https://a/reg.json",
    ]);
  });

  it("records failures as facts with the failure flag driving the streak", async () => {
    queryMock.mockResolvedValueOnce({
      rows: [
        { id: "a", agent_uri: "https://dead" },
        { id: "b", agent_uri: "https://weird" },
      ],
    });
    probeMock
      .mockResolvedValueOnce({ outcome: "unreachable", httpStatus: 503 })
      .mockResolvedValueOnce({ outcome: "invalid" });
    await probeAgentLiveness();

    const calls = outcomeCalls();
    expect(calls[0]!.params).toEqual([
      "a",
      "unreachable",
      "https://dead",
      503,
      true,
    ]);
    expect(calls[1]!.params).toEqual([
      "b",
      "invalid",
      "https://weird",
      null,
      true,
    ]);
    // No decoration upsert on failure.
    expect(
      queryMock.mock.calls.some(([sql]) =>
        String(sql).includes("agent_registration"),
      ),
    ).toBe(false);
  });

  it("soft-fails per agent without aborting the batch", async () => {
    queryMock.mockResolvedValueOnce({
      rows: [
        { id: "boom", agent_uri: "https://x" },
        { id: "fine", agent_uri: null },
      ],
    });
    probeMock.mockRejectedValueOnce(new Error("kaput"));
    await probeAgentLiveness();
    // The second agent still got its no_uri outcome.
    const calls = outcomeCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.params[0]).toBe("fine");
  });
});
