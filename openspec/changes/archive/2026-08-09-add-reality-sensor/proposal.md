## Why

Our credibility rests on one claim: our numbers are believable where competitors count
spam. Today that claim is defended by prose — CLAUDE.md's "agrees with reality, not tests
pass" bar and a manual cross-check against x402scan. Nothing machine-enforced catches a
decode, classification, or aggregation regression that quietly shifts our headline totals
away from on-chain reality. This change turns that verification bar into a sensor: a
deterministic harness that replays a pinned slice of real Base history through the indexer
pipeline and fails when aggregate outputs drift from figures cross-checked against public
explorers.

This is the CI/dev-time counterpart to the existing `architecture` "Correctness monitors"
requirement (a daily *production* reconciliation with operator alerts). The reality sensor
runs offline and deterministically so it can gate regressions *before* deploy, not just
observe drift after.

## What Changes

- Add a **reality-sensor eval**: a fixture-backed harness that replays a pinned, closed
  Base block range through the decode → classification → aggregation path and asserts that
  three aggregates — settlement count, total USDC settled volume, and unique agent count —
  fall within configured per-metric tolerances of pinned reference figures.
- Add a **versioned reference file** holding the pinned block range, the reference figures,
  their per-metric tolerance, and the provenance of each figure (the public-explorer source
  and capture date). Reference figures are cross-checked against x402scan / 8004scan **at
  authoring time**, checked into the repo, and only changed by an explicit, reviewed edit so
  drift is always visible in a diff.
- Reuse the existing integration harness: the eval seeds its golden block range through the
  same Postgres 16 + `scripts/ci/` seed path used by `test:integration`, and runs the real
  decode/classification/view code against it (no forked logic).
- Add a **CI wiring** for the eval (`quality` delta): it runs on a schedule and on demand,
  reports the measured-vs-reference table, and fails on out-of-tolerance drift.
- Treat the eval as an **independent audit, not an optimization target**: reference figures
  are sourced from external reality (explorers), never regenerated from the indexer's own
  output, so "make the eval pass" cannot be satisfied by tuning the indexer to its own
  numbers.

Non-goals: no new live-RPC dependency in CI (the golden range is captured into a fixture);
no change to indexer handlers, schemas, or the API; this does not replace the production
Correctness monitors.

## Capabilities

### New Capabilities
- `reality-sensor`: a deterministic verification harness that replays a pinned Base block
  range through the indexer's decode + classification + aggregation path and asserts
  settlement count, USDC settled volume, and unique agent count fall within configured
  tolerances of versioned reference figures whose provenance traces to public explorers and
  `docs/research/*.md`.

### Modified Capabilities
- `quality`: the CI definition gains a reality-sensor job — scheduled plus on-demand — that
  runs the eval, reports the measured-vs-reference comparison, and fails on out-of-tolerance
  drift. This extends the CI requirements without changing the three PR-blocking lanes.

## Impact

- **New code**: a reality-sensor runner (reusing decode/classification/view code, not
  reimplementing it) and its golden-range fixture; a versioned reference/config file.
- **CI**: a new scheduled + workflow-dispatch job in `.github/workflows/` (or an addition to
  `ci.yml`); reuses the existing Postgres 16 service and `scripts/ci/` seed path.
- **Docs**: reference-figure provenance recorded so `chain-reviewer` can trace the pinned
  block range and any cross-checked constants to `docs/research/*.md`.
- **No impact** on indexer handlers, schemas, the read-only API, or CAIP-2 keying.
- **Relationship**: complements `architecture` "Correctness monitors" (production runtime
  reconciliation); does not modify or supersede it.
