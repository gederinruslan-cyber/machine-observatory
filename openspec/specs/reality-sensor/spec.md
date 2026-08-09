# reality-sensor Specification

## Purpose
A deterministic dev/CI-time verification harness that replays a pinned, closed
Base block range through the indexer's real decode + classification +
aggregation path and asserts headline aggregates against externally-sourced,
versioned reference figures. The machine-enforced form of the "agrees with
reality, not tests pass" bar; complements (never replaces) the production
Correctness monitors.

## Requirements

### Requirement: Pinned golden-range reality eval
The system SHALL provide a reality-sensor eval that replays a single pinned, closed Base
block range through the indexer's real decode, classification, and aggregation code (no
reimplemented logic) and computes three aggregates over that range: settlement count, total
USDC settled volume, and unique agent count. The eval SHALL reuse the existing integration
seed path (Postgres 16 plus `scripts/ci/` fixtures) to load the range, and SHALL be
deterministic — it SHALL NOT dial live JSON-RPC, so repeated runs over the same fixture and
code produce identical aggregates.

#### Scenario: Eval replays the golden range
- **WHEN** the reality-sensor eval runs against its captured golden-range fixture
- **THEN** it computes settlement count, USDC settled volume, and unique agent count using
  the same decode/classification/view code the indexer uses in production

#### Scenario: Determinism on replay
- **WHEN** the eval is run twice over the same fixture and unchanged pipeline code
- **THEN** both runs produce identical aggregate values and identical pass/fail verdicts,
  with no network access

### Requirement: Versioned reference figures with provenance
The reality-sensor SHALL read its expectations from a versioned reference file checked into
the repository that pins, for the golden range: the CAIP-2 chain id and the inclusive
start/end block numbers; the reference value for each of the three aggregates; a per-metric
tolerance; and, for each reference value, its provenance — the public explorer it was
cross-checked against (e.g. x402scan / 8004scan) and the capture date. Reference values
SHALL be sourced from external explorers, never regenerated from the indexer's own output.
Any change to a pinned block number, reference value, or tolerance SHALL be an explicit edit
to this file so it appears in a reviewable diff.

#### Scenario: Reference figure carries provenance
- **WHEN** the reference file is inspected for any of the three aggregates
- **THEN** it states the block range, the reference value, the tolerance, the explorer
  source, and the capture date for that value

#### Scenario: Silent drift is impossible
- **WHEN** a contributor changes a pinned reference value or tolerance
- **THEN** the change is visible as a diff to the versioned reference file and is subject to
  review, rather than being computed at runtime

#### Scenario: Block range traces to research
- **WHEN** `chain-reviewer` inspects the pinned block range and any chain constants in the
  reference file
- **THEN** each traces to a verified source in `docs/research/*.md`

### Requirement: Tolerance comparison and drift verdict
The reality-sensor SHALL compare each computed aggregate to its reference value using the
per-metric tolerance and SHALL fail when any aggregate falls outside tolerance. On every run
the eval SHALL emit a comparison report listing, per metric, the measured value, the
reference value, the tolerance, and the pass/fail verdict. A failure SHALL name every metric
that drifted and the magnitude of each drift.

#### Scenario: Within tolerance passes
- **WHEN** all three aggregates fall within their configured tolerance of the reference
  values
- **THEN** the eval exits zero and the report marks each metric as passing

#### Scenario: Out-of-tolerance fails with detail
- **WHEN** at least one aggregate falls outside its tolerance
- **THEN** the eval exits non-zero and the report names each drifted metric with its
  measured value, reference value, and the size of the drift

### Requirement: Independent-audit integrity
The reality-sensor SHALL function as an independent audit rather than an optimization
target: reference values SHALL originate from public explorers and SHALL NOT be derived from
or overwritten by the indexer's computed output, and the eval SHALL have no code path that
regenerates the reference file from a run's measured aggregates. This keeps "make the eval
pass" achievable only by the pipeline agreeing with external reality, not by tuning the
indexer to its own numbers.

#### Scenario: No self-referential update path
- **WHEN** the reality-sensor codebase is reviewed for how reference values are produced
- **THEN** there is no command or code path that writes a run's measured aggregates back
  into the reference file as the new expected values
