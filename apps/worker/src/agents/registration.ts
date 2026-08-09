// ERC-8004 registration file (agentURI → JSON) resolution and parsing. The pure
// pieces (URI resolution, data: decoding, field whitelisting) are unit-tested;
// the fetch is soft-failing and lives in the job. Decoration over chain facts —
// never required for indexing.

export interface RegistrationFields {
  name: string | null;
  description: string | null;
  image: string | null;
  services: unknown[] | null;
  x402Support: boolean | null;
  active: boolean | null;
}

/** IPFS gateway for `ipfs://` agentURIs — swappable, no hard dependency. */
export const IPFS_GATEWAY = process.env.IPFS_GATEWAY ?? "https://ipfs.io/ipfs/";

/** Max registration payload we accept before treating it as malformed. */
export const MAX_REGISTRATION_BYTES = 256 * 1024;

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const bool = (v: unknown): boolean | null =>
  typeof v === "boolean" ? v : null;

/** Whitelist the fields we store from a registration JSON object. Pure. */
export function parseRegistration(json: unknown): RegistrationFields {
  const o = (typeof json === "object" && json !== null ? json : {}) as Record<
    string,
    unknown
  >;
  return {
    name: str(o.name),
    description: str(o.description),
    image: str(o.image),
    services: Array.isArray(o.services) ? o.services : null,
    x402Support: bool(o.x402Support),
    active: bool(o.active),
  };
}

/**
 * Resolve an agentURI to a fetchable https URL, or null if it is not a network
 * URI (e.g. `data:` — handled separately). `ipfs://CID/path` maps to the gateway.
 */
export function resolveFetchUrl(
  agentURI: string,
  gateway: string = IPFS_GATEWAY,
): string | null {
  if (agentURI.startsWith("ipfs://")) {
    return `${gateway}${agentURI.slice("ipfs://".length)}`;
  }
  if (agentURI.startsWith("https://") || agentURI.startsWith("http://")) {
    return agentURI;
  }
  return null;
}

/**
 * Parse a `data:` URI's JSON payload (base64 or percent-encoded). Returns the
 * parsed value, or null if it is not a decodable data: URI. Pure.
 */
export function parseDataUri(agentURI: string): unknown {
  if (!agentURI.startsWith("data:")) return null;
  const comma = agentURI.indexOf(",");
  if (comma < 0) return null;
  const meta = agentURI.slice("data:".length, comma);
  const payload = agentURI.slice(comma + 1);
  try {
    const text = meta.includes(";base64")
      ? Buffer.from(payload, "base64").toString("utf8")
      : decodeURIComponent(payload);
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/**
 * Categorized probe result (agent-liveness spec: "Probe outcomes recorded for
 * every agent"): `ok` carries the parsed fields; `unreachable` is a network/
 * HTTP failure (with the status when one was received); `invalid` is a payload
 * we fetched (or decoded inline) but could not accept as a registration file,
 * including unresolvable URI schemes.
 */
export type ProbeResult =
  | { outcome: "ok"; fields: RegistrationFields }
  | { outcome: "unreachable"; httpStatus: number | null }
  | { outcome: "invalid" };

/**
 * Probe an agentURI, categorizing the failure mode instead of collapsing it to
 * null. `data:` decodes inline; `ipfs`/`https` fetch through the injected
 * fetcher (defaults to global fetch) with a timeout and size cap.
 */
export async function probeRegistration(
  agentURI: string,
  opts: {
    gateway?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    maxBytes?: number;
  } = {},
): Promise<ProbeResult> {
  if (agentURI.startsWith("data:")) {
    const inline = parseDataUri(agentURI);
    return inline === null
      ? { outcome: "invalid" }
      : { outcome: "ok", fields: parseRegistration(inline) };
  }

  const url = resolveFetchUrl(agentURI, opts.gateway ?? IPFS_GATEWAY);
  if (!url) return { outcome: "invalid" }; // unresolvable scheme, not a network failure

  const fetchImpl = opts.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await fetchImpl(url, {
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
    });
  } catch {
    return { outcome: "unreachable", httpStatus: null };
  }
  if (!res.ok)
    return { outcome: "unreachable", httpStatus: res.status ?? null };
  try {
    const text = await res.text();
    if (text.length > (opts.maxBytes ?? MAX_REGISTRATION_BYTES)) {
      return { outcome: "invalid" };
    }
    return {
      outcome: "ok",
      fields: parseRegistration(JSON.parse(text)),
    };
  } catch {
    return { outcome: "invalid" };
  }
}

/**
 * Resolve an agentURI to registration fields, or null on any failure — the
 * caller soft-fails. Thin wrapper over probeRegistration so decoration and
 * liveness probing can never drift apart.
 */
export async function fetchRegistration(
  agentURI: string,
  opts: Parameters<typeof probeRegistration>[1] = {},
): Promise<RegistrationFields | null> {
  const result = await probeRegistration(agentURI, opts);
  return result.outcome === "ok" ? result.fields : null;
}
