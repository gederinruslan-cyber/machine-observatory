import { describe, expect, it, vi } from "vitest";

import {
  fetchRegistration,
  parseDataUri,
  parseRegistration,
  probeRegistration,
  resolveFetchUrl,
} from "./registration.js";

// Pure resolver/parser tests + soft-failure of the fetch (no network).

describe("parseRegistration", () => {
  it("whitelists known fields and nulls the rest", () => {
    expect(
      parseRegistration({
        name: "Agent Smith",
        description: "does things",
        image: "https://img",
        services: [{ name: "web", endpoint: "https://x" }],
        x402Support: true,
        active: false,
        secret: "ignored",
      }),
    ).toEqual({
      name: "Agent Smith",
      description: "does things",
      image: "https://img",
      services: [{ name: "web", endpoint: "https://x" }],
      x402Support: true,
      active: false,
    });
  });

  it("defaults everything to null for a non-object", () => {
    expect(parseRegistration("nope")).toEqual({
      name: null,
      description: null,
      image: null,
      services: null,
      x402Support: null,
      active: null,
    });
  });
});

describe("resolveFetchUrl", () => {
  it("maps ipfs:// to the gateway", () => {
    expect(resolveFetchUrl("ipfs://bafyCID/reg.json", "https://gw/ipfs/")).toBe(
      "https://gw/ipfs/bafyCID/reg.json",
    );
  });
  it("passes https through and rejects other schemes", () => {
    expect(resolveFetchUrl("https://x/reg.json")).toBe("https://x/reg.json");
    expect(resolveFetchUrl("data:application/json,{}")).toBeNull();
    expect(resolveFetchUrl("ftp://x")).toBeNull();
  });
});

describe("parseDataUri", () => {
  it("decodes a plain data: JSON payload", () => {
    expect(parseDataUri('data:application/json,{"name":"A"}')).toEqual({
      name: "A",
    });
  });
  it("decodes a base64 data: payload", () => {
    const b64 = Buffer.from('{"active":true}').toString("base64");
    expect(parseDataUri(`data:application/json;base64,${b64}`)).toEqual({
      active: true,
    });
  });
  it("returns null for non-data URIs and bad payloads", () => {
    expect(parseDataUri("https://x")).toBeNull();
    expect(parseDataUri("data:application/json,{bad")).toBeNull();
  });
});

describe("fetchRegistration", () => {
  it("decodes a data: URI inline without any fetch", async () => {
    const fetchImpl = vi.fn();
    const fields = await fetchRegistration(
      'data:application/json,{"name":"Inline","x402Support":true}',
      { fetchImpl: fetchImpl as unknown as typeof fetch },
    );
    expect(fields?.name).toBe("Inline");
    expect(fields?.x402Support).toBe(true);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("fetches and parses an https registration", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve('{"name":"Fetched"}'),
    });
    const fields = await fetchRegistration("https://x/reg.json", {
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(fields?.name).toBe("Fetched");
  });

  it("soft-fails (null) on network error, non-ok, oversize, or bad scheme", async () => {
    const boom = vi.fn().mockRejectedValue(new Error("network"));
    expect(
      await fetchRegistration("https://x", {
        fetchImpl: boom as unknown as typeof fetch,
      }),
    ).toBeNull();

    const notOk = vi.fn().mockResolvedValue({ ok: false });
    expect(
      await fetchRegistration("https://x", {
        fetchImpl: notOk as unknown as typeof fetch,
      }),
    ).toBeNull();

    const huge = vi.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve("x".repeat(1000)),
    });
    expect(
      await fetchRegistration("https://x", {
        fetchImpl: huge as unknown as typeof fetch,
        maxBytes: 100,
      }),
    ).toBeNull();

    expect(await fetchRegistration("ftp://nope")).toBeNull();
  });
});

describe("probeRegistration", () => {
  const asFetch = (fn: unknown) => fn as typeof fetch;

  it("categorizes success as ok with parsed fields", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve('{"name":"Alive"}'),
    });
    const result = await probeRegistration("https://x/reg.json", {
      fetchImpl: asFetch(fetchImpl),
    });
    expect(result).toMatchObject({ outcome: "ok" });
    expect(result.outcome === "ok" && result.fields.name).toBe("Alive");
  });

  it("categorizes network errors and HTTP failures as unreachable with status", async () => {
    const boom = vi.fn().mockRejectedValue(new Error("timeout"));
    expect(
      await probeRegistration("https://x", { fetchImpl: asFetch(boom) }),
    ).toEqual({ outcome: "unreachable", httpStatus: null });

    const gone = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    expect(
      await probeRegistration("https://x", { fetchImpl: asFetch(gone) }),
    ).toEqual({ outcome: "unreachable", httpStatus: 404 });
  });

  it("categorizes bad payloads, oversize, bad data: URIs, and bad schemes as invalid", async () => {
    const notJson = vi.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve("<html>"),
    });
    expect(
      await probeRegistration("https://x", { fetchImpl: asFetch(notJson) }),
    ).toEqual({ outcome: "invalid" });

    const huge = vi.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve("x".repeat(1000)),
    });
    expect(
      await probeRegistration("https://x", {
        fetchImpl: asFetch(huge),
        maxBytes: 100,
      }),
    ).toEqual({ outcome: "invalid" });

    expect(await probeRegistration("data:application/json,{bad")).toEqual({
      outcome: "invalid",
    });
    expect(await probeRegistration("ftp://nope")).toEqual({
      outcome: "invalid",
    });
  });

  it("decodes data: URIs inline as ok without any fetch", async () => {
    const fetchImpl = vi.fn();
    const result = await probeRegistration(
      'data:application/json,{"name":"Inline"}',
      { fetchImpl: asFetch(fetchImpl) },
    );
    expect(result.outcome).toBe("ok");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
