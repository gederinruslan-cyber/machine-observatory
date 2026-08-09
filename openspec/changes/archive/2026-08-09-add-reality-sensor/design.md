## Context

CLAUDE.md sets the verification bar as "agrees with reality, not tests pass," cross-checked
against public x402scan numbers. Today that is a manual, human-run check. The codebase has
strong deterministic sensors (three-lane CI, real-calldata decode fixtures) and one
*production* reality check — the `architecture` "Correctness monitors" requirement (daily
reconciliation vs x402scan with operator alerts at >1% divergence). What is missing is a
*dev/CI-time* reality sensor that catches a decode/classification/aggregation regression
before it ships, using the same real-data discipline.

Constraints that shape the design:
- Indexer handlers are deterministic (no HTTP/RPC in handlers); CI must not commit RPC URLs
  or dial live RPC on every run.
- Interpretation (is_x402, commerce_class, agent linkage) lives in views/derived tables, not
  indexer columns — the eval must exercise that view path, not a fork of it.
- The existing integration lane already stands up Postgres 16 and seeds via `scripts/ci/`;
  reuse it rather than inventing a parallel harness.
- The research on harness gaming: a checkable gate that becomes an optimization target gets
  gamed. The sensor's reference values must come from outside the system.

## Goals / Non-Goals

**Goals:**
- Replay a pinned, closed Base block range through the real decode + classification +
  aggregation code and assert three aggregates (settlement count, USDC settled volume,
  unique agent count) against externally-sourced reference figures within tolerance.
- Make every reference number, tolerance, and block bound a versioned, provenance-carrying
  value so drift shows up in a diff.
- Run deterministically and offline so it is reproducible and CI-safe.
- Keep the sensor an independent audit, not a target the indexer can be tuned to satisfy.

**Non-Goals:**
- Replacing the production "Correctness monitors" (live daily reconciliation + alerting).
- Adding a live-RPC dependency to CI.
- Blocking pull-request merges on live-reality drift (it is a scheduled/on-demand audit).
- Changing indexer handlers, schemas, the read-only API, or CAIP-2 keying.

## Decisions

### Decision: Offline golden-range fixture, not live RPC
The eval seeds a captured fixture of one closed historical block range into Postgres via the
existing `scripts/ci/` path, then runs the decode/classification/view code over it.
*Why:* determinism, no committed RPC secrets, fast CI, and closed historical ranges are
immutable so a fixture is a faithful stand-in. *Alternative rejected:* dialing live RPC each
run — non-reproducible, secret-dependent, and redundant with the production monitor.

### Decision: Reference figures are external and versioned, with provenance
Expected aggregate values, per-metric tolerances, the CAIP-2 chain id, and inclusive
start/end blocks live in one checked-in reference file; each expected value records its
explorer source and capture date. *Why:* satisfies the independent-audit property (values
come from reality, not the indexer) and makes any change reviewable in a diff. *Alternative
rejected:* computing "expected" from a blessed indexer run — that is self-referential and
gameable, exactly the failure mode the research warns about.

### Decision: Reuse pipeline code, assert only aggregates
The eval calls the same decode module and reads the same product views the API reads; it
asserts only the three top-line aggregates, not row-level equality. *Why:* aggregates are
what we publish and what x402scan exposes for cross-check; row-level golden files would be
brittle and would not correspond to any external reality to check against. Tolerances absorb
legitimate small differences in how explorers bound a range.

### Decision: Separate scheduled/dispatch job, not a fourth PR-blocking lane
The job runs on a daily schedule and on workflow-dispatch, reusing the integration job's
Postgres service. *Why:* drift is an audit signal about the world/pipeline over time, not a
property of a specific PR; making it a required merge gate would produce flaky, unrelated PR
failures and would pressure contributors to "fix" it by loosening tolerances — re-creating
the optimization-target trap. Keeping it off the merge path preserves it as an honest audit.

## Risks / Trade-offs

- **Explorer definitions differ from ours (range bounds, classification)** → choose a range
  and metrics where our definitions and the explorer's align; record the exact bounds and
  set per-metric tolerances that absorb definitional slack; document provenance so a future
  reader can re-derive.
- **Tolerance becomes a dumping ground (gaming via loosening)** → tolerance changes are
  diffs subject to `spec-reviewer`/human review; the spec forbids regenerating references
  from indexer output, so the only honest way to pass is to agree with reality.
- **Fixture drifts from the live schema over time** → the eval reuses the same seed path and
  view code as `test:integration`, so schema changes flow through one place; a schema change
  that breaks the eval is the sensor doing its job.
- **Golden range goes stale as the pinned data ages** → acceptable; the range is historical
  and immutable, and the production Correctness monitor covers head. Re-pinning to a newer
  range is an explicit, reviewed reference-file edit.
- **Adds CI minutes** → bounded by one small block range on the already-provisioned Postgres
  service; runs on a schedule, not per-push.

## Migration Plan

1. Capture one closed golden block range into a fixture using the existing extraction path,
   recording exact inclusive block bounds.
2. Cross-check the three aggregates for that range against x402scan / 8004scan; write the
   reference file with values, tolerances, and provenance (source + capture date).
3. Implement the eval runner reusing the decode module and product views; wire it to the
   integration seed path.
4. Add the scheduled + workflow-dispatch CI job reusing the Postgres 16 service.
5. Record the block range and any chain constants in `docs/research/*.md` so `chain-reviewer`
   can trace them.

Rollback: the job is additive and off the merge path; disabling the workflow (or deleting the
job and fixture) fully reverts with no impact on the three required lanes or runtime services.

## Open Questions

- Which historical range best aligns our definitions with an explorer's published totals
  (candidate: an early, low-volume window where hand-reconciliation is tractable)?
- Per-metric tolerance values — start strict (e.g. matching the production monitor's 1%
  divergence bar) or looser until we understand definitional slack, then tighten?
- Does unique-agent-count need the ERC-8004 identity join present in the fixture, or is a
  payments-only agent proxy sufficient for a first version?
