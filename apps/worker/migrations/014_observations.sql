-- Narrated observation events (feed spec: "Observation event model"). Worker-owned
-- interpretations of the classified index — a newcomer entering the earners, a wash
-- cluster excluded, the register crossing a round number — each an immutable, dated
-- record. Not a view: milestones and first-seen events are stateful and cannot be
-- re-derived once the underlying counts move (design.md). Applied idempotently on
-- every startup (IF NOT EXISTS only); the generator dedups on dedup_key.
CREATE TABLE IF NOT EXISTS enrichment.observations (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dedup_key   text NOT NULL UNIQUE, -- namespaced natural key, e.g. 'whale:<settlement_id>'
  kind        text NOT NULL,        -- registration | newcomer | earnings | anomaly
  severity    text NOT NULL,        -- hi | pos | note (drives the timeline node colour)
  title       text NOT NULL,
  body        text NOT NULL,        -- plain-English narrative
  occurred_at timestamptz NOT NULL, -- the event's real time, not generation time
  refs        jsonb NOT NULL DEFAULT '{}'::jsonb, -- related entities (agent id, settlement id, …)
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS observations_occurred_at_idx
  ON enrichment.observations (occurred_at DESC);
CREATE INDEX IF NOT EXISTS observations_kind_idx
  ON enrichment.observations (kind);
