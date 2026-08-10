## 1. Materialized caches

- [x] 1.1 Migration 020: guarded `CREATE MATERIALIZED VIEW IF NOT EXISTS` for
  `views.mv_stats`, `views.mv_commerce_breakdown`, `views.mv_agent_stats` —
  each `SELECT *, now() AS refreshed_at FROM <live view>` — plus the unique
  indexes CONCURRENTLY refresh needs
- [x] 1.2 Worker `refreshStatsCache()`: refresh all three (concurrent when
  populated, plain on first refresh), soft-failing per cache; unit test the
  refresh-order/soft-fail behavior with a mocked pool

## 2. Wiring

- [x] 2.1 Daily job: run `refreshStatsCache()` last (after observe); add an
  hourly cron tick; refresh once at startup after migrations
- [x] 2.2 CI integration seed: refresh the matviews after fixtures so the
  real-DB lane reads populated caches

## 3. API

- [x] 3.1 Stats service reads `mv_*` for stats/commerce/agent-counts; add
  nullable `refreshedAt` (max of cache timestamps) to StatsDto; zero shapes +
  null `refreshedAt` when caches are absent/empty
- [x] 3.2 e2e tests: mocked lane (cached rows + refreshedAt serialization,
  zero/absent shape), real lane (figures present, refreshedAt parses,
  cache/live equivalence spot check)

## 4. Validation

- [x] 4.1 Quality gates green: lint, typecheck, format:check, unit,
  integration (local DATABASE_URL)
- [x] 4.2 Time `/stats` locally over the 1.95M-row dataset (<100ms target) and
  confirm the landing page renders live figures within its 1.5s budget
  (screenshot)
- [x] 4.3 Run `spec-reviewer` and `chain-reviewer` on the diff
