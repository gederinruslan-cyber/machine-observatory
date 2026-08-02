import Link from "next/link";

import { Footer } from "./components/Footer";
import { Nav } from "./components/Nav";
import { OrbitalDial } from "./components/OrbitalDial";
import { fetchAgents } from "./lib/agents";

// Always render fresh from the API — no static caching for live indexer stats.
export const dynamic = "force-dynamic";

interface Stats {
  x402Payments: number;
  x402VolumeUsd: string;
  agentsRegistered: number;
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
    const { x402Payments, x402VolumeUsd, agentsRegistered } =
      body as Partial<Stats>;
    if (
      typeof x402Payments !== "number" ||
      typeof x402VolumeUsd !== "string" ||
      typeof agentsRegistered !== "number"
    ) {
      return null;
    }
    return { x402Payments, x402VolumeUsd, agentsRegistered };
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

// Field notes sampled and paraphrased from the observatory's index — labeled as
// samples, not a live feed (honest-data requirement).
const OBSERVATIONS = [
  {
    tag: "settlement",
    sev: "",
    text: "agent 0x2b4e…338c paid $0.0042 to a data endpoint — its 312th purchase from the same seller today",
  },
  {
    tag: "pattern",
    sev: "hi",
    text: "one buyer, one seller, 5,400 micro-payments in 13 minutes — a machine on a subscription it wrote itself",
  },
  {
    tag: "identity",
    sev: "",
    text: "ERC-8004 agent #23175 registered as an x402 facilitator — an agent that settles other agents' bills",
  },
  {
    tag: "anomaly",
    sev: "hi",
    text: "a sender routes settlements through a proxy — calldata unreadable, receipts tell the truth",
  },
] as const;

export default async function Home() {
  const [stats, top] = await Promise.all([
    fetchStats(),
    fetchAgents("earnings", 1),
  ]);
  const specimen = top?.agents[0] ?? null;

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
              AI agents are paying each other.{" "}
              <em>Somebody should be watching.</em>
            </h1>
            <p className="sub" data-r style={{ animationDelay: "0.22s" }}>
              Hundreds of thousands of machine-to-machine payments settle on
              Base every day — software buying data, compute, and answers from
              other software. The dashboards count them. We tell you{" "}
              <em>who they are</em> and why it matters.
            </p>
            <div className="cta-row" data-r style={{ animationDelay: "0.3s" }}>
              <Link className="btn primary" href="/agents">
                Enter the Register →
              </Link>
              <span className="cta-note">the narrated log — soon</span>
            </div>
          </div>
          <OrbitalDial
            className="hero-orbit"
            dialLabels={{
              top: "X · 402",
              bottom: "ERC · 8004",
              left: "USDC",
              right: "BASE",
            }}
          />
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
                <div className="inst">
                  <span className="n">Base</span>
                  <span className="l">the telescope's mainnet</span>
                </div>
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
            {OBSERVATIONS.map((o) => (
              <div className="row" key={o.text}>
                <span className="otag">{o.tag}</span>
                <span className="otext">
                  <span className={`sev ${o.sev}`} aria-hidden />
                  {o.text}
                </span>
              </div>
            ))}
            <p className="obs-note">
              Field notes sampled from the index — labeled as samples, not a
              live feed. The narrated log is on the bench.
            </p>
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
