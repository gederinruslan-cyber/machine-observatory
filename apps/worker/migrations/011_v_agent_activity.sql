-- Per-agent x402 activity rollup (agent-profile spec: "Per-agent x402 activity
-- rollup"). Aggregates the identity↔payments join by agent; earning = agent is
-- the seller (strong), spend = agent is the buyer (best-effort). A `views` view,
-- never a chain-fact column. Guarded on v_agent_payments existing.
DO $$
BEGIN
  IF to_regclass('views.v_agent_payments') IS NULL THEN
    RAISE NOTICE 'views.v_agent_activity skipped: v_agent_payments not present yet';
    RETURN;
  END IF;

  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_agent_activity AS
    SELECT
      agent_key,
      agent_id,
      count(*) FILTER (WHERE role = 'earning')                  AS earning_count,
      COALESCE(sum(amount) FILTER (WHERE role = 'earning'), 0)  AS earning_volume,
      count(*) FILTER (WHERE role = 'spend')                    AS spend_count,
      COALESCE(sum(amount) FILTER (WHERE role = 'spend'), 0)    AS spend_volume
    FROM views.v_agent_payments
    GROUP BY agent_key, agent_id
  $view$;
END;
$$;
