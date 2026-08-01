-- Registration detail for the agent profile (agent-profile spec: "Agent profile
-- endpoint" — includes services). A `views` passthrough over the worker-owned
-- enrichment.agent_registration so the API reads registration (incl. services)
-- through the views schema, never the enrichment table directly. The enrichment
-- table is created by migration 007, so no existence guard is needed.
CREATE OR REPLACE VIEW views.v_agent_registration AS
SELECT
  agent_key,
  name,
  description,
  image,
  services,
  x402_support,
  active
FROM enrichment.agent_registration;
