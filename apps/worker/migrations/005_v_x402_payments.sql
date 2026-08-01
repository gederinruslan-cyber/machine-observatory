-- views.v_x402_payments: read-time x402 classification (architecture spec:
-- "Superset indexing with join-time classification"). is_x402 is a join against
-- enrichment.facilitator_wallets on lowercased tx_from + chain_id — never an
-- index-time filter or a chain-fact column. A facilitator-wallet batch added to
-- the enrichment table retro-labels history on the next read, no re-indexing.
-- commerce_class is LEFT JOINed from the worker-owned derived table; unevaluated
-- rows read as 'unknown'.
--
-- Guarded on v_settlements (which is itself guarded on the live table existing).
DO $$
BEGIN
  IF to_regclass('views.v_settlements') IS NULL THEN
    RAISE NOTICE 'views.v_x402_payments skipped: views.v_settlements not present yet';
    RETURN;
  END IF;

  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_x402_payments AS
    SELECT
      v.*,
      (fw.address IS NOT NULL) AS is_x402,
      fw.facilitator_id,
      fw.facilitator_name,
      COALESCE(cc.commerce_class, 'unknown') AS commerce_class
    FROM views.v_settlements v
    LEFT JOIN enrichment.facilitator_wallets fw
      ON fw.address = lower(v.tx_from) AND fw.chain_id = v.chain_id
    LEFT JOIN enrichment.commerce_class cc
      ON cc.settlement_id = v.id
  $view$;
END;
$$;
