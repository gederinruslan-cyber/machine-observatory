-- Cached headline aggregates (stats-cache spec: "Cached headline aggregates as
-- materialized views"). Each cache is defined DIRECTLY over its live view —
-- never an independent query — so a live-view fix propagates on the next
-- refresh by construction (REFRESH CONCURRENTLY needs a unique index on plain
-- column names, hence the constant cache_key column on singletons). Live views
-- stay untouched as the audit path (the
-- reality sensor and reconcile monitor never read caches). Unique indexes make
-- REFRESH ... CONCURRENTLY possible so API reads never block on a refresh.
-- Guarded like sibling migrations; replayed every worker startup.
DO $$
BEGIN
  IF to_regclass('views.v_stats') IS NULL
     OR to_regclass('views.v_commerce_breakdown') IS NULL
     OR to_regclass('views.v_agent_stats') IS NULL THEN
    RAISE NOTICE 'stats caches skipped: live aggregate views not present yet';
    RETURN;
  END IF;

  EXECUTE $mv$
    CREATE MATERIALIZED VIEW IF NOT EXISTS views.mv_stats AS
    SELECT 1 AS cache_key, s.*, now() AS refreshed_at FROM views.v_stats s
  $mv$;
  EXECUTE $mv$
    CREATE UNIQUE INDEX IF NOT EXISTS mv_stats_singleton_idx
      ON views.mv_stats (cache_key)
  $mv$;

  EXECUTE $mv$
    CREATE MATERIALIZED VIEW IF NOT EXISTS views.mv_commerce_breakdown AS
    SELECT b.*, now() AS refreshed_at FROM views.v_commerce_breakdown b
  $mv$;
  EXECUTE $mv$
    CREATE UNIQUE INDEX IF NOT EXISTS mv_commerce_breakdown_class_idx
      ON views.mv_commerce_breakdown (commerce_class)
  $mv$;

  EXECUTE $mv$
    CREATE MATERIALIZED VIEW IF NOT EXISTS views.mv_agent_stats AS
    SELECT 1 AS cache_key, a.*, now() AS refreshed_at FROM views.v_agent_stats a
  $mv$;
  EXECUTE $mv$
    CREATE UNIQUE INDEX IF NOT EXISTS mv_agent_stats_singleton_idx
      ON views.mv_agent_stats (cache_key)
  $mv$;

  -- Liveness/operator aggregates look small but transitively re-aggregate the
  -- full attribution join (earning tiers read v_agent_activity) — measured
  -- ~1.8s at 1.95M settlements, so they are cached like the rest.
  IF to_regclass('views.v_agent_liveness_breakdown') IS NOT NULL THEN
    EXECUTE $mv$
      CREATE MATERIALIZED VIEW IF NOT EXISTS views.mv_agent_liveness_breakdown AS
      SELECT 1 AS cache_key, b.*, now() AS refreshed_at
      FROM views.v_agent_liveness_breakdown b
    $mv$;
    EXECUTE $mv$
      CREATE UNIQUE INDEX IF NOT EXISTS mv_agent_liveness_breakdown_singleton_idx
        ON views.mv_agent_liveness_breakdown (cache_key)
    $mv$;
  END IF;

  IF to_regclass('views.v_operator_stats') IS NOT NULL THEN
    EXECUTE $mv$
      CREATE MATERIALIZED VIEW IF NOT EXISTS views.mv_operator_stats AS
      SELECT 1 AS cache_key, o.*, now() AS refreshed_at FROM views.v_operator_stats o
    $mv$;
    EXECUTE $mv$
      CREATE UNIQUE INDEX IF NOT EXISTS mv_operator_stats_singleton_idx
        ON views.mv_operator_stats (cache_key)
    $mv$;
  END IF;
END;
$$;
