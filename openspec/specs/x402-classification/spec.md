# x402-classification Specification

## Purpose

Turn the raw superset of indexed USDC settlements into believable x402 figures: read-time
classification of which settlements are x402 (facilitator-sent), a real-commerce filter
separating genuine service payments from speculation and wash loops, and an API that surfaces
these classified figures — all as views/derived tables over chain facts + enrichment, never as
columns written by the indexer.

## Requirements

### Requirement: x402 classification is a read-time facilitator join

The system SHALL classify an indexed settlement as x402 by joining its `tx_from` against the
worker-owned `enrichment.facilitator_wallets` table on matching `chain_id`, exposing the result
as an `is_x402` boolean in a stable `views`-schema view. Classification SHALL be computed at read
time only; no component SHALL write an `is_x402` column onto Ponder-managed chain-fact tables,
and the indexer SHALL NOT filter settlements by sender at index time. EVM addresses SHALL be
compared lowercased to match the sync convention.

#### Scenario: Facilitator-sent settlement is x402

- **WHEN** a settlement's `tx_from` (lowercased) matches an `enrichment.facilitator_wallets`
  row with the same `chain_id`
- **THEN** the settlement appears with `is_x402 = true` in the classification view

#### Scenario: Non-facilitator settlement is not x402

- **WHEN** a settlement's `tx_from` has no matching facilitator wallet for its chain
- **THEN** the settlement appears with `is_x402 = false` and is excluded from x402 aggregates

#### Scenario: Facilitator wallet added retroactively reclassifies history

- **WHEN** a new facilitator wallet is added to `enrichment.facilitator_wallets` and matching
  historical settlements already exist
- **THEN** those settlements become `is_x402 = true` on the next view read with no re-indexing
  and no change to any chain-fact row

### Requirement: Real-commerce classifier as a worker-owned derived table

The system SHALL derive a `commerce_class` for each x402 settlement — one of `real`,
`speculation`, `wash`, or `unknown` — separating genuine service payments from speculation and
wash-trading loops (e.g. the PING pay-to-mint frenzy). The `commerce_class` SHALL live in a
worker-owned table in the `enrichment` schema, computed by an off-chain job; it SHALL NOT be a
column on any Ponder-managed chain-fact table. Reclassification when the definition of real
commerce changes SHALL be a refresh of that derived table requiring no indexer change and no
re-indexing.

#### Scenario: Genuine service payment classified real

- **WHEN** the classifier evaluates an x402 settlement that is not part of a detected
  speculation or wash pattern
- **THEN** it is assigned `commerce_class = real`

#### Scenario: Wash loop excluded from real-commerce figures

- **WHEN** a set of settlements forms a wash/pay-to-mint loop matching the classifier's rules
- **THEN** those settlements are assigned `commerce_class = wash` (or `speculation`) and are
  excluded from real-commerce counts and volume

#### Scenario: Definition change is a refresh, not a re-index

- **WHEN** the real-commerce classification rules change
- **THEN** re-running the classifier job updates `enrichment.commerce_class` in place with no
  change to chain-fact tables and no re-indexing

### Requirement: Stable views join chain facts and enrichment

Product reads SHALL be served from a stable `views` schema whose views join Ponder-managed
chain-fact tables with the `enrichment` schema (facilitator wallets, commerce class). Derived
interpretations (`is_x402`, `commerce_class`, aggregates) SHALL exist only as views or derived
tables, never as columns written by the indexer. The API SHALL read the `views` schema rather
than chain-fact tables directly.

#### Scenario: API reads through the views schema

- **WHEN** the API serves classified figures
- **THEN** it queries the `views` schema, not `public.settlements` or Ponder deployment schemas
  directly

#### Scenario: Interpretation lives outside chain facts

- **WHEN** any derived interpretation (`is_x402`, `commerce_class`, an aggregate) is inspected
- **THEN** it resolves from a view or an `enrichment` derived table, and no such column exists on
  a chain-fact table

### Requirement: API exposes classified x402 figures

The API SHALL surface x402-aware figures computed over the classification views: the count of
x402 payments, x402 volume in USDC, real-commerce count and volume, and distinct buyers,
sellers, and facilitators. Raw superset diagnostics (total indexed settlements, decoded
percentage) SHALL remain available but SHALL be clearly distinct from x402 figures. The API
SHALL additionally expose a breakdown of settlement counts and volume by `commerce_class`.

#### Scenario: Stats report x402 payments, not raw settlements

- **WHEN** a client requests `/stats`
- **THEN** the response reports x402 payment count and volume derived from `is_x402 = true`
  rows, alongside — but distinct from — the raw indexed-settlement diagnostic count

#### Scenario: Commerce breakdown available

- **WHEN** a client requests the commerce-class breakdown endpoint
- **THEN** the response reports counts and USDC volume grouped by `commerce_class`
  (`real`, `speculation`, `wash`, `unknown`)

#### Scenario: Amounts rendered from USDC atomic units

- **WHEN** volume is returned in the API
- **THEN** it is derived from settlement `amount` values in USDC atomic units (6 decimals) and
  labeled in USDC, never conflated with raw atomic integers
