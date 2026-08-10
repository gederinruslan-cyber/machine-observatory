-- Identity ↔ payments join (agent-identity spec: "Identity to payments join").
-- Attributes x402 settlements to a named agent via its current agentWallet:
-- seller-side is earnings (the strong link — agentWallet IS the receive address);
-- buyer-side is spend (best-effort — an agent may pay from another address).
-- A `views` view, never a column on chain-fact tables. Guarded on both inputs.
--
-- Written as two equality joins UNIONed (earning wins when both sides match)
-- rather than one OR join: the OR forces a nested loop the planner cannot
-- decompose — quadratic over agents × settlements (observed: 14 minutes vs
-- under 2 seconds at 1.95M archived settlements). Semantics are identical.
DO $$
BEGIN
  IF to_regclass('views.v_agents') IS NULL
     OR to_regclass('views.v_x402_payments') IS NULL THEN
    RAISE NOTICE 'views.v_agent_payments skipped: v_agents / v_x402_payments not present yet';
    RETURN;
  END IF;

  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_agent_payments AS
    SELECT
      ag.agent_key,
      ag.agent_id,
      p.id AS settlement_id,
      'earning'::text AS role,
      p.amount,
      p.block_timestamp
    FROM views.v_agents ag
    JOIN views.v_x402_payments p
      ON p.is_x402
     AND ag.agent_wallet IS NOT NULL
     AND lower(p.seller) = ag.agent_wallet
    UNION ALL
    SELECT
      ag.agent_key,
      ag.agent_id,
      p.id AS settlement_id,
      'spend'::text AS role,
      p.amount,
      p.block_timestamp
    FROM views.v_agents ag
    JOIN views.v_x402_payments p
      ON p.is_x402
     AND ag.agent_wallet IS NOT NULL
     AND lower(p.buyer) = ag.agent_wallet
     AND lower(p.seller) IS DISTINCT FROM ag.agent_wallet
  $view$;
END;
$$;
