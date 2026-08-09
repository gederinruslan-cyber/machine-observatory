import { probeRegistration } from "../agents/registration.js";
import { pool } from "../db.js";
import { log } from "../log.js";

// Liveness probe job (agent-liveness spec: "Probe outcomes recorded for every
// agent", "Stale-first probe cadence"). Supersedes the registration-only
// enrichment job: one fetch per agent now produces BOTH the probe outcome row
// (always — failures are facts) and, on success, the registration decoration
// upsert (agent-identity spec: "Registration-file enrichment"). Soft-failing
// and bounded — never blocks or fails chain indexing.

/** Per-run cap (design open question default) — env-tunable so an operator can
 *  throttle a run without a deploy. */
export const PROBE_BATCH = Number(process.env.AGENT_PROBE_BATCH ?? 500);
/** Re-probe agents whose latest outcome is older than this. */
export const STALE_DAYS = 7;

interface AgentRow {
  id: string;
  agent_uri: string | null;
}

/** Upsert the latest probe outcome; failures increment the consecutive count. */
async function recordOutcome(
  agentKey: string,
  outcome: "ok" | "unreachable" | "invalid" | "no_uri",
  probedUri: string | null,
  httpStatus: number | null,
): Promise<void> {
  const isFailure = outcome === "unreachable" || outcome === "invalid";
  await pool.query(
    `INSERT INTO enrichment.agent_probe
       (agent_key, outcome, probed_uri, http_status, consecutive_failures, probed_at)
     VALUES ($1, $2, $3, $4, CASE WHEN $5::boolean THEN 1 ELSE 0 END, now())
     ON CONFLICT (agent_key) DO UPDATE SET
       outcome = EXCLUDED.outcome,
       probed_uri = EXCLUDED.probed_uri,
       http_status = EXCLUDED.http_status,
       consecutive_failures = CASE WHEN $5::boolean
         THEN enrichment.agent_probe.consecutive_failures + 1 ELSE 0 END,
       probed_at = now()`,
    [agentKey, outcome, probedUri, httpStatus, isFailure],
  );
}

export async function probeAgentLiveness(): Promise<void> {
  let rows: AgentRow[];
  try {
    // Stale-first (spec: "Never-probed agents go first"): agents with no
    // outcome row lead, then the stalest outcomes; fresh outcomes are skipped
    // entirely. Bounded per run — later runs pick up the rest.
    const res = await pool.query<AgentRow>(
      `SELECT a.id, a.agent_uri
       FROM public.agents a
       LEFT JOIN enrichment.agent_probe p ON p.agent_key = a.id
       WHERE p.agent_key IS NULL
          OR p.probed_at < now() - make_interval(days => $1)
       ORDER BY (p.agent_key IS NULL) DESC, p.probed_at ASC NULLS FIRST, a.id ASC
       LIMIT $2`,
      [STALE_DAYS, PROBE_BATCH],
    );
    rows = res.rows;
  } catch (err) {
    // agents table absent until the indexer has run — degrade to a warning.
    log.warn(
      `agent-probe: query failed (public.agents missing?): ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return;
  }

  const tally = { ok: 0, unreachable: 0, invalid: 0, no_uri: 0 };
  for (const row of rows) {
    try {
      if (!row.agent_uri) {
        // No URI: a recorded state, reached without any HTTP request.
        await recordOutcome(row.id, "no_uri", null, null);
        tally.no_uri += 1;
        continue;
      }

      const result = await probeRegistration(row.agent_uri);
      if (result.outcome === "ok") {
        await recordOutcome(row.id, "ok", row.agent_uri, null);
        const f = result.fields;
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
            f.name,
            f.description,
            f.image,
            f.services === null ? null : JSON.stringify(f.services),
            f.x402Support,
            f.active,
            row.agent_uri,
          ],
        );
        tally.ok += 1;
      } else {
        await recordOutcome(
          row.id,
          result.outcome,
          row.agent_uri,
          result.outcome === "unreachable" ? result.httpStatus : null,
        );
        tally[result.outcome] += 1;
      }
    } catch (err) {
      // Soft-fail per agent — never let enrichment touch indexing.
      log.warn(
        `agent-probe: failed for ${row.id}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
  log.info(
    `agent-probe: ${rows.length} probed — ` +
      `ok ${tally.ok}, unreachable ${tally.unreachable}, ` +
      `invalid ${tally.invalid}, no_uri ${tally.no_uri}`,
  );
}
