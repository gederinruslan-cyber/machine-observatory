## 1. Data model & views (worker migrations)

- [x] 1.1 Add `apps/worker/migrations/014_observations.sql`: create `enrichment.observations`
  (id, dedup_key unique, kind, severity, title, body, occurred_at timestamptz, refs jsonb
  default '{}', created_at default now()); index on (occurred_at desc) and on kind.
- [x] 1.2 Add `apps/worker/migrations/015_v_feed.sql`: guarded `views.v_feed` projecting
  observations newest-first (kind, severity, title, body, occurred_at, refs), skipping
  creation when `enrichment.observations` is absent (to_regclass DO-block, like v_stats).
- [x] 1.3 Verify migrations replay cleanly on a fresh local DB via the worker migrate runner.

## 2. Generator: config + pure rules

- [x] 2.1 Add `apps/worker/src/observe/config.ts` with thresholds (WHALE_ATOMIC, MILESTONE_STEP,
  EXCLUDED_STEP_ATOMIC, TOP_EARNER_ATOMIC, SCAN_LIMIT) in USDC atomic units where relevant,
  and the kind/severity types.
- [x] 2.2 Add `apps/worker/src/observe/rules.ts` with pure functions per rule
  (RuleInput → Observation[]): register milestone (10k crossings), whale settlement, excluded
  volume milestone, facilitator rotation, top-earner. Each returns namespaced dedup keys.
- [x] 2.3 Add `apps/worker/src/observe/rules.test.ts`: unit-test each pure rule with
  fixture inputs (crossing → one milestone; ≥threshold → one whale; below → none; re-run
  determinism). 15 tests.

## 3. Generator: job wiring

- [x] 3.1 Add `apps/worker/src/jobs/observe.ts`: load rule inputs from the classified/agent
  views, call the pure rules, bulk-insert with `ON CONFLICT (dedup_key) DO NOTHING`; per-section
  loadSection soft-fail with `log.warn`; guard against missing upstream views.
- [x] 3.2 Wire `generateObservations` into `runDailyJobs` in `apps/worker/src/index.ts` after
  agent-registration (classified/agent views must be current first), same try/catch pattern.
- [x] 3.3 Run the worker against the local DB; confirmed observations appear (30) and a second
  run inserts zero new rows.

## 4. API: /feed endpoint

- [x] 4.1 Add the `feed` module (controller/service) reading only `views.v_feed`:
  `GET /feed?limit=&offset=&kind=`, newest-first, limit clamped to MAX_LIMIT, optional
  kind filter; return `{ items, limit, offset, kind }`.
- [x] 4.2 Add `FeedItemDto`/`FeedDto` (kind, severity, title, body, occurredAt, refs);
  register `vFeed` in the drizzle schema; register the module in the API app module.
- [x] 4.3 Treat a missing `views.v_feed` as an empty feed (no error).
- [x] 4.4 Extend API e2e (mocked + real-DB lanes) covering pagination, kind filter, limit
  clamping, and the empty case.

## 5. Web: The Log page

- [x] 5.1 Add `apps/web/app/lib/feed.ts`: `fetchFeed({ kind, limit, offset })` returning
  typed items or null (offline), matching the `lib/agents.ts` style.
- [x] 5.2 Add `apps/web/app/feed/page.tsx`: server-rendered meridian timeline from
  `design/feed.html` (dated entries, severity nodes, narrative body, marginalia, `refs` as
  etag chips with agent→dossier links), server-rendered `?kind=` filters, offline + empty
  states, offset pagination.
- [x] 5.3 Add the feed styles to `apps/web/app/globals.css` (namespaced `.log-*` +
  responsive + reveal via data-r), reusing existing tokens; no new runtime deps.
- [x] 5.4 Update `apps/web/app/components/Nav.tsx`: make "The Log" an active link to `/feed`
  (removed the `.nav-soon` placeholder).

## 6. Web: landing teaser from feed

- [x] 6.1 Update `apps/web/app/page.tsx`: source the latest-observations teaser from
  `fetchFeed` (server-rendered, latest 4), falling back to a calibrating/empty state when the
  feed is empty or unreachable; removed the static samples; hero "Read the Log" now links.

## 7. Gates, CI, review

- [x] 7.1 Add `scripts/ci/seed-observations.sql` and wire it into the CI integration seed
  after worker migrations so the real-DB feed e2e asserts non-empty.
- [x] 7.2 Ran `pnpm --filter @observatory/indexer codegen` then `pnpm lint`, `pnpm typecheck`,
  `pnpm test` (93), `pnpm format:check`, `pnpm test:integration` (real DB), web build — all green.
- [x] 7.3 Code-review the diff with the `spec-reviewer` and `chain-reviewer` agents — both
  clean (all five architecture invariants satisfied; USDC 6-decimals traced to research; no
  untraceable constants). Non-blocking watch items only.
