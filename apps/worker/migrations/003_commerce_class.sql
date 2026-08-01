-- Real-commerce classification (CLAUDE.md: "Real commerce filter"). A worker-owned
-- derived table in the enrichment schema — never a column on chain-fact tables, so
-- reclassification is a refresh with no re-indexing (architecture spec: "Two schema
-- domains", scenario "Interpretation change").
CREATE TABLE IF NOT EXISTS enrichment.commerce_class (
  settlement_id text PRIMARY KEY,   -- matches settlements.id / payments_archive.id
  commerce_class text NOT NULL
    CHECK (commerce_class IN ('real', 'speculation', 'wash', 'unknown')),
  rule_version  text NOT NULL,      -- classifier version that produced this row
  classified_at timestamptz NOT NULL DEFAULT now()
);
