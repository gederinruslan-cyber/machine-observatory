-- views.v_settlements: archive + live as one continuous dataset (architecture
-- spec: "Historical backfill", scenario "All-time leaderboard"). Deduplicated on
-- settlement identity (id == `${chainId}:${txHash}:${logIndex}`), live winning,
-- so a block covered by both the archive seed and live indexing is counted once.
--
-- Guarded: the live settlements table is Ponder-owned and absent on a fresh DB
-- (before the indexer runs). Migrations replay every worker startup, so the view
-- is created as soon as the table exists — the worker never crashes meanwhile.
-- Local dev reads public.settlements; the prod views-flip repoints this source.
DO $$
BEGIN
  IF to_regclass('public.settlements') IS NULL THEN
    RAISE NOTICE 'views.v_settlements skipped: public.settlements not present yet';
    RETURN;
  END IF;

  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_settlements AS
    SELECT
      id, chain_id, tx_hash, log_index, block_number, block_timestamp,
      tx_from, authorizer, nonce, buyer, seller, amount, decode_source,
      confidence, 'live'::text AS source
    FROM public.settlements
    UNION ALL
    SELECT
      a.id, a.chain_id, a.tx_hash, a.log_index, a.block_number, a.block_timestamp,
      a.tx_from, a.authorizer, a.nonce, a.buyer, a.seller, a.amount, a.decode_source,
      a.confidence, 'archive'::text AS source
    FROM archive.payments_archive a
    WHERE NOT EXISTS (
      SELECT 1 FROM public.settlements s WHERE s.id = a.id
    )
  $view$;
END;
$$;
