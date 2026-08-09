-- Post-migration CI fixture: liveness probe outcomes (agent-liveness change).
-- enrichment.agent_probe is created by worker migration 016, so this file MUST
-- run AFTER the migrations, like seed-agents-enrichment.sql. Together with the
-- agents seeded earlier this places the fixture population in all four tiers:
--
--   agent 1: earning          (attributed settlements; probe deliberately
--                              'unreachable' to lock the earning > probe
--                              precedence — payments dominate metadata)
--   agent 2: registered-only  (has agentURI, NO probe row — never probed)
--   agent 3: reachable        (probe 'ok', no attributed payments)
--   agent 4: inert            (no agentURI, probe 'no_uri')

INSERT INTO public.agents
  (id, chain_id, registry_address, agent_id, owner, agent_uri,
   last_transfer_block, last_transfer_log_index, created_block, created_timestamp)
VALUES
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:3',
   'eip155:8453', '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432', 3,
   '0xowner0000000000000000000000000000000003',
   'https://example.com/agents/3.json', 41664000, 0, 41664000, 1770000200),
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:4',
   'eip155:8453', '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432', 4,
   '0xowner0000000000000000000000000000000004',
   NULL, 41664100, 0, 41664100, 1770000300)
ON CONFLICT (id) DO NOTHING;

INSERT INTO enrichment.agent_probe
  (agent_key, outcome, probed_uri, http_status, consecutive_failures, probed_at)
VALUES
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:1',
   'unreachable', 'https://example.com/agents/1.json', 503, 2, now()),
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:3',
   'ok', 'https://example.com/agents/3.json', NULL, 0, now()),
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:4',
   'no_uri', NULL, NULL, 0, now())
ON CONFLICT (agent_key) DO NOTHING;
