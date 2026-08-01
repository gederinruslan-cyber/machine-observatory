## 1. Schema & migrations (worker-owned)

- [x] 1.1 Add migration creating the `views` schema and `payments_archive` schema/table (columns: `id`, `chain_id`, `tx_hash`, `log_index`, `block_number` numeric, `block_timestamp` numeric, `tx_from`, `authorizer`, `nonce`, `buyer`, `seller`, `amount` numeric, `decode_source`, `confidence`); idempotent `IF NOT EXISTS`, applied on worker startup like `001_facilitator_wallets.sql`
- [x] 1.2 Add migration creating `enrichment.commerce_class` (settlement `id` PK, `commerce_class` text check-constrained to `real|speculation|wash|unknown`, `classified_at` timestamptz, rule/version tag)
- [x] 1.3 Add migration creating `views.v_settlements` as the deduplicated union of `payments_archive` and the live settlements table, keyed on `(chain_id, tx_hash, log_index)` — one row per settlement identity
- [x] 1.4 Add migration creating `views.v_x402_payments` (LEFT JOIN `v_settlements` → `enrichment.facilitator_wallets` on lowercased `tx_from` + `chain_id` for `is_x402`; LEFT JOIN `enrichment.commerce_class` for `commerce_class`, defaulting NULL → `unknown`)
- [x] 1.5 Add migration creating stats aggregate views backing the API (x402 count, x402 volume, distinct buyers/sellers/facilitators, commerce-class breakdown counts/volume, and raw superset diagnostics)
- [x] 1.6 Verify migrations apply cleanly against the local DB (`DATABASE_URL=postgresql://observatory:observatory@localhost:5439/observatory`) and re-apply idempotently

## 2. Historical backfill (one-shot extraction)

- [x] 2.1 Add a HyperSync (or SQD Portal) client dependency scoped to a seed script under `apps/worker/scripts/`; no runtime/app-startup dependency on it — implemented as a fetch-based HyperSync HTTP source (no native/runtime SDK; SQD-swappable) under `src/backfill/` so it gets typecheck/lint/test coverage while staying unimported by the worker entry point
- [x] 2.2 Implement `seed-payments-archive` script: topic-filter USDC `AuthorizationUsed` (topic0 `0x98de503528ee59b575ef0c0a2576a82497bfc029a5685b209e9ec333479b10a5`) on USDC `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` over Base `[genesis_era, archive_end_block]`, join tx for `tx_from`, decode calldata via the shared decode path, bulk-insert into `payments_archive`
- [x] 2.3 Choose and document `archive_end_block` / `LIVE_START_BLOCK` with deliberate overlap so the seam has no gap; encode as script/config constants
- [x] 2.4 Enforce archive read-only-after-seed (revoke/guard writes outside the seed script) and confirm every archived row carries the classification-ready fields
- [x] 2.5 Add a real-data continuity test asserting `v_settlements` has no gap and no double-count across the seam block (dedup on settlement identity)

## 3. Real-commerce classifier (worker)

- [x] 3.1 Add a `commerce-class` config module holding wash/speculation windows and thresholds in one place
- [x] 3.2 Implement the `commerce-class` worker job: over the x402 settlement set, assign `wash` (cyclic/bidirectional swaps net-neutralizing value), `speculation` (high-fan-in pay-to-mint bursts, PING pattern), else `real`; upsert into `enrichment.commerce_class`; runnable as a refresh with no re-indexing
- [x] 3.3 Unit-test the classifier logic against fixtures including a labeled PING-style speculation burst and a wash loop (stubbed pg client, no live DB), asserting each class and the `real` default
- [x] 3.4 Verify a rules/threshold change re-run updates `enrichment.commerce_class` in place with chain-fact tables untouched (verified on real local data: minBuyers 20→10 flips 12 rows real→speculation, commerce_class stays 1496 rows, settlements stays 1514)

## 4. Reconciliation monitor (worker)

- [x] 4.1 Implement `x402scan-reconcile` job: read the classified x402 count over `v_x402_payments` (archive + live) and compare to the x402scan public total
- [x] 4.2 Raise a structured operator alert (record/log) naming the divergent block range when divergence > 1%; stay silent within threshold; remain read-only w.r.t. chain-fact and archive tables
- [x] 4.3 Unit-test the divergence threshold logic (>1% alerts, ≤1% silent) with stubbed inputs

## 5. API (classified figures)

- [x] 5.1 Repoint the API drizzle schema from `public.settlements` to the `views` schema; API reads views only, never chain-fact tables directly
- [x] 5.2 Change the `/stats` DTO/service to report `x402Payments`, `x402VolumeUsd`, `uniqueBuyers`, `uniqueSellers`, `uniqueFacilitators`, `realCommercePayments`, `realCommerceVolumeUsd`, and a nested `diagnostics` block (`indexedSettlements`, `decodedPct`, `uniqueSenders`); return volume as a string to avoid `numeric(78,0)` → JS number overflow
- [x] 5.3 Add a commerce-breakdown endpoint returning counts and USDC volume grouped by `commerce_class`
- [x] 5.4 Update API e2e tests (`/stats` + new endpoint) on both the mocked and real-DB lanes for the new shapes

## 6. Web (stats strip)

- [x] 6.1 Update `apps/web` `fetchStats` typing/validation and the live stats strip to the new `/stats` shape, preserving the graceful offline "calibrating" state

## 7. Verification & quality gates

- [x] 7.1 Trace every chain constant used (USDC address, `AuthorizationUsed`/`Transfer` topics, selectors, facilitator senders) to `docs/research/x402-onchain-anatomy.md` — runtime code imports all constants from `@observatory/shared` (already traced); the only literals are SQL comments and test fixtures, verified to match the research doc
- [~] 7.2 Cross-check classified x402 totals against public x402scan numbers (agrees-with-reality bar), documenting the seam and any accepted divergence — classification verified on the local near-head sample (is_x402 → 1496/1514, decodedPct 95.64% matches prior /stats) and the reconciliation monitor is implemented + unit-tested; the full-history cross-check against x402scan's real totals is an OPERATIONAL step that requires running `seed:archive` against a live HyperSync endpoint (deferred — no provider configured in this environment)
- [x] 7.3 Run `pnpm --filter @observatory/indexer codegen`, then `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format:check`, and `pnpm test:integration` against the local DB — all green
- [x] 7.4 Code-review pass invoking `spec-reviewer` (superset indexing, two schema domains, deterministic handlers, read-only API, CAIP-2 keys) and `chain-reviewer` (constants traced to docs/research) on the diff — both clean: spec-reviewer found no violations across all 6 architecture requirements; chain-reviewer verified 9 constants (keccak/EIP-55-checked), 0 wrong. Advisory (fixture tx-hash citation) applied
