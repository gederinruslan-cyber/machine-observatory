import Link from "next/link";

import { Footer } from "../components/Footer";
import { Nav } from "../components/Nav";
import { Sigil } from "../components/OrbitalDial";
import {
  type AgentListItem,
  fetchAgents,
  type LivenessTier,
} from "../lib/agents";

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

const TIERS: readonly LivenessTier[] = [
  "earning",
  "reachable",
  "registered-only",
  "inert",
];
const isTier = (t: string | undefined): t is LivenessTier =>
  (TIERS as readonly string[]).includes(t ?? "");

/** Liveness tier chip; absent liveness renders unlabeled — never fabricated. */
function TierChip({ tier }: { tier: LivenessTier | null }) {
  if (!tier) return <span className="st">—</span>;
  const lit = tier === "earning" || tier === "reachable";
  return <span className={`st${lit ? " active" : ""}`}>{tier}</span>;
}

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
  searchParams: Promise<{ sort?: string; tier?: string; operator?: string }>;
}) {
  const sp = await searchParams;
  const sort: "earnings" | "recent" =
    sp.sort === "recent" ? "recent" : "earnings";
  const tier = isTier(sp.tier) ? sp.tier : undefined;
  // Operator ids are always lowercased owner wallets (the spec forbids
  // synthetic handles) — accept only a 20-byte address shape.
  const operator =
    typeof sp.operator === "string" && /^0x[0-9a-fA-F]{40}$/.test(sp.operator)
      ? sp.operator.toLowerCase()
      : undefined;
  const [board, list] = await Promise.all([
    fetchAgents("earnings", 3),
    fetchAgents(sort, 24, 0, tier, operator),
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
              operator ? (
                // Cluster size comes from the assignment, not the page — a
                // 780-agent cluster must not read as "24 agents".
                <>
                  Operator <b>{short(operator)}</b> · showing{" "}
                  <b>{list.agents.length}</b> of{" "}
                  <b>{list.agents[0]?.clusterSize ?? list.agents.length}</b>{" "}
                  agents · <Link href={`/agents?sort=${sort}`}>clear</Link>
                </>
              ) : (
                <>
                  Showing <b>{list.agents.length}</b> agents
                </>
              )
            ) : (
              "register unavailable"
            )}
          </span>
          <div className="tabs" role="tablist" aria-label="sort">
            <Link
              href={`/agents?sort=earnings${tier ? `&tier=${tier}` : ""}`}
              aria-current={sort === "earnings" ? "page" : undefined}
            >
              By earnings
            </Link>
            <Link
              href={`/agents?sort=recent${tier ? `&tier=${tier}` : ""}`}
              aria-current={sort === "recent" ? "page" : undefined}
            >
              Newest
            </Link>
          </div>
          <div className="tabs" role="tablist" aria-label="liveness tier">
            <Link
              href={`/agents?sort=${sort}`}
              aria-current={tier === undefined ? "page" : undefined}
            >
              All
            </Link>
            {TIERS.map((t) => (
              <Link
                key={t}
                href={`/agents?sort=${sort}&tier=${t}`}
                aria-current={tier === t ? "page" : undefined}
              >
                {t}
              </Link>
            ))}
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
                      {/* Multi-agent operators only; singletons stay quiet. */}
                      {(a.clusterSize ?? 0) >= 2 && (
                        <span className="dim"> ×{a.clusterSize}</span>
                      )}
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
                      <TierChip tier={a.livenessTier} />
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
