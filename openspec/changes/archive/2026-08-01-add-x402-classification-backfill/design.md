## Context

The settlement-indexing spine is live: Ponder writes a superset of USDC `AuthorizationUsed`
settlements to a chain-facts `settlements` table (each row carrying `tx_from`), and the worker
syncs `enrichment.facilitator_wallets` daily from the x402scan `facilitators` package. What is
missing is the interpretation layer the architecture spec always intended: the *join-time*
classification that turns the raw superset into x402 figures, plus the ~18 months of pre-head
history that live-near-head indexing skips.

Binding constraints (from `openspec/specs/architecture` and CLAUDE.md):

- **Superset indexing with join-time classification** — `is_x402` is a join against
  `facilitator_wallets`, never an index-time filter or an indexer-written column.
- **Two schema domains** — Ponder owns immutable chain facts; the worker owns the `enrichment`
  schema; product reads are SQL views. Derived interpretations are views/derived tables only.
- **Deterministic handlers** — no new work in Ponder handlers; all off-chain logic in the worker.
- **API decoupled + read-only** — the API reads a stable `views` schema; it never writes.
- **Chain-agnostic keys** — CAIP-2 `chain_id` on every row; joins are `(chain_id, address)`.
- **Historical backfill via one-shot extraction** — a read-only `payments_archive`, no recurring
  vendor dependency; archive + live presented as one continuous dataset.
- Chain constants trace to `docs/research/x402-onchain-anatomy.md`.

Current DB reality (verified against code): Ponder stores `t.bigint()` as `numeric(78,0)`; in
local dev the settlements table lives in `public`; the API drizzle schema reads it directly for
now with a note that it should move behind the stable views schema.

## Goals / Non-Goals

**Goals:**

- Read-time `is_x402` classification via a `views`-schema join against `facilitator_wallets`.
- A worker-owned `enrichment.commerce_class` derived table (real / speculation / wash / unknown)
  refreshable without re-indexing.
- API `/stats` reporting classified x402 figures (count, USDC volume, unique buyers/sellers/
  facilitators) plus a commerce-class breakdown endpoint; raw superset counts kept as diagnostics.
- A one-shot extraction seeding a read-only `payments_archive` with full Base history, unioned
  seam-free with live settlements in the views.
- A worker reconciliation monitor vs. x402scan public totals (>1% alert).

**Non-Goals:**

- ERC-8004 identity/agent indexing and agent profiles (separate change; classification here is
  address-level, not agent-level).
- Resource/endpoint attribution (`payTo` → Bazaar resource) — off-chain join deferred.
- Permit2 / ERC-7710 settlement decoding beyond what the existing decode path already yields;
  `is_x402` is sender-based and already survives those paths.
- A production alerting transport — the monitor emits a structured alert record/log; wiring it to
  a pager is out of scope.
- Real-time streaming stats; `/stats` stays request-time SQL over the views (cached if needed).

## Decisions

### 1. `is_x402` as a view join, `commerce_class` as a refreshed derived table

Two different shapes for two different cost profiles. `is_x402` is a cheap deterministic equijoin
(`tx_from` ∈ `facilitator_wallets`), so it lives in a pure SQL view (`views.v_x402_payments`) and
is always live — a facilitator-wallet edit retro-labels history on the next read, exactly as the
architecture spec's "facilitator wallet batch added" scenario requires. `commerce_class` needs
graph/loop analysis (wash detection) that is too expensive per-read, so it is a worker-computed
table (`enrichment.commerce_class`, keyed by settlement id) that the view LEFT JOINs; rows with
no classification row read as `unknown`. *Alternative rejected:* materializing `is_x402` too — it
would need a refresh job and could go stale against `facilitator_wallets`, reintroducing the
staleness the join-classification rule exists to prevent.

### 2. Stable `views` schema, and the API moves to read it

Introduce a `views` schema owned by the worker migrations: `views.v_settlements` (union of
archive + live), `views.v_x402_payments` (adds `is_x402`, `commerce_class`), and aggregate views
backing the API. The API drizzle schema repoints from `public.settlements` to `views.*`, honoring
"API reads through the views schema." This also decouples the API from where Ponder physically
writes (public vs. per-deployment schema), enabling the spec's zero-downtime view-flip later.
*Alternative rejected:* API computes the join in drizzle — pushes interpretation into the read
service, duplicating logic the views should own and blocking reuse by the digest/feed later.

### 3. `commerce_class` v1: transparent, conservative rules

First iteration favors explainability over recall (we can tighten later via refresh). Rules,
computed by the worker over the x402 settlement set:

- `wash` — cyclic/bidirectional flows: buyer and seller roles swap between the same address pair
  within a short window, or short payment cycles (A→B→A / A→B→C→A) net-neutralizing value.
- `speculation` — high-fan-in-to-one-seller bursts consistent with pay-to-mint frenzies (the PING
  pattern), i.e. many distinct buyers paying an identical amount to one seller in a tight window.
- `real` — x402 settlement not matching a speculation/wash pattern.
- `unknown` — not yet evaluated (no classification row).

Thresholds live in one worker config module (not scattered), so a rule change is a single-file +
refresh. This is heuristic and *will* have false positives/negatives — acceptable because the
spec makes reclassification cheap, and the breakdown is labeled as our interpretation.

### 4. Backfill via HyperSync one-shot into `payments_archive`

Use a HyperSync client script (`apps/worker/scripts/`, run manually/once) that filters USDC
`AuthorizationUsed` logs by topic0 (`0x98de…10a5`) over Base from the USDC deploy era, joins the
transaction to recover `tx_from`, and bulk-inserts into `payments_archive` with the same
classification-ready columns as `settlements`. Chosen over SQD Portal for a lighter client and
direct topic+block-range filtering; the script is provider-swappable because nothing else depends
on it. The archive is `payments_archive` in its own schema, marked read-only by convention
(seed-only writer) and never touched by Ponder. *Alternative rejected:* backfilling *through*
Ponder from genesis — slow, RPC-heavy, and violates "start near head."

### 5. Seam-free union by settlement identity

`views.v_settlements = payments_archive ∪ settlements`, deduplicated on `(chain_id, tx_hash,
log_index)` (the settlement id shape the indexer already uses). Live indexing starts at a chosen
`LIVE_START_BLOCK`; the archive covers `[genesis, archive_end_block]` with deliberate overlap
past `LIVE_START_BLOCK` so there is no gap, and the dedup guarantees no double-count in the
overlap. A `SELECT` reconciliation test asserts count continuity across the seam block on real
data.

### 6. `/stats` shape change is a clean break

The current DTO (`settlements`, `decodedPct`, `uniqueSenders`) becomes a richer object:
`x402Payments`, `x402VolumeUsd`, `uniqueBuyers`, `uniqueSellers`, `uniqueFacilitators`,
`realCommercePayments`, `realCommerceVolumeUsd`, and a nested `diagnostics` block preserving raw
`indexedSettlements`/`decodedPct`/`uniqueSenders`. The landing page's `fetchStats` and stats
strip update in the same change. Since there is no external API consumer yet, a versioned
`/v2/stats` is unnecessary overhead — a direct shape change plus updated e2e tests is cleaner.

## Risks / Trade-offs

- **Facilitator false positives** (a facilitator wallet doing unrelated USDC transfers counts as
  x402) → accepted, matching x402scan's own model; the reconciliation monitor bounds drift to
  <1% of x402scan, catching systematic error.
- **`commerce_class` heuristic is wrong sometimes** → mitigated by cheap refresh, conservative
  default (`real` only when no pattern matches, `unknown` when unevaluated), and labeling the
  breakdown as our interpretation, not ground truth.
- **Seam double-count or gap from a mis-chosen boundary** → mitigated by intentional overlap +
  identity dedup, plus a real-data continuity test across the seam block in CI-eligible fixtures.
- **Archive extraction drift vs. live decode** (archive rows decoded differently than Ponder) →
  mitigated by reusing the same `decode.ts` logic path for archive rows where calldata is present
  and flagging `needs_receipt` identically; buyer/seller/amount semantics stay identical.
- **`numeric(78,0)` volume sums overflow JS number** → API returns volume as a string (or scaled
  decimal) and formats to USDC; never coerces atomic sums to JS `number`.
- **`views` schema flip vs. local `public` dev** → views are defined over whichever schema holds
  the live table via a single search_path/config point, so local and prod differ only in config.

## Migration Plan

1. Add worker migration(s): `payments_archive` table, `enrichment.commerce_class` table, and the
   `views` schema (`v_settlements`, `v_x402_payments`, stats aggregate views). Idempotent
   (`IF NOT EXISTS`), applied on worker startup like the existing facilitator migration.
2. Land the HyperSync one-shot seed script; run it out-of-band to populate `payments_archive`
   (not part of app startup).
3. Land the worker `commerce-class` job and `x402scan-reconcile` monitor alongside facilitator
   sync; schedule with the existing job runner.
4. Repoint the API drizzle schema to `views.*`, change the `/stats` DTO/service, add the
   commerce-breakdown endpoint, update e2e tests (mocked + real-DB lanes).
5. Update the web stats strip to the new shape.
6. Rollback: the views/tables are additive; reverting the API to read `public.settlements` and
   the old DTO restores prior behavior. `payments_archive` can be dropped without affecting live
   indexing (only all-time figures shrink to near-head).

## Open Questions

- **Extraction provider**: HyperSync (assumed) vs. SQD Portal — confirm HyperSync Base coverage
  back to the USDC settlement era and rate/cost for a one-shot pull.
- **`archive_end_block` / `LIVE_START_BLOCK`**: pick the concrete boundary and overlap width from
  the indexer's actual start block before seeding.
- **x402scan public total source**: which x402scan surface (public API vs. scraped figure) the
  reconciliation monitor reads, and at what cadence.
- **`commerce_class` window/thresholds**: concrete time windows and fan-in counts for the wash
  and speculation rules — tune against the known PING episode as a labeled fixture.
