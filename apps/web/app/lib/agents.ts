// Typed client for the agents API, mirroring the landing page's resilient fetch
// (no-store, short timeout, try/catch → null so a page degrades gracefully).

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  process.env.API_URL ??
  "http://localhost:3001";

export type LivenessTier =
  "earning" | "reachable" | "registered-only" | "inert";

export interface AgentListItem {
  agentId: string;
  name: string | null;
  agentWallet: string | null;
  active: boolean | null;
  livenessTier: LivenessTier | null;
  clusterSize: number | null;
  earningCount: number;
  earningVolumeUsd: string;
}

export interface AgentList {
  agents: AgentListItem[];
  limit: number;
  offset: number;
  sort: string;
  tier: string | null;
  operator: string | null;
}

export interface AgentService {
  name?: string;
  endpoint?: string;
  version?: string;
}

export interface AgentProfile {
  agentId: string;
  chainId: string;
  registryAddress: string;
  owner: string;
  agentUri: string | null;
  agentWallet: string | null;
  registration: {
    name: string | null;
    description: string | null;
    image: string | null;
    services: unknown[] | null;
    x402Support: boolean | null;
    active: boolean | null;
  };
  liveness: {
    tier: LivenessTier | null;
    probeOutcome: string | null;
    probedAt: string | null;
  };
  operator: {
    operatorId: string | null;
    clusterSize: number | null;
  };
  activity: {
    earningCount: number;
    earningVolumeUsd: string;
    spendCount: number;
    spendVolumeUsd: string;
  };
  recentSettlements: {
    settlementId: string;
    role: string;
    amountUsd: string;
    blockTimestamp: string;
  }[];
}

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function fetchAgents(
  sort: "earnings" | "recent" = "earnings",
  limit = 50,
  offset = 0,
  tier?: LivenessTier,
  operator?: string,
): Promise<AgentList | null> {
  const tierParam = tier ? `&tier=${encodeURIComponent(tier)}` : "";
  const opParam = operator ? `&operator=${encodeURIComponent(operator)}` : "";
  return getJson<AgentList>(
    `/agents?sort=${sort}&limit=${limit}&offset=${offset}${tierParam}${opParam}`,
  );
}

/** Returns null on network/offline error; "not-found" when the API 404s. */
export async function fetchAgent(
  id: string,
): Promise<AgentProfile | "not-found" | null> {
  try {
    const res = await fetch(`${API_URL}/agents/${encodeURIComponent(id)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2_000),
    });
    if (res.status === 404) return "not-found";
    if (!res.ok) return null;
    return (await res.json()) as AgentProfile;
  } catch {
    return null;
  }
}
