-- Post-migration CI fixture: enrichment rows for the agent-profile lane. These
-- tables (enrichment.facilitator_wallets, enrichment.agent_registration) are
-- created by the worker migrations (001, 007), so this file MUST run AFTER the
-- migrations — the views are live joins, so inserting here lights up is_x402 and
-- the agent registration/activity without re-running migrations.

-- Facilitator = the tx_from of the seeded settlements → those settlements become
-- is_x402, so agent 1 (agentWallet = their seller/buyer) links as earning + spend.
INSERT INTO enrichment.facilitator_wallets
  (address, facilitator_id, facilitator_name, chain_id, synced_at)
VALUES
  ('0x772003a2e9c2ccc8af956870a37a66f64f8cec38', 'ci', 'CI Facilitator',
   'eip155:8453', now())
ON CONFLICT (address) DO NOTHING;

-- Registration for agent 1, so /agents/:id returns a populated profile.
INSERT INTO enrichment.agent_registration
  (agent_key, name, description, image, services, x402_support, active,
   source_uri, fetched_at)
VALUES
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:1',
   'Fixture Agent', 'A CI fixture agent for the profile lane.',
   'https://example.com/agent1.png',
   '[{"name":"web","endpoint":"https://example.com"}]'::jsonb,
   true, true, 'https://example.com/agents/1.json', now())
ON CONFLICT (agent_key) DO NOTHING;
