-- Aggregate views backing the API (architecture spec: "API decoupled from
-- indexer" — the API reads these, never chain-fact tables). Classified x402
-- figures are distinct from raw superset diagnostics (proposal: credibility rule).
-- Guarded on v_x402_payments (transitively on the live table existing).
DO $$
BEGIN
  IF to_regclass('views.v_x402_payments') IS NULL THEN
    RAISE NOTICE 'views.v_stats / v_commerce_breakdown skipped: v_x402_payments not present yet';
    RETURN;
  END IF;

  -- Single-row headline aggregate. Volumes are numeric(78,0) USDC atomic units;
  -- the API serializes them as strings (no JS number coercion).
  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_stats AS
    SELECT
      count(*) FILTER (WHERE is_x402)                        AS x402_payments,
      COALESCE(sum(amount) FILTER (WHERE is_x402), 0)        AS x402_volume,
      count(DISTINCT buyer) FILTER (WHERE is_x402)           AS unique_buyers,
      count(DISTINCT seller) FILTER (WHERE is_x402)          AS unique_sellers,
      count(DISTINCT facilitator_id) FILTER (WHERE is_x402)  AS unique_facilitators,
      count(*) FILTER (WHERE is_x402 AND commerce_class = 'real')
                                                             AS real_commerce_payments,
      COALESCE(sum(amount) FILTER (WHERE is_x402 AND commerce_class = 'real'), 0)
                                                             AS real_commerce_volume,
      -- Raw superset diagnostics (not x402 figures).
      count(*)                                               AS indexed_settlements,
      count(*) FILTER (WHERE decode_source = 'calldata')     AS decoded,
      -- Lowercased so archive (stored lowercased) and live rows never split a
      -- sender across casing; mirrors the facilitator-join convention.
      count(DISTINCT lower(tx_from))                         AS unique_senders
    FROM views.v_x402_payments
  $view$;

  -- Counts and USDC volume grouped by commerce_class, over x402 payments only.
  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_commerce_breakdown AS
    SELECT
      commerce_class,
      count(*)                     AS payments,
      COALESCE(sum(amount), 0)     AS volume
    FROM views.v_x402_payments
    WHERE is_x402
    GROUP BY commerce_class
  $view$;
END;
$$;
