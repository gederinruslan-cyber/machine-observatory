import Link from "next/link";

import { Footer } from "../components/Footer";
import { Nav } from "../components/Nav";
import { type FeedItem, fetchFeed } from "../lib/feed";

export const dynamic = "force-dynamic";

const PAGE = 25;

// Filter chips (feed spec: "The page SHALL offer kind filters"). Order and labels
// follow design/feed.html; each maps to a real observation kind (?kind=).
const FILTERS: { label: string; kind?: string }[] = [
  { label: "All observations" },
  { label: "Newcomers", kind: "newcomer" },
  { label: "Anomalies", kind: "anomaly" },
  { label: "Earnings", kind: "earnings" },
  { label: "Registrations", kind: "registration" },
];

// Short, honest method notes in the marginalia column — editorial voice about how
// the observation is derived, never a fabricated fact.
const MARGINALIA: Record<string, { label: string; note: string }> = {
  registration: {
    label: "obs. note",
    note: "Identity precedes commerce. The wallets follow the names.",
  },
  newcomer: {
    label: "obs. note",
    note: "First sighting above the earnings line. Whether it holds is the story.",
  },
  earnings: {
    label: "method",
    note: "One settlement, read from calldata. The ledger is the source.",
  },
  anomaly: {
    label: "method",
    note: "Superset indexing. The ledger is immutable; interpretation is a join.",
  },
};

const sevClass = (s: string) => (s === "hi" || s === "pos" ? s : "");

function when(iso: string): { time: string; date: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { time: "—", date: "" };
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    time: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`,
    date: `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} · ${d.getUTCFullYear()}`,
  };
}

/** Render a compact set of ref chips; agent refs link to the dossier. */
function RefTags({ refs }: { refs: Record<string, unknown> }) {
  const entries = Object.entries(refs)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .slice(0, 3);
  if (entries.length === 0) return null;
  return (
    <div className="log-tags">
      {entries.map(([k, v]) => {
        const text = `${k} · ${String(v)}`;
        if (k === "agentId") {
          return (
            <Link key={k} href={`/agents/${String(v)}`}>
              agent · {String(v)}
            </Link>
          );
        }
        return <span key={k}>{text}</span>;
      })}
    </div>
  );
}

function Entry({ item, idx }: { item: FeedItem; idx: number }) {
  const w = when(item.occurredAt);
  const m = MARGINALIA[item.kind];
  return (
    <article
      className={`log-entry ${sevClass(item.severity)}`}
      data-r
      style={{ animationDelay: `${Math.min(idx, 8) * 0.05}s` }}
    >
      <div className="log-node" aria-hidden />
      <div className="log-when">
        <b>{w.time}</b>
        {w.date}
      </div>
      <div className="log-body">
        <div className="log-etype">{item.kind}</div>
        <h2>{item.title}</h2>
        <p>{item.body}</p>
        <RefTags refs={item.refs} />
      </div>
      {m ? (
        <aside className="log-margin">
          <span className="log-ml">{m.label}</span>
          {m.note}
        </aside>
      ) : (
        <aside className="log-margin" aria-hidden />
      )}
    </article>
  );
}

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; offset?: string }>;
}) {
  const sp = await searchParams;
  const active = FILTERS.some((f) => f.kind === sp.kind) ? sp.kind : undefined;
  const offset = Math.max(Number(sp.offset ?? 0) || 0, 0);

  const feed = await fetchFeed({ kind: active, limit: PAGE, offset });
  const items = feed?.items ?? [];
  const hasMore = items.length === PAGE;

  const filterHref = (kind?: string) => (kind ? `/feed?kind=${kind}` : "/feed");

  return (
    <>
      <Nav active="log" />
      <main>
        <section className="reg-head">
          <div className="kicker">The Log · observations, narrated</div>
          <h1>
            The Observation <em>Log</em>
          </h1>
          <p className="sub">
            Not charts — sentences. The machine economy never sleeps and never
            tweets, so we keep the record: newcomers, anomalies, and the quiet
            movements of money between agents, told in plain language.
          </p>
        </section>

        <div className="log-filters" role="tablist" aria-label="filter">
          {FILTERS.map((f) => (
            <Link
              key={f.label}
              className={`log-f${f.kind === active ? " on" : ""}`}
              href={filterHref(f.kind)}
              aria-current={f.kind === active ? "page" : undefined}
            >
              {f.label}
            </Link>
          ))}
        </div>

        {feed === null ? (
          <div className="page-offline">
            <p>
              The telescope is calibrating — the observation log is unavailable.
              Check back shortly.
            </p>
          </div>
        ) : items.length === 0 ? (
          <div className="page-offline">
            <p>
              No observations yet{active ? " of this kind" : ""}. The log fills
              as the index has more to say — deterministically, from real
              on-chain events.
            </p>
          </div>
        ) : (
          <section className="log">
            {items.map((it, i) => (
              <Entry key={`${it.title}-${i}`} item={it} idx={i} />
            ))}
          </section>
        )}

        {(hasMore || offset > 0) && (
          <div className="log-more">
            {offset > 0 && (
              <Link
                className="btn"
                href={
                  offset - PAGE > 0
                    ? `${filterHref(active)}${active ? "&" : "?"}offset=${offset - PAGE}`
                    : filterHref(active)
                }
              >
                ← Newer
              </Link>
            )}
            {hasMore && (
              <Link
                className="btn"
                href={`${filterHref(active)}${active ? "&" : "?"}offset=${offset + PAGE}`}
              >
                Load earlier observations →
              </Link>
            )}
          </div>
        )}
      </main>

      <Footer
        note={
          <>
            The Log · a narrated record of the machine economy
            <br />
            derived from classified x402 + ERC-8004 events · Base mainnet
          </>
        }
        stampMain="ON WATCH"
        stampSub="24 / 7"
      />
    </>
  );
}
