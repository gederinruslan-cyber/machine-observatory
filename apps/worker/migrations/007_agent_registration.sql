-- Off-chain agent registration files (agentURI → JSON). Worker-owned enrichment
-- (architecture spec: "Two schema domains") — decoration over the chain-fact
-- identity, never required for indexing. Keyed by agent (matches agents.id).
CREATE TABLE IF NOT EXISTS enrichment.agent_registration (
  agent_key    text PRIMARY KEY,   -- `${chainId}:${registryAddress}:${agentId}`
  name         text,
  description  text,
  image        text,
  services     jsonb,              -- services[] from the registration file
  x402_support boolean,
  active       boolean,
  source_uri   text,               -- the agentURI resolved
  fetched_at   timestamptz NOT NULL DEFAULT now()
);
