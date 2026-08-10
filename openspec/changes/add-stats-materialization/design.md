## Context

`/stats` reads `v_stats` + `v_commerce_breakdown` + `v_agent_stats`; the first
two scan the full classified settlement set (1.95M rows post-backfill) on
every request (~6s observed). The aggregates only change when the indexer
appends settlements or worker jobs refresh interpretations. The repo already
has two patterns for derived data: worker-rewritten enrichment tables
(commerce_class, agent_operator) and plain views. Materialized views are the
missing third: computed once, read in milliseconds, refreshed on job cadence.

Constraints:
- API stays read-only over the `views` schema.
- Migrations replay on every worker startup — creation must be idempotent and
  guarded (source views may be absent on a fresh DB before Ponder runs).
- The audit paths (reality sensor, x402scan reconcile) must keep reading live
  views: a cache must never become the thing we verify against itself.
- Landing page's 1.5s fetch budget is a product requirement, not a knob to
  raise.

## Goals / Non-Goals

**Goals:**
- `/stats` under 100ms at 2M+ settlements.
- Cached figures identical to the live views as of `refreshed_at` — same
  queries, materialized.
- Staleness always inspectable (`refreshed_at` in every cache, `refreshedAt`
  in the API payload).
- Refresh ordered after classification in the daily run + an hourly tick.

**Non-Goals:**
- Incremental/streaming aggregation (full re-aggregation is seconds — fine at
  this scale and orders of magnitude below the daily cadence).
- Caching genuinely fast surfaces (feed, profiles).
- HTTP-layer caches or CDN semantics.

## Decisions

### Decision: Postgres materialized views in `views`, named `mv_*`
`views.mv_stats`, `views.mv_commerce_breakdown`, `views.mv_agent_stats`, each
defined as `SELECT ..., now() AS refreshed_at FROM <live view>`. Live views
stay untouched under their current names as the audit path.
*Why:* native atomic refresh, zero bespoke rewrite code, lives in the schema
the API already reads. Renaming live views to make `v_stats` the cache was
rejected: `CREATE OR REPLACE VIEW` cannot change a view into a matview and
replayed migrations would fight the rename (the 012-ordering lesson).

### Decision: Guarded creation, `REFRESH ... CONCURRENTLY` where possible
Migration creates matviews only when source views exist (same DO-block guard
as sibling migrations) using `IF NOT EXISTS`. Single-row matviews get a unique
index on a constant so `REFRESH MATERIALIZED VIEW CONCURRENTLY` works (readers
never block); the breakdown matview gets a unique index on `commerce_class`.
*Why:* concurrent refresh keeps the API responsive during refresh; the guard
preserves fresh-DB startup behavior.

### Decision: Refresh as a worker job step, end of daily run + hourly tick
`refreshStatsCache()` runs REFRESH on all three, soft-failing per matview
(absent matview logs a warning, never crashes the worker). Wired last in the
daily job sequence (after observe) and on an hourly cron.
*Why:* after classification/probe/cluster so caches include the newest
interpretations; hourly bounds staleness from continuous live indexing in
production. *Alternative rejected:* refresh-on-write triggers — ties cache
cost to indexer write path, exactly the coupling the architecture forbids.

### Decision: API reads caches for every aggregate on the stats payload
Stats service switches all five aggregate reads (stats, commerce breakdown,
agent counts, liveness breakdown, operator concentration) to the `mv_*`
counterparts; `refreshedAt` (nullable ISO string, the max across all caches
feeding the payload) joins the response. The liveness/operator aggregates were
initially assumed cheap but measurement showed they transitively re-aggregate
the attribution join (~1.8s at 1.95M rows), and the agents list compounded
three such joins (~5s per page). The shared dependency — v_agent_activity —
is materialized (mv_agent_activity, refreshed first since the other caches
read views that join it) and the list/liveness/operator views join the cache;
the live v_agent_payments/v_agent_activity remain the audit path and the
profile endpoint's per-agent read. On empty/absent caches the service returns
the existing zero shapes (landing renders calibrating — honest, and true: the
cache has genuinely not been computed yet).
*Why:* smallest change that meets the budget; zeros-on-absent mirrors the
established degradation pattern.

## Risks / Trade-offs

- [Cached figures lag live indexing by up to an hour] → `refreshed_at` makes
  the lag inspectable; landing figures are counts where hour-lag is
  immaterial; audit paths read live views.
- [Cache and live views could drift if defined independently] → matviews are
  defined as SELECT * over the live views themselves, so a view fix (e.g. the
  attribution-join rewrite) propagates on next refresh by construction.
- [REFRESH cost grows with data] → full refresh is the same scan `/stats` used
  to do per request — once per hour instead of per page view. If it ever
  exceeds the hourly tick, incremental aggregation becomes its own change.
- [First request after a fresh deploy sees zeros until the first refresh] →
  the worker refreshes at startup migrations + RUN_ON_STARTUP; the calibrating
  state covers the sub-minute window honestly.
- [CONCURRENTLY requires unique indexes and a populated matview] → first
  refresh after creation is non-concurrent (fast on first data), then
  concurrent; the job handles both.

## Migration Plan

1. Migration 020: guarded creation of the three matviews + unique indexes.
2. Worker: `refreshStatsCache()` job step; wire end-of-daily + hourly cron;
   refresh once at startup after migrations.
3. API: stats service reads `mv_*`; add `refreshedAt`; update mocked + real
   e2e lanes.
4. CI: integration seed sequence refreshes the matviews after fixtures so the
   real-DB lane reads populated caches.
5. Validate: time `/stats` locally over the 1.95M-row dataset (<100ms), landing
   page shows live figures again; reviewers.

Rollback: drop the matviews and revert the service to live views — the live
views were never modified.

## Open Questions

- Hourly tick vs 15-minute: start hourly (matches "counts, not tickers"
  product voice); tighten later if the feed/landing needs fresher numbers.
