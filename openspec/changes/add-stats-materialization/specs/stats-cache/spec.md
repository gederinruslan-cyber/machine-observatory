## ADDED Requirements

### Requirement: Cached headline aggregates as materialized views

The system SHALL provide materialized counterparts of the headline aggregate views — the
classified stats aggregate, the commerce-class breakdown, the agent counts, the liveness
breakdown, the operator concentration, and the per-agent activity rollup (the shared
attribution aggregate the agent list, liveness, and operator views join) — in the
`views` schema, each defined directly over its live view (never an independent query) so any
fix to a live view propagates to the cache on refresh by construction. Each cache SHALL carry
a `refreshed_at` timestamp. The live views SHALL remain unchanged as the audit path:
correctness tooling (reality sensor, reconciliation monitors) SHALL keep reading live views,
never caches.

#### Scenario: Cache mirrors its live view

- **WHEN** a cache is refreshed and then compared to its live view
- **THEN** the figures are identical as of the refresh time

#### Scenario: Audit paths bypass caches

- **WHEN** the reality sensor or the reconciliation monitor computes figures
- **THEN** they read live views, not the materialized caches

### Requirement: Worker-owned refresh cadence

The enrichment worker SHALL refresh the caches at the end of the daily job run — after
classification and the agent jobs, so cached figures include the newest interpretations — and
on an hourly schedule, and once at startup after migrations. Refresh SHALL be soft-failing per
cache (a missing or unpopulated cache logs a warning and never crashes the worker) and SHALL
use a non-blocking refresh where the cache supports it so API reads never wait on a refresh.

#### Scenario: Daily run refreshes last

- **WHEN** the daily job sequence completes
- **THEN** the caches are refreshed after classification and agent jobs, so they reflect that
  run's interpretations

#### Scenario: Refresh failure degrades softly

- **WHEN** a refresh fails or a cache does not exist yet
- **THEN** the worker logs a warning and continues; no job or API path crashes

### Requirement: API serves cached figures within the interactive budget

The API's stats surface SHALL read the cached aggregates (still read-only, still the `views`
schema) and SHALL expose the cache staleness as a `refreshedAt` timestamp on the payload
(null when no cache is populated). With populated caches the stats endpoint SHALL answer well
within the landing page's degradation budget. When caches are absent or empty the endpoint
SHALL return the established zero shapes so consuming surfaces render their calibrating
state — never a stale-silent or fabricated figure.

#### Scenario: Stats answer from the cache

- **WHEN** a client requests `/stats` with populated caches
- **THEN** the figures come from the materialized caches and the response includes
  `refreshedAt`

#### Scenario: Landing page shows live figures again

- **WHEN** the landing page fetches `/stats` within its degradation budget over a
  production-sized dataset
- **THEN** the response arrives in time and the instruments render live figures instead of the
  calibrating fallback

#### Scenario: Unpopulated cache degrades honestly

- **WHEN** `/stats` is requested before any refresh has run
- **THEN** the response carries the zero shapes with a null `refreshedAt`
