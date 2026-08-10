## Why

The Aug-1 backfill made the dataset production-sized (1.95M settlements) and
`/stats` now takes ~6 seconds per request — every call re-aggregates the full
classification views. The landing page's honest-degradation budget (1.5s)
correctly gives up and renders the calibrating fallback, so the site shows no
live figures precisely now that the data is real. Headline aggregates change
on job cadence, not per request; recomputing them per request buys nothing.

## What Changes

- Add **cached headline aggregates**: materialized views in the `views` schema
  mirroring the live aggregate views — headline stats (`v_stats` shape),
  commerce breakdown, and agent counts — each carrying a `refreshed_at`
  timestamp so staleness is always inspectable.
- Add a **refresh step in the enrichment worker**: refreshes the caches at the
  end of the daily job run (after classification, so cached figures include
  the newest interpretations) plus an hourly refresh tick; re-runnable on
  demand like sibling jobs.
- Point the **API stats reads at the caches** (still read-only, still the
  `views` schema) and expose `refreshedAt` on the stats payload so consumers
  can render provenance. The liveness breakdown and operator concentration are cached too: measurement showed they transitively re-aggregate the full attribution join (~1.8s at 1.95M rows), not the ~1.7K-row scan assumed at proposal time.
- The live aggregate views remain untouched as the audit path (reality sensor,
  reconcile monitor, and any correctness check keep reading uncached views).

Non-goals: no API shape changes beyond the added `refreshedAt`; no caching of
per-agent or feed endpoints (already fast after the attribution-join fix); no
HTTP-layer caching (the DB cache is the single source); no change to the
classification views themselves.

## Capabilities

### New Capabilities

- `stats-cache`: cached single-source headline aggregates — materialization,
  refresh cadence and ordering, staleness provenance, and the API serving
  cached figures within the interactive budget.

### Modified Capabilities

<!-- none: x402-classification's "views or derived tables" and read-only API
     requirements remain satisfied; landing-page behavior is unchanged (its
     existing 1.5s budget is simply met again). -->

## Impact

- **New code**: migration adding the materialized views (guarded, replayed);
  worker refresh job; API stats service reads caches + `refreshedAt` DTO
  field; e2e test updates.
- **Modified code**: stats service/DTO, worker job wiring, CI fixture step
  (refresh caches after seeding so the integration lane reads populated
  caches).
- **No impact**: indexer, chain-fact schemas, archive, classification logic,
  liveness, operators, feed, reality sensor (audit path unchanged).
