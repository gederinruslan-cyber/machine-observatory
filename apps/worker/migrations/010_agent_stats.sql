-- Agent-count aggregate backing the API /stats (agent-identity spec: "API
-- surfaces agent counts"). Read from the views schema, never chain-fact tables.
-- Guarded on the agent views existing.
DO $$
BEGIN
  IF to_regclass('views.v_agents') IS NULL
     OR to_regclass('views.v_agent_payments') IS NULL THEN
    RAISE NOTICE 'views.v_agent_stats skipped: v_agents / v_agent_payments not present yet';
    RETURN;
  END IF;

  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_agent_stats AS
    SELECT
      (SELECT count(*) FROM views.v_agents)::bigint AS agents_registered,
      (SELECT count(DISTINCT agent_key) FROM views.v_agent_payments)::bigint
        AS agents_x402_linked
  $view$;
END;
$$;
