-- Schemas and the historical archive table for x402 classification + backfill.
-- Worker-owned, like enrichment (architecture spec: "Two schema domains").
-- Idempotent (IF NOT EXISTS / OR REPLACE) — replayed on every worker startup.

-- Stable read schema: product-facing views join chain facts + enrichment here.
-- The API reads this schema, never chain-fact tables directly.
CREATE SCHEMA IF NOT EXISTS views;

-- Archive schema: one-time historical seed only (architecture spec: "Historical
-- backfill via one-shot extraction"). No recurring writer.
CREATE SCHEMA IF NOT EXISTS archive;

-- Full Base history seeded once via a sender/topic-filtered extraction. Columns
-- mirror the Ponder-written settlements table 1:1 so the classification join is
-- identical for archived and live rows. Ponder stores t.bigint() as numeric(78,0).
CREATE TABLE IF NOT EXISTS archive.payments_archive (
  id              text PRIMARY KEY,        -- `${chainId}:${txHash}:${logIndex}`
  chain_id        text NOT NULL,           -- CAIP-2, e.g. eip155:8453
  tx_hash         text NOT NULL,
  log_index       integer NOT NULL,
  block_number    numeric(78, 0) NOT NULL,
  block_timestamp numeric(78, 0) NOT NULL,
  tx_from         text NOT NULL,           -- facilitator attribution key
  authorizer      text NOT NULL,
  nonce           text NOT NULL,
  buyer           text,
  seller          text,
  amount          numeric(78, 0),          -- USDC atomic units (6 decimals)
  decode_source   text NOT NULL,           -- 'calldata' | 'needs_receipt' | 'receipt'
  confidence      text NOT NULL            -- 'confirmed' | 'probable'
);

-- Read-only-after-seed guard: writes are rejected unless the session sets
-- app.archive_seeding = 'on' (only the one-shot seed script does). Enforces the
-- spec's "Archive is read-only after seed" scenario without relying on role
-- grants (the app connects as the owning role in dev).
CREATE OR REPLACE FUNCTION archive.reject_unless_seeding()
  RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.archive_seeding', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'archive.payments_archive is read-only after seed '
      '(set app.archive_seeding = ''on'' in the one-shot seed script to write)';
  END IF;
  -- NEW is NULL for DELETE; returning it would silently skip the row even when
  -- seeding is enabled. COALESCE lets all three operations through once flagged.
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS payments_archive_readonly ON archive.payments_archive;
CREATE TRIGGER payments_archive_readonly
  BEFORE INSERT OR UPDATE OR DELETE ON archive.payments_archive
  FOR EACH ROW EXECUTE FUNCTION archive.reject_unless_seeding();
