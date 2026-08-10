-- Liveness tier classification + breakdown (agent-liveness spec: "Four-tier
-- liveness classification", "Liveness breakdown aggregate"). Interpretations
-- over chain facts + enrichment (architecture spec: "Two schema domains") —
-- views only, never columns on chain-fact tables. Deterministic: identical
-- rows yield identical tiers. Guarded on the agent views existing (Ponder-owned
-- tables are absent on a fresh DB); replayed every worker startup.
DO $$
BEGIN
  IF to_regclass('views.v_agents') IS NULL
     OR to_regclass('views.mv_agent_activity') IS NULL THEN
    RAISE NOTICE 'views.v_agent_liveness skipped: agent views not present yet';
    RETURN;
  END IF;

  -- Precedence (design decision): earning > reachable > registered-only > inert.
  -- Payments dominate metadata (an agent earning through a stale URI is alive);
  -- probed-dead ('inert') is distinct from never-probed ('registered-only') so
  -- partial probe coverage never misreports. An agent whose URI appeared after a
  -- no_uri probe counts as not-yet-probed for the new URI.
  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_agent_liveness AS
    SELECT
      a.agent_key,
      a.chain_id,
      a.agent_id,
      CASE
        WHEN COALESCE(act.earning_count, 0) > 0 THEN 'earning'
        WHEN p.outcome = 'ok' THEN 'reachable'
        WHEN a.agent_uri IS NOT NULL AND a.agent_uri <> ''
             AND (p.agent_key IS NULL OR p.outcome = 'no_uri')
          THEN 'registered-only'
        ELSE 'inert'
      END AS tier,
      p.outcome  AS probe_outcome,
      p.probed_at
    FROM views.v_agents a
    LEFT JOIN views.mv_agent_activity act ON act.agent_key = a.agent_key
    LEFT JOIN enrichment.agent_probe p   ON p.agent_key = a.agent_key
  $view$;

  -- Single source for every liveness figure (spec: "all surfaces derive from
  -- this one breakdown"). Counts only — percentages are computed at render time.
  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_agent_liveness_breakdown AS
    SELECT
      count(*) FILTER (WHERE tier = 'earning')         AS earning,
      count(*) FILTER (WHERE tier = 'reachable')       AS reachable,
      count(*) FILTER (WHERE tier = 'registered-only') AS registered_only,
      count(*) FILTER (WHERE tier = 'inert')           AS inert,
      count(*)                                         AS total
    FROM views.v_agent_liveness
  $view$;
END;
$$;
