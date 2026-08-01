## Why

The indexer records every USDC `AuthorizationUsed` settlement on Base as a raw superset, but
nothing turns that superset into a believable x402 number: there is no join against
`enrichment.facilitator_wallets`, so `/stats` can only report raw settlement counts and a
decoded-percentage — not "how many of these are real x402 payments." And because live indexing
starts near head, every number is missing the ~18 months of Base history (from ~2024-12) that
competitors already show. This change makes the observatory's headline numbers both *classified*
(x402 vs. noise, real commerce vs. speculation) and *complete* (all-time), which is the
credibility floor for everything downstream (profiles, feed, leaderboards).

## What Changes

- Add a **classification layer** as SQL views / derived tables in a stable `views` schema that
  join `settlements` chain-facts against `enrichment.facilitator_wallets` to derive `is_x402`
  (settlement whose `tx_from` is a known facilitator wallet) — computed at read time, never as
  an index-time filter or an indexer-written column (architecture: superset indexing + two
  schema domains).
- Add a **real-commerce classifier** producing a `commerce_class` (`real` | `speculation` |
  `wash` | `unknown`) as a worker-owned derived table in the `enrichment` schema, separating
  genuine service payments from speculation/wash loops (e.g. the PING pay-to-mint frenzy), so
  our numbers are believable where competitors count spam. Reclassification is a derived-table
  refresh requiring no re-indexing.
- **Update the API**: replace the raw `/stats` shape with x402-aware figures (x402 payment
  count, x402 volume in USDC, real-commerce count/volume, unique buyers/sellers/facilitators),
  keeping raw superset counts available as a diagnostic; add endpoint(s) for the commerce-class
  breakdown. The landing page's live stats strip consumes the new shape.
- Add a **one-time historical backfill**: a sender/topic-filtered extraction (HyperSync or SQD
  Portal) seeding a read-only `payments_archive` table with full Base history from ~2024-12, so
  the classification views present archive + live as one continuous dataset with no gap or
  overlap at the seam, and with no recurring dependency on the extraction provider.
- Add a **reconciliation monitor**: a worker job comparing classified x402 counts (archive +
  live) against x402scan public totals and flagging >1% divergence, per the architecture
  correctness-monitor requirement.

## Capabilities

### New Capabilities
- `x402-classification`: the read-time definition of an x402 settlement (facilitator-wallet
  join), the `commerce_class` real-commerce filter and its refresh semantics, the stable
  `views` schema joining chain-facts + enrichment, and the API surface exposing classified
  figures.
- `historical-backfill`: the one-shot extraction into a read-only `payments_archive`, the
  seam-free union of archive + live in the classification views, and the x402scan reconciliation
  monitor over the combined dataset.

### Modified Capabilities
<!-- None. This change implements the architecture spec's existing invariants
     (superset indexing with join-time classification, two schema domains,
     historical backfill via one-shot extraction, correctness monitors) at the
     product level; it does not alter those requirements. -->

## Impact

- **Schema**: new stable `views` schema (`v_settlements`, `v_x402_payments`, stats
  aggregates); new `enrichment.commerce_class` derived table + refresh job; new read-only
  `payments_archive` table + one-shot seed script. No change to Ponder-written chain-fact
  tables or handlers (they stay deterministic).
- **API** (`apps/api`): `/stats` response shape changes (**BREAKING** for the current
  DTO/consumer); new commerce-breakdown endpoint; drizzle schema reads the `views` schema
  instead of `public.settlements` directly.
- **Worker** (`apps/worker`): new `commerce-class` classification job and `x402scan-reconcile`
  monitor job alongside the existing facilitator sync; new migration(s) under
  `apps/worker/migrations/`.
- **Web** (`apps/web`): landing-page stats strip updated to the new `/stats` shape (graceful
  offline state preserved).
- **Chain constants**: USDC address, `AuthorizationUsed`/`Transfer` topics, and selectors all
  trace to `docs/research/x402-onchain-anatomy.md`; the extraction filter reuses them.
- **Dependencies**: a one-shot extraction tool (HyperSync client or SQD Portal) used only by
  the seed script — no runtime/recurring dependency.
