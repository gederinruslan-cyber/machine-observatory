# Reality-sensor golden range — provenance and derivation

Authored 2026-08-09. Backs `apps/worker/fixtures/reality-sensor/reference.json`
(reality-sensor spec: "Versioned reference figures with provenance") and the
committed raw fixture `apps/worker/fixtures/reality-sensor/golden-range.json`.
Every constant below is what `chain-reviewer` should trace reference-file and
fixture values against.

## Pinned range

| constant | value | why |
| --- | --- | --- |
| Chain (CAIP-2) | `eip155:8453` (Base mainnet) | single-chain scope of the indexer today |
| Start block (inclusive) | `48506300` | start of a closed, low-volume window whose rows were independently live-indexed locally on 2026-07-12, giving a third cross-check |
| End block (inclusive) | `48506399` | 100 blocks — large enough for meaningful aggregates (1084 settlements, 84 agents), small enough to hand-reconcile |
| Block timestamps | `1783801947`–`1783802145` (2026-07-11 UTC) | historical and immutable; sits inside archive territory below the live seam (`LIVE_START_BLOCK = 48509900`, `apps/worker/src/backfill/config.ts`) |

Chain constants reused from `docs/research/x402-onchain-anatomy.md` (already
verified there): USDC Base `0x833589fcd6edb6e08f4c7c32d4f71b54bda02913`,
`AuthorizationUsed` topic
`0x98de503528ee59b575ef0c0a2576a82497bfc029a5685b209e9ec333479b10a5`, EIP-3009
`transferWithAuthorization` selectors `0xe3ee160e` (v,r,s) and `0xcf092995`
(bytes signature).

## Reference figures (captured 2026-08-09)

| metric | value | external source | method |
| --- | --- | --- | --- |
| settlementCount | 1084 | base.blockscout.com | `module=logs&action=getLogs` for the AuthorizationUsed topic on USDC over the range (two ≤50-block windows to stay under the 1000-result cap); count of returned logs |
| uniqueAgentCount | 84 | base.blockscout.com | distinct low-20-byte `topics[1]` (the EIP-3009 authorizer — the paying agent wallet) across the same logs |
| usdcSettledVolume | 58930526 | base-rpc.publicnode.com (public Base JSON-RPC) | `eth_getTransactionByHash` for each of the 1082 unique txs behind the logs; keep txs with `to == USDC` and a `transferWithAuthorization` selector (1042 txs); sum the third ABI word (`value`) of the calldata — **without** using the repo's decode module |

Definitional alignment: `decodeSettlementCalldata` marks a settlement
`needs_receipt` (null amount) exactly when NOT (`to == USDC` AND selector
matches) — externally observable chain facts — so "sum of decoded amounts" and
the external derivation above measure the same thing by construction. The 42
`needs_receipt` events (40 router/batch txs, two carrying 2 events each)
contribute to settlementCount and uniqueAgentCount but not to volume, on both
sides.

Cross-checks at authoring time (all three matched exactly):

1. Blockscout logs API (count, agents) + publicnode calldata (volume) — the
   reference values above.
2. The local live-indexed rows (Ponder + `PONDER_RPC_URL_8453`, indexed
   2026-07-12) over the same range: 1084 / 84 / 58930526.
3. The committed fixture replayed through `mapToArchiveRow` → shared decode →
   archive → `views.v_x402_payments`: 1084 / 84 / 58930526, and byte-for-byte
   row equality against the live-indexed rows (0 mismatching rows).

Note on x402scan/8004scan: neither exposes block-range-scoped totals (their
public figures are cumulative or 30-day windows), so the range cross-check uses
Blockscout + public RPC — public explorers of record for the same chain facts.
x402scan remains the reference for the *production* correctness monitor
(`X402SCAN_TOTAL_URL`), which reconciles cumulative totals at head.

## Fixture capture

The committed fixture holds RAW `{block, tx, log}` triples (deliberately not
decoded rows) so the eval replays the real decode path on every run. Two capture
paths exist:

- `pnpm --filter @observatory/worker reality-sensor:capture` — the HyperSync
  path reusing `buildQuery`/`normalizeLog` from the backfill extraction source.
  As of 2026-08-09 HyperSync requires an API token
  (https://docs.envio.dev/docs/HyperSync/api-tokens); the repo's `HYPERSYNC_URL`
  has none, so this authoring pass could not use it. The script is kept for
  future re-pins once a token exists.
- This authoring pass assembled the identical triples from the Blockscout logs
  above joined with `eth_getTransactionByHash` (`hash`, `from`, `to`, `input`)
  from publicnode, sorted by `(block_number, log_index)`. Fidelity is proven by
  cross-check 3 above (byte-for-byte equality with independently live-indexed
  rows).

## Tolerances

- `settlementCount`, `uniqueAgentCount`: **0** — exact integers that matched
  external reality exactly at authoring; any drift is a regression (or an
  intentional pipeline change that must re-pin the reference in a reviewed
  diff).
- `usdcSettledVolume`: **0.001 (0.1%)** — absorbs only sub-0.1% slack in a
  future external re-derivation; strictly tighter than the production monitor's
  1% divergence bar. A legitimate change that moves volume (e.g.
  receipt-completion filling `needs_receipt` amounts) is SUPPOSED to trip the
  sensor and force an explicit re-pin.

## Findings from authoring (bugs the sensor caught before it ever ran in CI)

1. `mapToArchiveRow` stored viem's checksummed `buyer`/`seller` while Ponder's
   `t.hex()` lowercases live rows — a casing split across the archive/live seam
   that would double-count buyers/sellers in `count(DISTINCT ...)` stats. Fixed
   (lowercased in the mapper) and locked by the byte-for-byte cross-check.
   Operational note: an archive seeded BEFORE this fix retains checksummed
   buyer/seller (the read-only trigger and `ON CONFLICT DO NOTHING` mean the fix
   does not retro-apply); such deployments need a one-off `lower()` normalization
   or re-seed for the seam guarantee to hold on already-archived rows.
2. `archive.reject_unless_seeding()` returned `NEW`, which is NULL for DELETE —
   deletes were silently skipped even with `app.archive_seeding = 'on'`. Fixed
   with `RETURN COALESCE(NEW, OLD)`.
