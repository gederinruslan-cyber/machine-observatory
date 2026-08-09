## Context

The Observatory already indexes the ERC-8004 identity registry (~60k agents) and classifies
x402 settlements (facilitator-join → `is_x402`, commerce-class → real/wash/speculation), all
surfaced through the `views` schema (`v_stats`, `v_agent_list`, `v_agent_activity`, etc.). The
worker owns the `enrichment` and `views` schemas and runs deterministic daily jobs; the API is
strictly read-only over `views`; the web app is server-rendered Next.js reusing an observatory
design system. What's missing is narrative: the facts already in the index tell stories that
today only appear as rows. This change adds a generated observation record — The Log — without
touching chain-fact code or adding a vendor.

## Goals / Non-Goals

**Goals:**
- A worker-owned observation event model + deterministic, idempotent generator over existing
  classified views.
- A read-only `GET /feed` endpoint over a guarded `views.v_feed`.
- The Log page from `design/feed.html`, wired to the feed, with graceful states.
- Nav "log" becomes a real link; landing teaser sources from the real feed.

**Non-Goals:**
- Real-time/websocket streaming (the feed is server-rendered from a batch-generated table).
- LLM-written narrative — bodies are deterministic templates filled from indexed facts.
- New detection science beyond the starter rule set (rules are extensible later).
- Populating rich earnings history — that depends on the separate operational backfills.

## Decisions

**Observations are enrichment rows, not views over raw data.** An observation is an
interpretation with a timestamp and identity; it must survive even if the underlying rollup
shifts. So `enrichment.observations` is a real table the generator writes, and `views.v_feed`
is a thin read projection for the API. This keeps the two-schema-domain rule intact (worker
writes enrichment/views; API reads views only). Alternative — computing the feed as a pure view
over settlements/agents — was rejected: milestones ("first crossed 60k") and
first-seen/top-earner events are stateful and can't be re-derived once the counts move.

**Idempotency via a natural dedup key + `ON CONFLICT DO NOTHING`.** Each observation's key
encodes what makes it unique: `register-milestone:60000`, `whale:<settlement_id>`,
`wash-rollup:<yyyy-mm-dd>`, `facilitator-batch:<yyyy-mm-dd>`, `top-earner:<agent_key>`. The job
runs daily and on demand; re-runs are safe. This mirrors the existing jobs' soft, guarded,
replayable style. Alternative — tracking a high-water mark per rule — is more moving parts than
a unique key and worse under backfills that insert older rows.

**Pure rule functions, thin DB shell.** Each rule is split into a pure function
(`(inputs) => Observation[]`) and a small loader/writer. Unit tests exercise the pure logic with
fixture inputs (given a count crossing 60k → one milestone; given a $75 settlement and a $50
threshold → one whale). The DB shell is exercised only by integration. This matches the
`facilitator-sync` / `x402scan-reconcile` test split already in the repo.

**Config module for thresholds.** `WHALE_USDC`, `MILESTONE_STEP` (10_000), `TOP_EARNER_USDC`,
page-size max, etc. live in one module so tuning never touches rule logic. Values are USDC
atomic units (numeric(78,0)) consistent with the rest of the pipeline; the API serializes
amounts as strings (no JS number coercion), same as `v_stats`.

**`observe` wired into `runDailyJobs` after classification.** Order matters: facilitator-sync →
commerce-class → agent-registration must run first so the classified/agent views are current;
`observe` reads their output. It is wrapped in the same try/catch soft-fail pattern as the
other jobs so a rule failure never brings down the worker.

**`views.v_feed` guarded on `enrichment.observations`.** A `to_regclass` DO-block skips
creation when the table isn't present yet (fresh DB / CI without migrations), exactly like
`v_stats` guards on `v_x402_payments`. The API treats a missing view as an empty feed.

**Feed endpoint mirrors existing read-only controllers.** `GET /feed?limit=&offset=&kind=`
returns `{ items: FeedItemDto[], limit, offset }`. Limit is clamped to a max; kind is an
optional equality filter. Reuses the API's existing pool/read-only-transaction setup; e2e
covers mocked + real-DB lanes like the stats/agents endpoints.

**The Log page reuses the design system.** `design/feed.html` maps onto the productionized
components: shared `Nav`/`Footer`, the ink/paper/phosphor/amber tokens, grain+scanline, reveal
animations. Severity → node color (`hi`=amber, `pos`=phosphor, default=dim). Filters are
server-rendered via `?kind=` (same pattern as the register's `?sort=`), so no new client
runtime. `refs` render as the etag chips (agent → dossier link, settlement/registry → labeled
chips).

## Risks / Trade-offs

- [Sparse feed until backfills run] The indexed settlement window is currently narrow, so
  whale/top-earner rules may emit little at first. → The page's empty/calibrating state is
  first-class; register-milestone and registration-surge rules fire from identity data that is
  already dense, so the Log is never blank in practice.
- [Template narrative reads samey at volume] Deterministic bodies risk repetition. → Vary
  phrasing by kind and include the concrete figures/names from `refs`; keep bodies short. Good
  enough for v1; richer copy is a later change, not a blocker.
- [Dedup key collisions across rules] A poorly chosen key could merge distinct events. → Keys
  are namespaced by rule (`kind:discriminator`) and unit-tested; the DB unique constraint is the
  backstop.
- [`occurred_at` accuracy] Some rules (rollups) describe a day, not an instant. → Rollup
  observations use the day boundary as `occurred_at` and say so in the body; event rules
  (whale) use the settlement's block time.
- [Reclassification changes past facts] Superset indexing means a settlement can become x402
  later. → Observations are generated-record snapshots, explicitly labeled as such; we do not
  retract, we add (a facilitator-rotation observation explains the shift), matching the
  method already described in the prototype's marginalia.

## Migration Plan

1. Add `enrichment.observations` migration + `views.v_feed` migration (guarded); both replay on
   worker startup with the existing migration runner.
2. Ship generator config + pure rules + `observe` job; wire into `runDailyJobs`; unit tests.
3. Ship API `feed` module + e2e.
4. Ship web `/feed` page, `lib/feed.ts`, Nav active link, landing teaser from feed.
5. CI: extend the integration lane's seed to insert a couple of observation rows (after worker
   migrations) so the real-DB feed e2e asserts non-empty; existing seeds already run migrations.
6. Rollback: the endpoint and view degrade to empty; dropping the view/table and unwiring the
   job leaves the rest of the system unchanged (no chain-fact coupling).

## Open Questions

- Exact `WHALE_USDC` / `TOP_EARNER_USDC` thresholds — start at $50 / $50 and tune against live
  numbers after the first real backfill; values live in config so tuning is a one-line change.
