-- Identity ↔ payments join (agent-identity spec: "Identity to payments join").
-- Attributes x402 settlements to a named agent via its current agentWallet:
-- seller-side is earnings (the strong link — agentWallet IS the receive address);
-- buyer-side is spend (best-effort — an agent may pay from another address).
-- A `views` view, never a column on chain-fact tables. Guarded on both inputs.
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
      CASE WHEN lower(p.seller) = ag.agent_wallet THEN 'earning' ELSE 'spend' END
        AS role,
      p.amount,
      p.block_timestamp
    FROM views.v_agents ag
    JOIN views.v_x402_payments p
      ON p.is_x402
     AND ag.agent_wallet IS NOT NULL
     AND (lower(p.seller) = ag.agent_wallet OR lower(p.buyer) = ag.agent_wallet)
  $view$;
END;
$$;
