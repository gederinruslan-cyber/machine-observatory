-- Cached per-agent activity rollup (stats-cache spec). v_agent_activity
-- re-aggregates the full attribution join on every read (~2s per reference at
-- 1.95M settlements) and is joined by the agent list, liveness, and operator
-- views — compounding to ~5s page loads. Materialized here, refreshed with the
-- other caches; the live v_agent_payments/v_agent_activity stay as the audit
-- path. Named 011a so it sorts after 011 (its source) and before 012/017/019
-- (its consumers) in the replayed migration sequence.
DO $$
BEGIN
  IF to_regclass('views.v_agent_activity') IS NULL THEN
    RAISE NOTICE 'views.mv_agent_activity skipped: v_agent_activity not present yet';
    RETURN;
  END IF;

  EXECUTE $mv$
    CREATE MATERIALIZED VIEW IF NOT EXISTS views.mv_agent_activity AS
    SELECT a.*, now() AS refreshed_at FROM views.v_agent_activity a
  $mv$;
  EXECUTE $mv$
    CREATE UNIQUE INDEX IF NOT EXISTS mv_agent_activity_agent_key_idx
      ON views.mv_agent_activity (agent_key)
  $mv$;
END;
$$;
