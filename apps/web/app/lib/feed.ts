// Typed client for the feed API ("The Log"), mirroring lib/agents.ts: resilient
// server-side fetch (no-store, short timeout, try/catch → null so the page degrades
// to a calibrating state instead of erroring).

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  process.env.API_URL ??
  "http://localhost:3001";

export type FeedKind = "registration" | "newcomer" | "earnings" | "anomaly";

export interface FeedItem {
  kind: string;
  severity: string; // hi | pos | note
  title: string;
  body: string;
  occurredAt: string; // ISO 8601
  refs: Record<string, unknown>;
}

export interface Feed {
  items: FeedItem[];
  limit: number;
  offset: number;
  kind: string | null;
}

/** Returns null on network/offline error so callers can render a calibrating state. */
export async function fetchFeed(opts?: {
  kind?: string;
  limit?: number;
  offset?: number;
}): Promise<Feed | null> {
  const params = new URLSearchParams();
  params.set("limit", String(opts?.limit ?? 50));
  params.set("offset", String(opts?.offset ?? 0));
  if (opts?.kind) params.set("kind", opts.kind);
  try {
    const res = await fetch(`${API_URL}/feed?${params.toString()}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as Feed;
  } catch {
    return null;
  }
}
