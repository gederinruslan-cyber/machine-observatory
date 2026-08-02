import Link from "next/link";

import { Footer } from "../components/Footer";
import { Nav } from "../components/Nav";
import { Sigil } from "../components/OrbitalDial";
import { type AgentListItem, fetchAgents } from "../lib/agents";

export const dynamic = "force-dynamic";

const usd = (v: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Number(v));
const integer = new Intl.NumberFormat("en-US");
const short = (a: string | null) =>
  a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "—";

function Feature({ item, rank }: { item: AgentListItem; rank: number }) {
  return (
    <Link
      className={`feat${rank === 1 ? " gold" : ""}`}
      href={`/agents/${item.agentId}`}
    >
      <span className="rank">{String(rank).padStart(2, "0")}</span>
      <Sigil className="fsigil" />
      <div className="fname">{item.name ?? `Agent #${item.agentId}`}</div>
      <div className="fclass">
        №&nbsp;{item.agentId}
        {item.active ? " · active" : ""}
      </div>
      <div className="fearn">{usd(item.earningVolumeUsd)}</div>
      <span className="fl">earned · {item.earningCount} settlements</span>
    </Link>
  );
}

export default async function AgentsPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string }>;
}) {
  const sp = await searchParams;
  const sort: "earnings" | "recent" =
    sp.sort === "recent" ? "recent" : "earnings";
  const [board, list] = await Promise.all([
    fetchAgents("earnings", 3),
    fetchAgents(sort, 24),
  ]);

  return (
    <>
      <Nav active="register" />
      <main>
        <section className="reg-head">
          <div className="kicker">The Register · the machine census</div>
          <h1>
            The <em>Catalogue</em>
          </h1>
          <p className="sub">
            Every ERC-8004 agent observed on Base, joined to what it has earned
            and spent through x402 — a living index of the machine
            economy&apos;s inhabitants: the named, the anonymous, and the busy.
          </p>
        </section>

        {board && board.agents.length > 0 && (
          <section className="illum">
            <div className="section-h">Illuminated · top earners</div>
            <div className="lead3">
              {board.agents.map((a, i) => (
                <Feature key={a.agentId} item={a} rank={i + 1} />
              ))}
            </div>
          </section>
        )}

        <div className="controls">
          <span className="count">
            {list ? (
              <>
                Showing <b>{list.agents.length}</b> agents
              </>
            ) : (
              "register unavailable"
            )}
          </span>
          <div className="tabs" role="tablist" aria-label="sort">
            <Link
              href="/agents?sort=earnings"
              aria-current={sort === "earnings" ? "page" : undefined}
            >
              By earnings
            </Link>
            <Link
              href="/agents?sort=recent"
              aria-current={sort === "recent" ? "page" : undefined}
            >
              Newest
            </Link>
          </div>
        </div>

        {list ? (
          <section className="cat">
            <table className="cat-table">
              <thead>
                <tr>
                  <th>№</th>
                  <th>specimen</th>
                  <th className="hide">wallet</th>
                  <th className="r">x402 earned</th>
                  <th className="r hide">pmts</th>
                  <th className="r">status</th>
                </tr>
              </thead>
              <tbody>
                {list.agents.map((a) => (
                  <tr key={a.agentId}>
                    <td className="no">{a.agentId}</td>
                    <td>
                      <Link
                        className="agent-cell"
                        href={`/agents/${a.agentId}`}
                      >
                        <Sigil />
                        <span className={`nm${a.name ? "" : " unnamed"}`}>
                          {a.name ?? `agent #${a.agentId}`}
                        </span>
                      </Link>
                    </td>
                    <td className="hide dim">{short(a.agentWallet)}</td>
                    <td className="r">
                      <span
                        className={`earn${
                          Number(a.earningVolumeUsd) > 0 ? "" : " zero"
                        }`}
                      >
                        {usd(a.earningVolumeUsd)}
                      </span>
                    </td>
                    <td className="r hide dim">
                      {integer.format(a.earningCount)}
                    </td>
                    <td className="r">
                      <span className={`st${a.active ? " active" : ""}`}>
                        {a.active ? "active" : "unknown"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : (
          <div className="page-offline">
            <p>
              The telescope is calibrating — the agent register is unavailable.
              Check back shortly.
            </p>
          </div>
        )}
      </main>

      <Footer
        note={
          <>
            The Register · catalogued by the Machine Observatory
            <br />
            earnings reflect classified x402 settlements · Base mainnet
          </>
        }
        stampMain="CATALOGUED"
        stampSub="on-chain"
      />
    </>
  );
}
