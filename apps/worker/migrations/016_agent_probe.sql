-- Liveness probe outcomes (agent-liveness spec: "Probe outcomes recorded for
-- every agent"). Worker-owned enrichment — probing is off-chain HTTP and never
-- touches indexing. One row per agent holding the LATEST outcome; failures are
-- recorded as facts (a dead URI must be distinguishable from never-probed).
CREATE TABLE IF NOT EXISTS enrichment.agent_probe (
  agent_key            text PRIMARY KEY,  -- `${chainId}:${registryAddress}:${agentId}`
  outcome              text NOT NULL,     -- 'ok' | 'unreachable' | 'invalid' | 'no_uri'
  probed_uri           text,              -- the agentURI probed (NULL for no_uri)
  http_status          integer,           -- last HTTP status when one was received
  consecutive_failures integer NOT NULL DEFAULT 0,
  probed_at            timestamptz NOT NULL DEFAULT now()
);
