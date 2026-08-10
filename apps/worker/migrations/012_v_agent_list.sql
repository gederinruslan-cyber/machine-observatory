-- Agents list/sort source (agent-profile spec: "Agents list endpoint"). Identity
-- + registration (v_agents) LEFT JOIN the activity rollup, so agents with no x402
-- activity still appear with zeros. The API sorts/paginates over this view.
-- Guarded on both inputs existing.
DO $$
BEGIN
  IF to_regclass('views.v_agents') IS NULL
     OR to_regclass('views.mv_agent_activity') IS NULL THEN
    RAISE NOTICE 'views.v_agent_list skipped: v_agents / v_agent_activity not present yet';
    RETURN;
  END IF;

  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_agent_list AS
    SELECT
      a.agent_key, a.chain_id, a.registry_address, a.agent_id, a.owner,
      a.agent_wallet, a.name, a.active, a.created_block,
      COALESCE(act.earning_count, 0)  AS earning_count,
      COALESCE(act.earning_volume, 0) AS earning_volume,
      COALESCE(act.spend_count, 0)    AS spend_count,
      COALESCE(act.spend_volume, 0)   AS spend_volume
    FROM views.v_agents a
    LEFT JOIN views.mv_agent_activity act ON act.agent_key = a.agent_key
  $view$;
END;
$$;
