## Why

Existing explorers answer "how much"; the Observatory's promise is "who, what, and
why is this interesting." We have the register (agent profiles) but no narrative. The
classified x402 settlements and ERC-8004 identities already in the index carry stories —
a newcomer breaking into the top earners, a wash loop caught and excluded, the register
crossing a round number — that today only surface as raw rows. The Log turns those facts
into a dated, readable record: sentences, not charts. It is the last core product pillar
and the piece that most differentiates us from the pure dashboards.

## What Changes

- Add an `enrichment.observations` event table (worker-owned) storing dated, narrated
  observations with a natural dedup key, kind, severity, title, plain-English body, and
  a `refs` jsonb linking related entities (agent id, settlement id, registry).
- Add a worker `observe` job with a **starter, extensible** set of deterministic,
  idempotent detection rules over the already-classified/agent views: register
  milestones (10k crossings), whale settlements (x402 amount ≥ threshold), wash/
  speculation clusters (rollup of commerce-class exclusions), facilitator rotation (new
  facilitator wallets + reclassified count), and top-earner entries (an agent first seen
  above an earnings threshold). Thresholds live in one config module. Re-runs never
  duplicate (natural key + `ON CONFLICT DO NOTHING`).
- Add a guarded `views.v_feed` view over the observations; the API reads only the view.
- Add a read-only `GET /feed` API endpoint: paginated (bounded limit/offset), newest
  first, optional `?kind=` filter, returning a `FeedItemDto`.
- Add the web `/feed` page — "The Log" — the meridian-timeline design from
  `design/feed.html`: dated observations, severity nodes, journal-voice narrative,
  marginalia, and kind filters, wired to the real `/feed` with graceful offline and
  empty states.
- Turn the nav "The Log" entry from a coming-soon placeholder into an active link to
  `/feed`, and source the landing page's latest-observations teaser from the real feed
  (server-rendered, falling back to a calibrating/empty state) instead of static samples.

No existing indexer/chain-fact code changes; no new external vendor or runtime
dependency. Observations are deterministically derived from the real index and labeled
as generated-from-the-index, not a live websocket.

## Capabilities

### New Capabilities
- `feed`: The narrated observation feed — an enrichment-owned observations event model,
  a deterministic rules-based generator job, a read-only feed view + API endpoint, and
  The Log page that renders dated observations from the classified x402 + ERC-8004 index.

### Modified Capabilities
- `landing-page`: the nav "log" entry becomes an active link to `/feed` (no longer a
  coming-soon placeholder), and the latest-observations teaser is sourced from the real
  feed rather than static samples (still server-rendered, not a websocket).

## Impact

- **New**: `apps/worker` — `migrations/00X_observations.sql`, `src/jobs/observe.ts`,
  `src/jobs/observe-rules.ts` (pure rule logic), `src/config` thresholds, unit tests.
- **New**: `apps/worker/migrations` — `views.v_feed` (in the views migration set).
- **New**: `apps/api` — `feed` module (controller/service/DTO), e2e tests.
- **New**: `apps/web` — `app/feed/page.tsx`, feed styles in `globals.css`, `lib/feed.ts`
  client; edits to `Nav.tsx` (active Log link) and `page.tsx` (teaser from feed).
- **Unchanged**: indexer/chain-fact code, external vendors, runtime dependencies.
- Honors the two-schema-domain rule (worker owns enrichment/views; API reads views only)
  and read-only API constraint. Motion honors `prefers-reduced-motion`.
