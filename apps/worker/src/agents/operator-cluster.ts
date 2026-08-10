// Pure operator clustering (operator-clustering spec: "Deterministic operator
// clusters over control evidence"). Union-find over exactly two edge types —
// shared current owner and shared current agentWallet, lowercased, NULLs never
// linking — with the operator id fixed as the smallest lowercased owner wallet
// in the cluster. No I/O so determinism is unit-testable; the job owns all DB
// access.

export interface AgentControlRow {
  agentKey: string;
  owner: string | null;
  agentWallet: string | null;
}

export interface OperatorAssignment {
  agentKey: string;
  operatorId: string;
  /** Evidence that linked this agent: 'owner:<addr>' and/or 'wallet:<addr>'. */
  edges: string[];
}

class UnionFind {
  private parent = new Map<string, string>();

  find(x: string): string {
    let root = x;
    while ((this.parent.get(root) ?? root) !== root) {
      root = this.parent.get(root)!;
    }
    // Path compression.
    let cur = x;
    while (cur !== root) {
      const next = this.parent.get(cur)!;
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    // Deterministic root choice: smallest key wins, independent of input order.
    if (ra === rb) return;
    if (ra < rb) this.parent.set(rb, ra);
    else this.parent.set(ra, rb);
  }
}

const norm = (v: string | null): string | null => {
  const t = v?.trim().toLowerCase() ?? null;
  if (t === null || t === "") return null;
  // The zero address (burned agents, cleared wallets) is a sentinel, not a
  // controller — letting it link would merge every burned agent into one
  // fabricated cluster (design decision: burn/zero excluded as link keys).
  if (/^0x0+$/.test(t)) return null;
  return t;
};

/**
 * Cluster agents and assign operator ids. Deterministic: output depends only
 * on the multiset of input rows, never their order.
 */
export function clusterOperators(
  rows: AgentControlRow[],
): OperatorAssignment[] {
  const uf = new UnionFind();
  const byOwner = new Map<string, string[]>();
  const byWallet = new Map<string, string[]>();
  const edges = new Map<string, Set<string>>();

  // Sort for order-independence of evidence arrays and union sequences.
  const sorted = [...rows].sort((a, b) => (a.agentKey < b.agentKey ? -1 : 1));
  for (const row of sorted) {
    edges.set(row.agentKey, new Set());
    const owner = norm(row.owner);
    const wallet = norm(row.agentWallet);
    if (owner) {
      byOwner.set(owner, [...(byOwner.get(owner) ?? []), row.agentKey]);
      edges.get(row.agentKey)!.add(`owner:${owner}`);
    }
    if (wallet) {
      byWallet.set(wallet, [...(byWallet.get(wallet) ?? []), row.agentKey]);
      edges.get(row.agentKey)!.add(`wallet:${wallet}`);
    }
  }
  for (const members of [...byOwner.values(), ...byWallet.values()]) {
    for (let i = 1; i < members.length; i++) uf.union(members[0]!, members[i]!);
  }

  // Operator id: smallest lowercased owner wallet among the cluster's agents.
  const ownerByAgent = new Map<string, string | null>(
    sorted.map((r) => [r.agentKey, norm(r.owner)]),
  );
  const minOwner = new Map<string, string>();
  for (const row of sorted) {
    const root = uf.find(row.agentKey);
    const owner = ownerByAgent.get(row.agentKey) ?? null;
    if (owner !== null) {
      const cur = minOwner.get(root);
      if (cur === undefined || owner < cur) minOwner.set(root, owner);
    }
  }

  // Clusters with no owner wallet at all get NO assignment: the spec requires
  // operator ids to be real inspectable owner addresses, and the API's honest
  // degradation ("not yet clustered" → null) covers the gap.
  return sorted.flatMap((row) => {
    const root = uf.find(row.agentKey);
    const operatorId = minOwner.get(root);
    if (operatorId === undefined) return [];
    return {
      agentKey: row.agentKey,
      operatorId,
      edges: [...edges.get(row.agentKey)!].sort(),
    };
  });
}
