# feed Specification

## Purpose
The narrated observation feed — "The Log". Turns the classified x402 + ERC-8004
index into a dated, readable record of the machine economy: an enrichment-owned
observation event model, a deterministic rules-based generator, a read-only feed
view + API endpoint, and The Log page.

## Requirements

### Requirement: Observation event model

The system SHALL persist narrated observations in a worker-owned `enrichment.observations`
table. Each observation SHALL carry a stable natural dedup key, a `kind`, a `severity`, a
`title`, a plain-English `body`, an `occurred_at` timestamp (the event's real time, not the
generation time), a `refs` jsonb of related entity identifiers (e.g. agent key, settlement
id, registry address), and a `created_at`. The observations table SHALL live in the
`enrichment` schema and SHALL NOT be read directly by the API (the two-schema-domain and
read-only-API rules: the API reads the `views` schema only).

#### Scenario: Observation is stored with its real event time

- **WHEN** the generator emits an observation for an event that occurred at time T
- **THEN** the row's `occurred_at` equals T (the on-chain/derived event time), independent of
  when the generator ran

#### Scenario: API never reads the enrichment table

- **WHEN** the API serves the feed
- **THEN** it reads only a `views` view and never the `enrichment.observations` table directly

### Requirement: Deterministic idempotent observation generator

The system SHALL provide a worker `observe` job that derives observations from the already
classified x402 and ERC-8004 views (not from raw chain-fact tables) using a deterministic,
extensible set of rules. Each rule SHALL produce observations keyed by a natural dedup key so
that re-running the job over the same data never creates duplicates (insert is a no-op on
key conflict). Rule thresholds SHALL be defined in a single configuration module. The pure
rule logic (inputs → observations) SHALL be unit-tested independently of the database. The
starter rule set SHALL include: register milestones (total registered agents crossing each
10k boundary), whale settlements (an is_x402 settlement whose amount is at or above a
configured USDC threshold), wash/speculation clusters (a rollup of commerce-class exclusions),
facilitator rotation (new facilitator wallets and the count of reclassified settlements), and
top-earner entries (an agent first seen with x402 earnings above a configured threshold).

#### Scenario: Re-running the job is a no-op

- **WHEN** the observe job runs twice over an unchanged dataset
- **THEN** the second run inserts zero new observations and existing rows are unchanged

#### Scenario: A crossing emits exactly one milestone

- **WHEN** the total registered agent count moves from below to at or above a 10k boundary
- **THEN** exactly one register-milestone observation exists for that boundary, on any number
  of runs

#### Scenario: One failing rule does not abort the job

- **WHEN** one rule throws (e.g. a missing upstream view)
- **THEN** the job logs a warning and the remaining rules still run and persist their
  observations

#### Scenario: Rules read only classified views

- **WHEN** the diff is reviewed
- **THEN** every rule query targets the `views`/`enrichment` schema, not Ponder chain-fact
  tables, and no rule performs on-chain reads

### Requirement: Feed view and read-only API endpoint

The system SHALL expose observations through a guarded `views.v_feed` view and a read-only
`GET /feed` API endpoint. The endpoint SHALL return observations newest-first, SHALL be
paginated with a bounded limit and an offset, and SHALL accept an optional `kind` filter. Each
item SHALL be serialized as a `FeedItemDto` (kind, severity, title, body, occurred_at, refs).
The view SHALL be guarded (created only when its inputs exist) like the other views, and the
API SHALL remain read-only.

#### Scenario: Newest-first pagination

- **WHEN** a client calls `GET /feed?limit=20&offset=0`
- **THEN** the response contains at most 20 items ordered by `occurred_at` descending, and
  `offset` returns the following page

#### Scenario: Kind filter

- **WHEN** a client calls `GET /feed?kind=whale`
- **THEN** only observations of that kind are returned

#### Scenario: Limit is bounded

- **WHEN** a client requests a limit above the allowed maximum
- **THEN** the endpoint clamps to the maximum rather than returning an unbounded result set

#### Scenario: View absent

- **WHEN** `views.v_feed` does not exist yet
- **THEN** the endpoint returns an empty feed rather than erroring

### Requirement: The Log page

The web application SHALL provide a `/feed` page ("The Log") rendering observations as a
meridian-timeline of dated entries with severity-coded nodes, a journal-voice narrative, and
marginalia, matching the established observatory design system and the `design/feed.html`
reference. The page SHALL be server-rendered from the `/feed` endpoint, SHALL offer kind
filters, SHALL be responsive, and SHALL honor `prefers-reduced-motion`. The nav "The Log"
entry SHALL be an active link to this page.

#### Scenario: Log renders from the feed

- **WHEN** a visitor loads `/feed` and the API is reachable
- **THEN** dated observations appear on the meridian timeline, severity-coded, newest-first,
  with narrative bodies and marginalia

#### Scenario: Filter by kind

- **WHEN** a visitor selects a kind filter
- **THEN** the timeline shows only observations of that kind

#### Scenario: Reduced motion

- **WHEN** the visitor has `prefers-reduced-motion` set
- **THEN** reveal and pulse animations on the log are disabled

### Requirement: Honest observations with graceful degradation

Observations SHALL be deterministically derived from the real index and SHALL be presented as
a generated record of on-chain events, not as a live websocket feed. When the API is
unreachable or the feed is empty, the `/feed` page SHALL still render fully with a clear
empty/calibrating state rather than an error. No observation SHALL assert a fact that is not
traceable to the classified index (agent identities, classified settlements, facilitator set).

#### Scenario: API offline

- **WHEN** `/feed` is unreachable at render time
- **THEN** the page renders completely with a calibrating/empty state and no error

#### Scenario: No fabricated facts

- **WHEN** any observation is checked
- **THEN** its subject (agent, settlement, count, or reclassification) is traceable to the
  classified index, and it is labeled as a generated observation
