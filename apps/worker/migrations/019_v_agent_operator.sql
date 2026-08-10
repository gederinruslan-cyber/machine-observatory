-- Operator rollups (operator-clustering spec: "Operator rollups and
-- concentration aggregate"). Views over the single assignment table so no two
-- surfaces can disagree; counts only — percentages at render time. Guarded on
-- the agent views existing; replayed every worker startup.
DO $$
BEGIN
  IF to_regclass('views.v_agents') IS NULL
     OR to_regclass('views.v_agent_liveness') IS NULL THEN
    RAISE NOTICE 'operator views skipped: agent views not present yet';
    RETURN;
  END IF;

  -- Per-agent: operator id + cluster size (NULL row when not yet clustered).
  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_agent_operator AS
    SELECT
      o.agent_key,
      o.operator_id,
      count(*) OVER (PARTITION BY o.operator_id) AS cluster_size,
      o.computed_at
    FROM enrichment.agent_operator o
  $view$;

  -- Per-operator rollup: agents, liveness tiers, summed x402 earnings.
  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_operator_list AS
    SELECT
      o.operator_id,
      count(*)                                            AS agents,
      count(*) FILTER (WHERE l.tier = 'earning')          AS earning,
      count(*) FILTER (WHERE l.tier = 'reachable')        AS reachable,
      count(*) FILTER (WHERE l.tier = 'registered-only')  AS registered_only,
      count(*) FILTER (WHERE l.tier = 'inert')            AS inert,
      COALESCE(sum(act.earning_volume), 0)                AS earning_volume,
      COALESCE(sum(act.earning_count), 0)                 AS earning_count
    FROM enrichment.agent_operator o
    LEFT JOIN views.v_agent_liveness l ON l.agent_key = o.agent_key
    LEFT JOIN views.mv_agent_activity act ON act.agent_key = o.agent_key
    GROUP BY o.operator_id
  $view$;

  -- Concentration aggregate: distinct clusters, largest, multi-agent count,
  -- and agents held by the ten largest clusters.
  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_operator_stats AS
    WITH sizes AS (
      SELECT operator_id, count(*) AS n
      FROM enrichment.agent_operator
      GROUP BY operator_id
    )
    SELECT
      (SELECT count(*) FROM sizes)                          AS unique_operators,
      COALESCE((SELECT max(n) FROM sizes), 0)               AS largest_cluster,
      (SELECT count(*) FROM sizes WHERE n >= 2)             AS multi_agent_operators,
      COALESCE((SELECT sum(n) FROM
        (SELECT n FROM sizes ORDER BY n DESC, operator_id LIMIT 10) top), 0)
                                                            AS agents_in_top10_clusters,
      (SELECT count(*) FROM enrichment.agent_operator)      AS clustered_agents
    FROM (SELECT 1) one
  $view$;
END;
$$;
