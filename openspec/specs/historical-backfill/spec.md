# historical-backfill Specification

## Purpose

Seed full Base history of USDC settlements once, so live indexing can start near head without
losing history, and present the archived and live data as one continuous dataset with no gap or
double-count at the seam. Guarantee no recurring dependency on the extraction provider, and
reconcile the combined dataset against x402scan public totals.

## Requirements

### Requirement: One-shot historical extraction into a read-only archive

The system SHALL seed full Base history of USDC settlements (from ~2024-12) via a one-time
sender/topic-filtered extraction (HyperSync or SQD Portal) into a read-only `payments_archive`
table, so live indexing can start near head without losing history. The extraction filter SHALL
use only chain constants traceable to `docs/research/x402-onchain-anatomy.md` (USDC address,
`AuthorizationUsed`/`Transfer` topics, facilitator senders). The archive SHALL introduce no
recurring dependency on the extraction provider: after seeding, no runtime component SHALL
require the provider, and switching or removing it SHALL affect only the one-shot seed script.

#### Scenario: Archive seeded once, no runtime dependency

- **WHEN** the one-shot extraction completes and seeds `payments_archive`
- **THEN** the API, indexer, and worker serve and classify data with no calls to the extraction
  provider, and the provider can be removed without affecting them

#### Scenario: Archive is read-only after seed

- **WHEN** any component other than the one-shot seed attempts to write `payments_archive`
- **THEN** the write is rejected (the table is treated as immutable post-seed)

#### Scenario: Archive rows carry classification-ready fields

- **WHEN** an archived settlement is inspected
- **THEN** it carries CAIP-2 `chain_id`, `tx_from`, buyer, seller, amount, block number, block
  timestamp, and tx hash — the same fields the live classification join requires

### Requirement: Seam-free union of archive and live

The classification views SHALL present `payments_archive` and live-indexed settlements as one
continuous dataset with no gap and no overlap at the seam: every settlement in the block range
covered by the archive SHALL appear exactly once, and the union SHALL be deduplicated on the
settlement identity (`chain_id`, `tx_hash`, `log_index`). All-time aggregates SHALL be computed
over the union.

#### Scenario: All-time leaderboard spans the seam

- **WHEN** an all-time figure (e.g. total x402 volume) is queried
- **THEN** the result reflects the union of archived and live settlements with no gap or overlap
  at the archive/live boundary block

#### Scenario: Overlapping block indexed by both sources counted once

- **WHEN** a settlement falls in a block covered by both the archive seed and live indexing
- **THEN** it is counted exactly once in every view and aggregate (deduplicated on settlement
  identity)

### Requirement: Reconciliation against x402scan public totals

The system SHALL run a worker monitor that compares the classified x402 settlement count over
the combined archive+live dataset against x402scan public totals and SHALL raise an operator
alert when they diverge by more than 1%, reporting the divergent block range. The monitor SHALL
be read-only with respect to chain-fact and archive tables.

#### Scenario: Divergence beyond threshold alerts

- **WHEN** the classified x402 count diverges from the x402scan public total by more than 1%
- **THEN** the monitor raises an operator alert naming the divergent block range

#### Scenario: Within-threshold reconciliation is silent

- **WHEN** the classified x402 count is within 1% of the x402scan public total
- **THEN** the monitor records the check and raises no alert
