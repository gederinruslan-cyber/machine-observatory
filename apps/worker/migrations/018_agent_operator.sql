-- Operator cluster assignments (operator-clustering spec: "Deterministic
-- operator clusters over control evidence"). Worker-owned interpretation over
-- chain facts (architecture spec: "Two schema domains") — the clustering job
-- fully rewrites this table each run, so transfers and wallet changes
-- self-heal on the next derivation.
CREATE TABLE IF NOT EXISTS enrichment.agent_operator (
  agent_key   text PRIMARY KEY,     -- `${chainId}:${registryAddress}:${agentId}`
  operator_id text NOT NULL,        -- min lowercased owner wallet in the cluster
  edges       text[] NOT NULL,      -- evidence: 'owner:<addr>' / 'wallet:<addr>'
  computed_at timestamptz NOT NULL DEFAULT now()
);
