-- Agent views: current agentWallet + the joined agent record. Interpretations
-- over chain facts (architecture spec: "Two schema domains") — never columns on
-- the Ponder-written agent tables. Guarded on the identity tables existing (they
-- are Ponder-owned and absent on a fresh DB); replayed every worker startup.
DO $$
BEGIN
  IF to_regclass('public.agents') IS NULL THEN
    RAISE NOTICE 'views.v_agents skipped: public.agents not present yet';
    RETURN;
  END IF;

  -- Current agentWallet: the latest agentWallet metadata per agent, but only if
  -- it was set AFTER the agent's last ownership transfer (a transfer clears it).
  -- The value is the low 20 bytes of metadata_value (works for 32-byte ABI-padded
  -- and 20-byte raw encodings alike) — this `right(...,40)` MUST stay in sync with
  -- parseAgentWalletValue() in apps/indexer/src/agent-identity.ts (the tested
  -- canonical form of this extraction).
  -- Take the LATEST agentWallet write per agent, then extract the address only if
  -- the value carries a full 20-byte (40-hex) tail — an empty/short value (e.g. a
  -- `0x` clear seen in real Base data) yields NULL, matching parseAgentWalletValue.
  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_current_agent_wallet AS
    SELECT DISTINCT ON (m.agent_key)
      m.agent_key,
      CASE WHEN length(m.metadata_value::text) >= 42
           THEN '0x' || right(m.metadata_value::text, 40)
           ELSE NULL END AS agent_wallet
    FROM public.agent_metadata m
    JOIN public.agents a ON a.id = m.agent_key
    WHERE m.metadata_key = 'agentWallet'
      AND (m.block_number, m.log_index)
          > (a.last_transfer_block, a.last_transfer_log_index)
    ORDER BY m.agent_key, m.block_number DESC, m.log_index DESC
  $view$;

  -- Joined agent record: chain-fact identity + current wallet + registration file.
  EXECUTE $view$
    CREATE OR REPLACE VIEW views.v_agents AS
    SELECT
      a.id AS agent_key,
      a.chain_id, a.registry_address, a.agent_id, a.owner, a.agent_uri,
      a.created_block, a.created_timestamp,
      lower(w.agent_wallet) AS agent_wallet,
      r.name, r.description, r.image, r.x402_support, r.active
    FROM public.agents a
    LEFT JOIN views.v_current_agent_wallet w ON w.agent_key = a.id
    LEFT JOIN enrichment.agent_registration r ON r.agent_key = a.id
  $view$;
END;
$$;
