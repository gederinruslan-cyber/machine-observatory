import Link from "next/link";

import { fetchAgents } from "../lib/agents";

// Always fresh from the API — live agent data.
export const dynamic = "force-dynamic";

const usd = (v: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Number(v));

const short = (a: string | null) =>
  a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "—";

export default async function AgentsPage() {
  const data = await fetchAgents("earnings", 50);

  return (
    <main className="page">
      <header className="page-masthead">
        <Link href="/" className="page-back">
          ← observatory
        </Link>
        <h1 className="page-title">The Register</h1>
        <p className="page-sub">
          Every ERC-8004 agent on Base, joined to what it has earned through
          x402. Sorted by earnings.
        </p>
      </header>

      {data ? (
        <table className="agents-table">
          <thead>
            <tr>
              <th>#</th>
              <th>agent</th>
              <th>wallet</th>
              <th className="num">x402 earned</th>
              <th className="num">payments</th>
            </tr>
          </thead>
          <tbody>
            {data.agents.map((a) => (
              <tr key={a.agentId}>
                <td className="dim">{a.agentId}</td>
                <td>
                  <Link href={`/agents/${a.agentId}`} className="agent-link">
                    {a.name ?? <span className="dim">(unnamed agent)</span>}
                  </Link>
                </td>
                <td className="mono dim">{short(a.agentWallet)}</td>
                <td className="num">{usd(a.earningVolumeUsd)}</td>
                <td className="num dim">{a.earningCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="page-offline">
          The telescope is calibrating — agent register unavailable. Check back
          shortly.
        </p>
      )}
    </main>
  );
}
