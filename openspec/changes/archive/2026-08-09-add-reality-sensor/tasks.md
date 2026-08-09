## 1. Golden range and reference figures

- [x] 1.1 Choose a closed historical Base block range whose definitions align with a public
  explorer's published totals (candidate: an early low-volume window); record the exact
  inclusive start/end block numbers and CAIP-2 chain id
- [x] 1.2 Capture that block range into a fixture via the existing extraction/seed path,
  producing rows compatible with the `scripts/ci/` seed schema (Ponder column names/types)
- [x] 1.3 Cross-check settlement count, USDC settled volume, and unique agent count for the
  range against x402scan / 8004scan; record each value with its explorer source and capture
  date
- [x] 1.4 Record the pinned block range and any chain constants in `docs/research/*.md` so
  `chain-reviewer` can trace them

## 2. Reference file

- [x] 2.1 Add a versioned reference file holding chain id, inclusive block bounds, the three
  reference values, per-metric tolerances, and per-value provenance (source + capture date)
- [x] 2.2 Define the per-metric tolerance policy (start strict, aligned to the production
  monitor's ~1% bar) and document why each tolerance is set where it is

## 3. Eval runner

- [x] 3.1 Implement the reality-sensor runner that seeds the golden-range fixture through the
  existing integration seed path (Postgres 16 + `scripts/ci/`), with no live-RPC access
- [x] 3.2 Compute the three aggregates by reusing the real decode module and reading the same
  product views the API reads — no reimplemented decode/classification/aggregation logic
- [x] 3.3 Compare each aggregate to its reference value using the per-metric tolerance and
  compute a pass/fail verdict per metric
- [x] 3.4 Emit a measured-vs-reference report (per metric: measured, reference, tolerance,
  verdict); exit non-zero naming every drifted metric and its drift magnitude
- [x] 3.5 Ensure no code path writes measured aggregates back into the reference file
  (independent-audit integrity); add a test asserting the runner has no such path

## 4. Tests

- [x] 4.1 Unit-test the tolerance comparison and report formatting (within-tolerance passes,
  out-of-tolerance fails with named metrics and drift sizes)
- [x] 4.2 Add a determinism test: two runs over the same fixture and code yield identical
  aggregates and verdict with no network access

## 5. CI wiring

- [x] 5.1 Add a scheduled (≥ daily) + workflow-dispatch CI job that reuses the Postgres 16
  service and seed path, runs the eval, and fails on out-of-tolerance drift, surfacing the
  report in the job output
- [x] 5.2 Confirm the job is NOT added to the required-to-merge checks (the three lanes —
  checks, build, integration — remain the only merge gates)

## 6. Validation

- [x] 6.1 Run the eval locally against the golden-range fixture and confirm it passes with
  the pinned references and tolerances
- [x] 6.2 Deliberately perturb a decode/classification path in a scratch branch and confirm
  the eval fails with a clear drift report, then revert
- [x] 6.3 Run `spec-reviewer` and `chain-reviewer` on the diff; confirm conformance and that
  all constants trace to `docs/research/*.md`
