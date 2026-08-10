import Link from "next/link";
import { notFound } from "next/navigation";

import { Footer } from "../../components/Footer";
import { Nav } from "../../components/Nav";
import { OrbitalDial, type OrbitalMoon } from "../../components/OrbitalDial";
import { type AgentService, fetchAgent } from "../../lib/agents";

export const dynamic = "force-dynamic";

const usd = (v: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Number(v));
const short = (a: string | null, head = 10, tail = 6) =>
  a ? `${a.slice(0, head)}…${a.slice(-tail)}` : "—";
const fmtTime = (unix: string) => {
  const n = Number(unix);
  if (!Number.isFinite(n) || n === 0) return "—";
  return new Date(n * 1000).toISOString().slice(0, 16).replace("T", " ");
};
const fmtIso = (iso: string) => iso.slice(0, 16).replace("T", " ");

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
      <>
        <Nav active="register" />
        <div className="plate">
          <div className="runner">
            <Link className="backlink" href="/agents">
              ← the register
            </Link>
            <span className="mid">FIELD DOSSIER</span>
            <span>eip155:8453 · BASE</span>
          </div>
          <div className="page-offline" style={{ padding: "40px 0" }}>
            <p>
              The telescope is calibrating — this dossier is unavailable. Check
              back shortly.
            </p>
          </div>
        </div>
      </>
    );
  }

  const reg = agent.registration;
  const act = agent.activity;
  const services = (reg.services ?? []) as AgentService[];
  const moons: OrbitalMoon[] = services
    .slice(0, 5)
    .map((s) => ({ label: (s.name ?? "svc").slice(0, 8) }));

  // Telemetry bars fill proportionally to earning vs spend (both 0 → empty).
  const earnV = Number(act.earningVolumeUsd);
  const spendV = Number(act.spendVolumeUsd);
  const totalV = earnV + spendV;
  const earnFill = totalV > 0 ? Math.round((earnV / totalV) * 100) : 0;
  const spendFill = totalV > 0 ? 100 - earnFill : 0;

  return (
    <>
      <Nav active="register" />
      <div className="plate">
        <span className="tick tl" />
        <span className="tick tr" />
        <span className="tick bl" />
        <span className="tick br" />

        <div className="runner">
          <Link className="backlink" href="/agents">
            ← the register
          </Link>
          <span className="mid">FIELD DOSSIER — PLATE 8004</span>
          <span>{agent.chainId} · BASE</span>
        </div>

        <section className="dossier-hero">
          <div>
            <div className="kicker" data-r style={{ animationDelay: "0.05s" }}>
              Specimen <span className="no">№ {agent.agentId}</span>
            </div>
            <h1 className="dz-name" data-r style={{ animationDelay: "0.12s" }}>
              {reg.name ?? (
                <>
                  Agent <span className="glyph">·</span> {agent.agentId}
                </>
              )}
            </h1>
            <div className="taxonomy" data-r style={{ animationDelay: "0.2s" }}>
              <span>
                <b>order</b> autonomous
              </span>
              <span>
                <b>owner</b> {short(agent.owner, 6, 4)}
              </span>
              <span>
                <b>registry</b> {short(agent.registryAddress, 6, 4)}
              </span>
            </div>
            <div className="chips" data-r style={{ animationDelay: "0.28s" }}>
              {agent.liveness.tier && (
                <span
                  className={`chip${
                    agent.liveness.tier === "earning" ||
                    agent.liveness.tier === "reachable"
                      ? " on"
                      : " off"
                  }`}
                >
                  {agent.liveness.tier}
                </span>
              )}
              <span className={`chip${reg.active === false ? " off" : " on"}`}>
                {reg.active === false ? "inactive" : "active"}
              </span>
              <span className="chip on">ERC-8004 verified</span>
              <span className={`chip${reg.x402Support ? " on" : " off"}`}>
                {reg.x402Support ? "x402 advertised" : "x402 — not advertised"}
              </span>
            </div>
          </div>

          <OrbitalDial
            moons={moons}
            coreLabel="8004"
            caption={`service constellation · ${services.length} endpoints`}
          />
        </section>

        {reg.description && (
          <p className="dz-lead" data-r style={{ animationDelay: "0.3s" }}>
            {reg.description}
          </p>
        )}

        <section className="dz-grid">
          <div className="panel">
            <h2 className="section-h">Dossier</h2>
            <dl className="kv">
              <div className="row">
                <dt>agent wallet</dt>
                <dd className="hi">{short(agent.agentWallet, 12, 8)}</dd>
              </div>
              <div className="row">
                <dt>owner</dt>
                <dd>{short(agent.owner, 12, 8)}</dd>
              </div>
              <div className="row">
                <dt>identity registry</dt>
                <dd>{short(agent.registryAddress, 12, 8)}</dd>
              </div>
              <div className="row">
                <dt>token id</dt>
                <dd>#{agent.agentId} · AgentIdentity</dd>
              </div>
              <div className="row">
                <dt>liveness</dt>
                <dd>
                  {agent.liveness.tier ?? "—"}
                  {agent.liveness.probedAt && (
                    <span className="dim">
                      {" "}
                      · probed {fmtIso(agent.liveness.probedAt)} ·{" "}
                      {agent.liveness.probeOutcome}
                    </span>
                  )}
                </dd>
              </div>
              {/* Multi-agent operators only; absent data renders nothing. */}
              {agent.operator.operatorId &&
                (agent.operator.clusterSize ?? 0) >= 2 && (
                  <div className="row">
                    <dt>operator</dt>
                    <dd>
                      <Link
                        href={`/agents?operator=${encodeURIComponent(
                          agent.operator.operatorId,
                        )}`}
                      >
                        operated alongside{" "}
                        {(agent.operator.clusterSize ?? 1) - 1} other agent
                        {(agent.operator.clusterSize ?? 1) - 1 === 1 ? "" : "s"}
                      </Link>
                      <span className="dim">
                        {" "}
                        · {short(agent.operator.operatorId, 10, 6)}
                      </span>
                    </dd>
                  </div>
                )}
            </dl>
          </div>

          <div className="panel">
            <h2 className="section-h">x402 Telemetry</h2>
            <div className="metric earn">
              <span className="n">{usd(act.earningVolumeUsd)}</span>
              <div className="bar">
                <i style={{ right: `${100 - earnFill}%` }} />
              </div>
              <span className="l">earned · {act.earningCount} settlements</span>
            </div>
            <div className="metric">
              <span className="n">{usd(act.spendVolumeUsd)}</span>
              <div className="bar spend">
                <i style={{ right: `${100 - spendFill}%` }} />
              </div>
              <span className="l">spent · {act.spendCount} settlements</span>
            </div>
          </div>

          <div className="panel">
            <h2 className="section-h">Services</h2>
            {services.length > 0 ? (
              <ul className="svc">
                {services.map((s, i) => (
                  <li key={i}>
                    <span className="tag">{s.name ?? "service"}</span>
                    {s.endpoint && <span className="end">{s.endpoint}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dim">No services published.</p>
            )}
          </div>
        </section>

        <section className="ledwrap">
          <div className="cap">
            <h2 className="serif-h" style={{ fontSize: "30px" }}>
              Recent observations
            </h2>
            <span
              className="dim mono"
              style={{
                fontSize: "10.5px",
                letterSpacing: "0.2em",
                textTransform: "uppercase",
              }}
            >
              x402 settlements · last {agent.recentSettlements.length}
            </span>
          </div>
          {agent.recentSettlements.length > 0 ? (
            <table className="ledger">
              <thead>
                <tr>
                  <th>role</th>
                  <th className="r">amount</th>
                  <th className="hide">settlement</th>
                  <th className="r">block time</th>
                </tr>
              </thead>
              <tbody>
                {agent.recentSettlements.map((s) => (
                  <tr key={s.settlementId}>
                    <td>
                      <span
                        className={`role ${
                          s.role === "earning" ? "earn" : "spend"
                        }`}
                      >
                        {s.role}
                      </span>
                    </td>
                    <td className="r">{usd(s.amountUsd)}</td>
                    <td className="hide dim">{short(s.settlementId, 14, 6)}</td>
                    <td className="r dim">{fmtTime(s.blockTimestamp)}</td>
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

        <Footer
          note={
            <>
              Catalogued by the Machine Observatory
              <br />
              {reg.name ?? `Agent #${agent.agentId}`} · Base mainnet
            </>
          }
          stampMain="OBSERVED"
          stampSub="on-chain"
        />
      </div>
    </>
  );
}
