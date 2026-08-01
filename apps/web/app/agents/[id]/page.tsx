import Link from "next/link";
import { notFound } from "next/navigation";

import { type AgentService, fetchAgent } from "../../lib/agents";

export const dynamic = "force-dynamic";

const usd = (v: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Number(v));

const short = (a: string | null) =>
  a ? `${a.slice(0, 10)}…${a.slice(-6)}` : "—";

export default async function AgentProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const agent = await fetchAgent(id);

  if (agent === "not-found") notFound();

  if (agent === null) {
    return (
      <main className="page">
        <header className="page-masthead">
          <Link href="/agents" className="page-back">
            ← the register
          </Link>
          <h1 className="page-title">Agent #{id}</h1>
        </header>
        <p className="page-offline">
          The telescope is calibrating — this dossier is unavailable. Check back
          shortly.
        </p>
      </main>
    );
  }

  const reg = agent.registration;
  const act = agent.activity;
  const services = (agent.registration.services ?? []) as AgentService[];

  return (
    <main className="page">
      <header className="page-masthead">
        <Link href="/agents" className="page-back">
          ← the register
        </Link>
        <h1 className="page-title">{reg.name ?? `Agent #${agent.agentId}`}</h1>
        <p className="page-sub">
          ERC-8004 agent #{agent.agentId} on Base
          {reg.active === true
            ? " · active"
            : reg.active === false
              ? " · inactive"
              : ""}
          {reg.x402Support ? " · x402" : ""}
        </p>
        {reg.description ? (
          <p className="agent-desc">{reg.description}</p>
        ) : null}
      </header>

      <section className="agent-cols">
        {/* identity + activity */}
        <div className="agent-panel">
          <h2 className="panel-h">Dossier</h2>
          <dl className="kv">
            <dt>agent wallet</dt>
            <dd className="mono">{short(agent.agentWallet)}</dd>
            <dt>owner</dt>
            <dd className="mono">{short(agent.owner)}</dd>
            <dt>registry</dt>
            <dd className="mono">{short(agent.registryAddress)}</dd>
          </dl>

          <h2 className="panel-h">x402 activity</h2>
          <div className="agent-stats">
            <div className="stat">
              <span className="stat-n">{usd(act.earningVolumeUsd)}</span>
              <span className="stat-l">
                earned · {act.earningCount} payments
              </span>
            </div>
            <div className="stat">
              <span className="stat-n">{usd(act.spendVolumeUsd)}</span>
              <span className="stat-l">spent · {act.spendCount} payments</span>
            </div>
          </div>
        </div>

        {/* services */}
        <div className="agent-panel">
          <h2 className="panel-h">Services</h2>
          {services.length > 0 ? (
            <ul className="svc-list">
              {services.map((s, i) => (
                <li key={i}>
                  <span className="svc-name">{s.name ?? "service"}</span>
                  {s.endpoint ? (
                    <span className="svc-endpoint mono">{s.endpoint}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="dim">No services published.</p>
          )}
        </div>
      </section>

      <section className="agent-panel">
        <h2 className="panel-h">Recent x402 settlements</h2>
        {agent.recentSettlements.length > 0 ? (
          <table className="agents-table">
            <thead>
              <tr>
                <th>role</th>
                <th className="num">amount</th>
                <th>settlement</th>
              </tr>
            </thead>
            <tbody>
              {agent.recentSettlements.map((s) => (
                <tr key={s.settlementId}>
                  <td>{s.role}</td>
                  <td className="num">{usd(s.amountUsd)}</td>
                  <td className="mono dim">{short(s.settlementId)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="dim">
            No x402 activity attributed to this agent yet — its wallet has not
            appeared in a classified settlement.
          </p>
        )}
      </section>
    </main>
  );
}
