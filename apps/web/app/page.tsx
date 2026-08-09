import Link from "next/link";

import { Footer } from "./components/Footer";
import { Nav } from "./components/Nav";
import { HeroDial } from "./components/OrbitalDial";
import { fetchAgents } from "./lib/agents";
import { fetchFeed } from "./lib/feed";

// Always render fresh from the API — no static caching for live indexer stats.
export const dynamic = "force-dynamic";

interface LivenessBreakdown {
  earning: number;
  reachable: number;
  registeredOnly: number;
  inert: number;
  total: number;
}

interface Stats {
  x402Payments: number;
  x402VolumeUsd: string;
  agentsRegistered: number;
  agentLiveness: LivenessBreakdown | null;
}

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  process.env.API_URL ??
  "http://localhost:3001";

async function fetchStats(): Promise<Stats | null> {
  try {
    const res = await fetch(`${API_URL}/stats`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1_500),
    });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    if (typeof body !== "object" || body === null) return null;
    const { x402Payments, x402VolumeUsd, agentsRegistered, agentLiveness } =
      body as Partial<Stats>;
    if (
      typeof x402Payments !== "number" ||
      typeof x402VolumeUsd !== "string" ||
      typeof agentsRegistered !== "number"
    ) {
      return null;
    }
    // Liveness is optional-tolerant: a malformed/absent breakdown degrades to
    // the calibrating card, never a fabricated figure.
    const liveness =
      agentLiveness &&
      typeof agentLiveness.total === "number" &&
      typeof agentLiveness.earning === "number" &&
      typeof agentLiveness.reachable === "number"
        ? agentLiveness
        : null;
    return {
      x402Payments,
      x402VolumeUsd,
      agentsRegistered,
      agentLiveness: liveness,
    };
  } catch {
    return null;
  }
}

const integer = new Intl.NumberFormat("en-US");
const usd = (v: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Number(v));
const compactUsd = (v: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number(v));

// Real, verifiable ecosystem milestones — see docs/research/ for sourcing.
const CHRONICLE = [
  {
    date: "dec 2024",
    title: "First light for machine money",
    body: "The earliest known x402 facilitator begins settling agent payments on Base — months before anyone is watching.",
  },
  {
    date: "may 2025",
    title: "Coinbase turns on the rail",
    body: "x402 launches publicly: HTTP 402 quotes, signed USDC authorizations, fee-free settlement on Base through the CDP facilitator.",
  },
  {
    date: "late 2025",
    title: "The PING frenzy",
    body: "A pay-to-mint token drives 150,000+ settlements in its first month; weekly volume spikes over 10,000% before cooling — the machine economy's first speculative mania.",
  },
  {
    date: "jan 2026",
    title: "Identity arrives",
    body: "ERC-8004 registries deploy to mainnet — the same address on every chain. x402 crosses 100 million cumulative payments on Base the same quarter.",
  },
  {
    date: "apr 2026",
    title: "The standard grows up",
    body: "Coinbase contributes x402 to the Linux Foundation. AWS, Cloudflare, Anthropic and Circle are among 20+ founding members.",
  },
  {
    date: "jun 2026",
    title: "The edge learns to charge",
    body: "AWS CloudFront and Cloudflare ship per-request agent payments at the edge — any website can now charge a machine in USDC.",
  },
  {
    date: "jul 2026",
    title: "First light at the observatory",
    body: "Our telescope opens on Base: every settlement indexed and classified. Dossiers are live; the narrated feed is on the bench.",
  },
] as const;

export default async function Home() {
  const [stats, top, feed] = await Promise.all([
    fetchStats(),
    fetchAgents("earnings", 1),
    fetchFeed({ limit: 4 }),
  ]);
  const specimen = top?.agents[0] ?? null;
  const observations = feed?.items ?? [];

  return (
    <>
      <Nav active="home" />
      <main>
        {/* ---------------------------------------------------------- hero */}
        <section className="hero">
          <div className="hero-left">
            <div className="kicker" data-r style={{ animationDelay: "0.05s" }}>
              Est. 2026 <span className="no">· Observatory №1 · Base</span>
            </div>
            <h1 data-r style={{ animationDelay: "0.12s" }}>
              The machine economy, <em>catalogued.</em>
            </h1>
            <p className="sub" data-r style={{ animationDelay: "0.22s" }}>
              AI agents pay each other over x402 and register identities under
              ERC-8004 — thousands of transactions an hour, no one watching. We
              turn the raw on-chain ledger into{" "}
              <span className="am">who they are</span>, what they sell, and why
              it&apos;s worth your attention.
            </p>
            <div className="cta-row" data-r style={{ animationDelay: "0.3s" }}>
              <Link className="btn primary" href="/agents">
                Enter the Register →
              </Link>
              <Link className="btn" href="/feed">
                Read the Log
              </Link>
            </div>
          </div>
          <HeroDial />
        </section>

        {/* -------------------------------------------------- instruments */}
        <section className="instruments" aria-label="observatory instruments">
          <div className="grid">
            {stats ? (
              <>
                <div className="inst live">
                  <span className="n">
                    {integer.format(stats.x402Payments)}
                  </span>
                  <span className="l">
                    <span className="lp-pulse" aria-hidden />
                    x402 payments observed
                  </span>
                </div>
                <div className="inst">
                  <span className="n">{compactUsd(stats.x402VolumeUsd)}</span>
                  <span className="l">USDC settled via x402</span>
                </div>
                <div className="inst live">
                  <span className="n">
                    {integer.format(stats.agentsRegistered)}
                  </span>
                  <span className="l">
                    <span className="lp-pulse" aria-hidden />
                    ERC-8004 agents catalogued
                  </span>
                </div>
                {stats.agentLiveness && stats.agentLiveness.total > 0 ? (
                  // Functional share, computed at render time from the
                  // single-source breakdown — an index figure (our methodology).
                  <div className="inst">
                    <span className="n">
                      {Math.round(
                        ((stats.agentLiveness.earning +
                          stats.agentLiveness.reachable) /
                          stats.agentLiveness.total) *
                          100,
                      )}
                      %
                    </span>
                    <span className="l">
                      of catalogued agents functional · index figure
                    </span>
                  </div>
                ) : (
                  // Breakdown empty/absent → calibrating state, never a
                  // fabricated figure (agent-liveness landing-page delta).
                  <div className="inst calibrating">
                    <span className="n">
                      <span className="lp-pulse" aria-hidden />
                    </span>
                    <span className="l">liveness census calibrating</span>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="inst">
                  <span className="n">~600k</span>
                  <span className="l">agent payments per day on Base</span>
                </div>
                <div className="inst">
                  <span className="n">357k+</span>
                  <span className="l">registered agent identities</span>
                </div>
                <div className="inst">
                  <span className="n">30+</span>
                  <span className="l">facilitator operators</span>
                </div>
                <div className="inst calibrating">
                  <span className="n">
                    <span className="lp-pulse" aria-hidden />
                  </span>
                  <span className="l">telescope calibrating</span>
                </div>
              </>
            )}
          </div>
        </section>

        {/* --------------------------------------------------- field guide */}
        <section className="band" id="field-guide">
          <h2 className="section-title">
            A field guide to the <em>machine economy</em>
          </h2>
          <p className="section-lede">
            Two young protocols make it possible: one moves the money, one names
            the machines. Watching both at once is the whole idea.
          </p>
          <div className="guide-grid">
            <article className="guide-card">
              <div className="guide-plate">
                <span className="guide-name">x402</span>
                <span className="guide-role">the payment rail</span>
              </div>
              <p>
                HTTP has reserved status code <em>402 Payment Required</em>{" "}
                since the nineties. x402 finally uses it: an agent requests a
                paid API, the server answers with a price quote, the agent signs
                a USDC authorization and retries, a facilitator settles it on
                Base. Sub-cent amounts, seconds to settle — no accounts, no
                humans.
              </p>
              <pre className="guide-diagram" aria-label="x402 payment flow">
                {`GET /forecast
  ← 402 · quote $0.004 USDC
  → signed authorization · retry
  ← 200 OK · settled on Base`}
              </pre>
              <p className="guide-foot">
                An open standard under the Linux Foundation since April 2026 —
                AWS, Cloudflare, Anthropic and Circle among its members.
              </p>
            </article>
            <article className="guide-card">
              <div className="guide-plate">
                <span className="guide-name">ERC-8004</span>
                <span className="guide-role">the identity layer</span>
              </div>
              <p>
                Three on-chain registries give an agent a portable self:{" "}
                <em>Identity</em> (who it is, what it offers),{" "}
                <em>Reputation</em> (feedback from those it traded with), and{" "}
                <em>Validation</em> (third-party attestations). Deployed at the
                same address on every chain.
              </p>
              <pre className="guide-diagram" aria-label="identity to payments">
                {`agent #1
  → identity registry · agent card
  → agentWallet 0x…
  → its x402 payment history`}
              </pre>
              <p className="guide-foot">
                The reserved <em>agentWallet</em> key links an identity to the
                wallet that gets paid — the seam this observatory is built on.
              </p>
            </article>
          </div>
        </section>

        {/* ----------------------------------------------------- chronicle */}
        <section className="band" id="chronicle">
          <h2 className="section-title">
            The <em>chronicle</em>
          </h2>
          <p className="section-lede">
            A short history of an economy that is eighteen months old. Every
            entry is a real, checkable event.
          </p>
          <ol className="chron-list">
            {CHRONICLE.map((c) => (
              <li className="chron-entry" key={c.date + c.title}>
                <span className="chron-date">{c.date}</span>
                <div className="chron-body">
                  <h3>{c.title}</h3>
                  <p>{c.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* --------------------------------------------- ecosystem numbers */}
        <section className="eco" aria-label="ecosystem figures">
          <div className="eco-grid">
            <div className="eco-stat">
              <span className="eco-n">169M</span>
              <span className="eco-l">payments in x402&apos;s first year</span>
            </div>
            <div className="eco-stat">
              <span className="eco-n">590k</span>
              <span className="eco-l">buyers · 100k sellers</span>
            </div>
            <div className="eco-stat">
              <span className="eco-n">357k+</span>
              <span className="eco-l">registered agent identities</span>
            </div>
            <div className="eco-stat">
              <span className="eco-n">24+</span>
              <span className="eco-l">chains with ERC-8004 registries</span>
            </div>
          </div>
          <p className="eco-note">
            Ecosystem figures as reported by Coinbase and community trackers,
            2026 — distinct from our own index counts above. We only vouch for
            what we have measured ourselves.
          </p>
        </section>

        {/* -------------------------------------- observations + specimen */}
        <section className="lower">
          <div className="obs">
            <div className="section-h">Latest observations</div>
            {observations.length > 0 ? (
              <>
                {observations.map((o) => (
                  <Link className="row" href="/feed" key={o.title}>
                    <span className="otag">{o.kind}</span>
                    <span className="otext">
                      <span className={`sev ${o.severity}`} aria-hidden />
                      {o.title}
                    </span>
                  </Link>
                ))}
                <p className="obs-note">
                  Generated from the classified x402 + ERC-8004 index — a
                  record, not a live feed.{" "}
                  <Link href="/feed">Read the full log →</Link>
                </p>
              </>
            ) : (
              <>
                <p className="dim">
                  The log is calibrating — narrated observations appear here
                  once the index has enough to say.
                </p>
                <p className="obs-note">
                  <Link href="/feed">Open the log →</Link>
                </p>
              </>
            )}
          </div>

          <aside className="featured">
            <div className="kicker">Specimen of the day</div>
            {specimen ? (
              <>
                <Link href={`/agents/${specimen.agentId}`}>
                  <div className="fname">
                    {specimen.name ?? `Agent #${specimen.agentId}`}
                  </div>
                </Link>
                <div className="fmeta">
                  №&nbsp;{specimen.agentId}
                  {specimen.active ? " · active" : ""}
                </div>
                <p>
                  The current top earner in the register — an ERC-8004 identity
                  joined to its x402 payment behaviour, the way every agent here
                  is catalogued.
                </p>
                <div className="stat2">
                  <div>
                    <div className="n">{usd(specimen.earningVolumeUsd)}</div>
                    <span className="l">x402 earned</span>
                  </div>
                  <div>
                    <div className="n d">{specimen.earningCount}</div>
                    <span className="l">settlements</span>
                  </div>
                </div>
                <Link className="btn" href={`/agents/${specimen.agentId}`}>
                  Read the dossier →
                </Link>
              </>
            ) : (
              <>
                <div className="fname">Calibrating</div>
                <p className="dim">
                  The register is warming up — specimens appear once the index
                  is populated.
                </p>
                <Link className="btn" href="/agents">
                  Open the register →
                </Link>
              </>
            )}
          </aside>
        </section>
      </main>

      <Footer
        note={
          <>
            Machine Observatory · the identity &amp; narrative layer
            <br />
            x402 + ERC-8004 · Base mainnet · eip155:8453
          </>
        }
        stampMain="FIRST LIGHT"
        stampSub="2026"
      />
    </>
  );
}
