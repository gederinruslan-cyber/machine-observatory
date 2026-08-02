-- Post-migration CI fixture: observation rows for the feed lane. The
-- enrichment.observations table is created by worker migration 014, so this file
-- MUST run AFTER the migrations. views.v_feed (migration 015) reads these rows, so
-- the real-DB /feed e2e asserts a non-empty, newest-first, kind-filterable feed.
-- Mirrors what the observe job would generate; kept minimal and deterministic.
INSERT INTO enrichment.observations
  (dedup_key, kind, severity, title, body, occurred_at, refs)
VALUES
  ('register-milestone:10000', 'registration', 'pos',
   'The register passed 10,000 catalogued agents',
   'The ERC-8004 identity registry crossed 10,000 agents on Base.',
   '2026-07-30T09:00:00Z', '{"threshold":10000}'::jsonb),
  ('whale:ci-s1', 'earnings', 'hi',
   'A single settlement of $75.00',
   'Fixture Agent received $75.00 in one x402 settlement.',
   '2026-08-01T14:55:00Z',
   '{"settlementId":"ci-s1","amountUsd":"$75.00","agentId":"1"}'::jsonb),
  ('top-earner:ci-k1', 'newcomer', 'pos',
   'Fixture Agent breaks into the earners',
   'Fixture Agent has cleared $128.45 across 41 x402 settlements.',
   '2026-08-02T03:14:00Z',
   '{"agentId":"1","earningUsd":"$128.45","settlements":41}'::jsonb),
  ('wash-excluded:1000000000', 'anomaly', 'hi',
   '$1,000.00 of wash and speculation, excluded',
   'The real-commerce filter has excluded more than $1,000.00 of round-tripped volume.',
   '2026-08-01T22:40:00Z', '{"thresholdUsd":"$1,000.00"}'::jsonb)
ON CONFLICT (dedup_key) DO NOTHING;
