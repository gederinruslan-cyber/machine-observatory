import { pool } from "../db.js";
import { fetchRegistration } from "../agents/registration.js";
import { log } from "../log.js";

// Registration-file enrichment (agent-identity spec: "Registration-file
// enrichment"). Fetches each agent's agentURI → JSON into enrichment.agent_registration.
// Soft-failing and bounded — never blocks or fails chain indexing (mirrors
// facilitator-sync / commerce-class). Retried on later runs for anything missing.

const BATCH = 50;

interface AgentRow {
  id: string;
  agent_uri: string;
}

export async function enrichAgentRegistrations(): Promise<void> {
  let rows: AgentRow[];
  try {
    // Agents with a URI that we have not fetched yet — bounded per run; later
    // runs pick up the rest and any newly-registered agents.
    const res = await pool.query<AgentRow>(
      `SELECT a.id, a.agent_uri
       FROM public.agents a
       LEFT JOIN enrichment.agent_registration r ON r.agent_key = a.id
       WHERE a.agent_uri IS NOT NULL AND r.agent_key IS NULL
       LIMIT ${BATCH}`,
    );
    rows = res.rows;
  } catch (err) {
    // agents table absent until the indexer has run — degrade to a warning.
    log.warn(
      `agent-registration: query failed (public.agents missing?): ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return;
  }

  let fetched = 0;
  for (const row of rows) {
    try {
      const fields = await fetchRegistration(row.agent_uri);
      if (!fields) {
        log.warn(`agent-registration: unresolved agentURI for ${row.id}`);
        continue;
      }
      await pool.query(
        `INSERT INTO enrichment.agent_registration
           (agent_key, name, description, image, services, x402_support, active, source_uri, fetched_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
         ON CONFLICT (agent_key) DO UPDATE SET
           name = EXCLUDED.name, description = EXCLUDED.description,
           image = EXCLUDED.image, services = EXCLUDED.services,
           x402_support = EXCLUDED.x402_support, active = EXCLUDED.active,
           source_uri = EXCLUDED.source_uri, fetched_at = EXCLUDED.fetched_at`,
        [
          row.id,
          fields.name,
          fields.description,
          fields.image,
          fields.services === null ? null : JSON.stringify(fields.services),
          fields.x402Support,
          fields.active,
          row.agent_uri,
        ],
      );
      fetched += 1;
    } catch (err) {
      // Soft-fail per agent — never let enrichment touch indexing.
      log.warn(
        `agent-registration: failed for ${row.id}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
  log.info(
    `agent-registration: fetched ${fetched}/${rows.length} registration files`,
  );
}
