-- Post-migration CI fixture: operator cluster assignments (operator-clustering
-- change). enrichment.agent_operator is created by worker migration 018, so
-- this file MUST run AFTER the migrations, like the probe fixture. Two new
-- agents (5, 6) genuinely share an owner and form a two-agent cluster; the
-- earlier fixture agents (distinct owners) are seeded as singletons —
-- assignments mirror exactly what the clustering job would derive from these
-- chain facts, exercising cluster_size, the operator filter, and the
-- concentration aggregate in the integration lane.

INSERT INTO public.agents
  (id, chain_id, registry_address, agent_id, owner, agent_uri,
   last_transfer_block, last_transfer_log_index, created_block, created_timestamp)
VALUES
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:5',
   'eip155:8453', '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432', 5,
   '0xowner0000000000000000000000000000000005',
   'https://example.com/agents/5.json', 41664200, 0, 41664200, 1770000400),
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:6',
   'eip155:8453', '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432', 6,
   '0xowner0000000000000000000000000000000005',
   'https://example.com/agents/6.json', 41664300, 0, 41664300, 1770000500)
ON CONFLICT (id) DO NOTHING;

INSERT INTO enrichment.agent_operator (agent_key, operator_id, edges, computed_at)
VALUES
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:1',
   '0xowner0000000000000000000000000000000001',
   ARRAY['owner:0xowner0000000000000000000000000000000001'], now()),
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:2',
   '0xowner0000000000000000000000000000000002',
   ARRAY['owner:0xowner0000000000000000000000000000000002'], now()),
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:3',
   '0xowner0000000000000000000000000000000003',
   ARRAY['owner:0xowner0000000000000000000000000000000003'], now()),
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:4',
   '0xowner0000000000000000000000000000000004',
   ARRAY['owner:0xowner0000000000000000000000000000000004'], now()),
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:5',
   '0xowner0000000000000000000000000000000005',
   ARRAY['owner:0xowner0000000000000000000000000000000005'], now()),
  ('eip155:8453:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432:6',
   '0xowner0000000000000000000000000000000005',
   ARRAY['owner:0xowner0000000000000000000000000000000005'], now())
ON CONFLICT (agent_key) DO NOTHING;
