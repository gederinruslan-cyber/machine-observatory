-- CI-only ERC-8004 agent-identity fixture (agent-identity change). Mirrors the
-- Ponder-created identity tables (source of truth: apps/indexer/ponder.schema.ts;
-- Ponder stores t.hex()/t.text() as text, t.bigint() as numeric(78,0),
-- t.integer() as integer). Applied by .github/workflows/ci.yml BEFORE the worker
-- migrations, so the guarded agent views (008-010) build against real rows.
--
-- If ponder.schema.ts changes, re-derive this file — the integration lane failing
-- on a column mismatch is the drift signal.

CREATE TABLE IF NOT EXISTS public.agents (
  id                      text PRIMARY KEY,
  chain_id                text NOT NULL,
  registry_address        text NOT NULL,
  agent_id                numeric(78,0) NOT NULL,
  owner                   text NOT NULL,
  agent_uri               text,
  last_transfer_block     numeric(78,0) NOT NULL,
  last_transfer_log_index integer NOT NULL,
  created_block           numeric(78,0) NOT NULL,
  created_timestamp       numeric(78,0) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.agent_metadata (
  id               text PRIMARY KEY,
  agent_key        text NOT NULL,
  chain_id         text NOT NULL,
  registry_address text NOT NULL,
  agent_id         numeric(78,0) NOT NULL,
  metadata_key     text NOT NULL,
  metadata_value   text NOT NULL,
  block_number     numeric(78,0) NOT NULL,
  log_index        integer NOT NULL,
  block_timestamp  numeric(78,0) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.agent_transfers (
  id               text PRIMARY KEY,
  agent_key        text NOT NULL,
  chain_id         text NOT NULL,
  registry_address text NOT NULL,
  agent_id         numeric(78,0) NOT NULL,
  "from"           text NOT NULL,
  "to"             text NOT NULL,
  block_number     numeric(78,0) NOT NULL,
  log_index        integer NOT NULL,
  block_timestamp  numeric(78,0) NOT NULL
);

-- Two agents on the canonical registry. Agent 1 has a current agentWallet set
-- after its mint; Agent 2's agentWallet is cleared by a later transfer.
INSERT INTO public.agents
  (id, chain_id, registry_address, agent_id, owner, agent_uri,
   last_transfer_block, last_transfer_log_index, created_block, created_timestamp)
VALUES
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:1',
   'eip155:8453', '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432', 1,
   '0xowner0000000000000000000000000000000001',
   'https://example.com/agents/1.json', 41663800, 0, 41663800, 1770000000),
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:2',
   'eip155:8453', '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432', 2,
   '0xowner0000000000000000000000000000000002',
   'https://example.com/agents/2.json', 41680000, 0, 41663900, 1770000100)
ON CONFLICT (id) DO NOTHING;

-- Agent 1: agentWallet set at block 41670000 (after its mint at 41663800) → current.
-- Value is 32-byte ABI-padded (the low 20 bytes are the address).
INSERT INTO public.agent_metadata
  (id, agent_key, chain_id, registry_address, agent_id,
   metadata_key, metadata_value, block_number, log_index, block_timestamp)
VALUES
  ('eip155:8453:0xa1:0',
   'eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:1',
   'eip155:8453', '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432', 1,
   'agentWallet',
   '0x000000000000000000000000e9030014f5dae217d0a152f02a043567b16c1abf',
   41670000, 0, 1770010000),
  -- Agent 2: agentWallet set at 41670000 but transferred at 41680000 → cleared.
  ('eip155:8453:0xa2:0',
   'eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:2',
   'eip155:8453', '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432', 2,
   'agentWallet',
   '0x000000000000000000000000000000000000000000000000000000000000dead',
   41670000, 0, 1770010000)
ON CONFLICT (id) DO NOTHING;

-- A settlement where agent 1's wallet is the BUYER, so the agent-profile fixture
-- exercises the spend side of the identity↔payments join (settlement 1 from
-- seed.sql already has agent 1's wallet as seller → earning). tx_from is the
-- facilitator seeded post-migration in seed-agents-enrichment.sql (→ is_x402).
INSERT INTO public.settlements
  (id, chain_id, tx_hash, log_index, block_number, block_timestamp,
   tx_from, authorizer, nonce, buyer, seller, amount, decode_source, confidence)
VALUES
  ('eip155:8453:0xa9enttestspend000000000000000000000000000000000000000000000:0',
   'eip155:8453', '0xa9enttestspend', 0, 48506400, 1783802000,
   '0x772003a2e9c2ccc8af956870a37a66f64f8cec38',
   '0xe9030014f5dae217d0a152f02a043567b16c1abf', '0xnoncespend',
   '0xe9030014f5dae217d0a152f02a043567b16c1abf',
   '0x1111111111111111111111111111111111111111',
   5000, 'calldata', 'confirmed')
ON CONFLICT (id) DO NOTHING;
