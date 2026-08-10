// Enrichment worker: all off-chain, non-deterministic work lives here, never in
// Ponder handlers (design decision 8). Owns the `enrichment` schema exclusively.
import cron from "node-cron";

import { clusterAgentOperators } from "./jobs/agent-operator.js";
import { probeAgentLiveness } from "./jobs/agent-probe.js";
import { classifyCommerce } from "./jobs/commerce-class.js";
import { reportFacilitatorCandidates } from "./jobs/facilitator-candidates.js";
import { syncFacilitatorWallets } from "./jobs/facilitator-sync.js";
import { generateObservations } from "./jobs/observe.js";
import { reconcileX402Scan } from "./jobs/x402scan-reconcile.js";
import { log } from "./log.js";
import { migrate } from "./migrate.js";

async function runDailyJobs(): Promise<void> {
  try {
    await syncFacilitatorWallets();
  } catch (err) {
    log.error("facilitator-sync failed", err);
  }
  await reportFacilitatorCandidates();
  // After facilitator sync so is_x402 (and thus the x402 set) is current.
  try {
    await classifyCommerce();
  } catch (err) {
    log.error("commerce-class failed", err);
  }
  try {
    await reconcileX402Scan();
  } catch (err) {
    log.error("x402scan-reconcile failed", err);
  }
  // Probes liveness AND upserts registration decoration from the same fetch.
  try {
    await probeAgentLiveness();
  } catch (err) {
    log.error("agent-probe failed", err);
  }
  // After the probe so wallet/ownership-derived clusters see fresh data.
  try {
    await clusterAgentOperators();
  } catch (err) {
    log.error("agent-operator failed", err);
  }
  // Last: the feed reads the classified/agent views the jobs above refresh.
  try {
    await generateObservations();
  } catch (err) {
    log.error("observe failed", err);
  }
}

await migrate();

cron.schedule("0 6 * * *", () => void runDailyJobs(), { timezone: "UTC" });
log.info("worker up — facilitator sync scheduled daily at 06:00 UTC");

// `pnpm dev` sets RUN_ON_STARTUP so a fresh checkout syncs immediately instead
// of waiting for the next cron tick.
if (process.env.RUN_ON_STARTUP === "true") {
  await runDailyJobs();
}
