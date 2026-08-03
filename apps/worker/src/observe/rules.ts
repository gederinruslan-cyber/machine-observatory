import {
  EXCLUDED_STEP_ATOMIC,
  MILESTONE_STEP,
  TOP_EARNER_ATOMIC,
  WHALE_ATOMIC,
  type ObservationKind,
  type ObservationSeverity,
} from "./config.js";

// Pure observation rules (feed spec: "Deterministic idempotent observation
// generator"). Each rule is a pure function of an in-memory snapshot — no DB, no
// clock, no chain reads — so the same inputs always yield the same observations and
// the DB unique constraint on dedup_key makes re-runs no-ops. The job (jobs/observe.ts)
// loads the snapshot from the classified views and persists the result. Tested in
// rules.test.ts.

export interface Observation {
  dedupKey: string;
  kind: ObservationKind;
  severity: ObservationSeverity;
  title: string;
  body: string;
  occurredAt: Date;
  refs: Record<string, unknown>;
}

export interface WhaleRow {
  settlementId: string;
  amountAtomic: bigint;
  blockTimestamp: number; // unix seconds
  sellerAgentId: string | null;
  sellerName: string | null;
}

export interface FacilitatorRow {
  facilitatorId: string;
  facilitatorName: string;
  walletCount: number;
  settlementCount: number;
  firstDate: Date | null;
}

export interface TopEarnerRow {
  agentKey: string;
  agentId: string;
  name: string | null;
  earningAtomic: bigint;
  earningCount: number;
}

export interface RuleInput {
  now: Date;
  agentsRegistered: number;
  excludedVolumeAtomic: bigint;
  whales: WhaleRow[];
  facilitators: FacilitatorRow[];
  topEarners: TopEarnerRow[];
}

type Rule = (input: RuleInput) => Observation[];

/** Format USDC atomic units (6 decimals) as a `$1,234.56` display string. */
export function usd(atomic: bigint): string {
  const neg = atomic < 0n;
  const v = neg ? -atomic : atomic;
  const cents = v / 10_000n; // truncate to 2 decimals
  const whole = cents / 100n;
  const frac = cents % 100n;
  return `${neg ? "-" : ""}$${group(whole)}.${frac.toString().padStart(2, "0")}`;
}

/** Thousands separators for a non-negative integer. */
function group(n: number | bigint): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Grouped count with a singular/plural noun, e.g. `1 settlement`, `9 settlements`. */
function plural(n: number, noun: string): string {
  return `${group(n)} ${noun}${n === 1 ? "" : "s"}`;
}

/** Register crosses each 10k boundary — one milestone per boundary reached. */
export function registerMilestones(input: RuleInput): Observation[] {
  const out: Observation[] = [];
  for (
    let b = MILESTONE_STEP;
    b <= input.agentsRegistered;
    b += MILESTONE_STEP
  ) {
    out.push({
      dedupKey: `register-milestone:${b}`,
      kind: "registration",
      severity: "pos",
      title: `The register passed ${group(b)} catalogued agents`,
      body:
        `The ERC-8004 identity registry crossed ${group(b)} agents on Base. ` +
        `Most carry no payment history yet — a directory of intentions waiting ` +
        `to become an economy.`,
      occurredAt: input.now,
      refs: { threshold: b },
    });
  }
  return out;
}

/** A single x402 settlement at or above the whale threshold. */
export function whaleSettlements(input: RuleInput): Observation[] {
  return input.whales
    .filter((w) => w.amountAtomic >= WHALE_ATOMIC)
    .map((w) => {
      const who = w.sellerName ?? "An agent";
      return {
        dedupKey: `whale:${w.settlementId}`,
        kind: "earnings" as const,
        severity: "hi" as const,
        title: `A single settlement of ${usd(w.amountAtomic)}`,
        body:
          `${who} received ${usd(w.amountAtomic)} in one x402 settlement — ` +
          `an outsized payment against the run of micropayments that fill the ledger.`,
        occurredAt: new Date(w.blockTimestamp * 1000),
        refs: {
          settlementId: w.settlementId,
          amountUsd: usd(w.amountAtomic),
          agentId: w.sellerAgentId,
        },
      };
    });
}

/** Cumulative wash + speculation volume crosses each exclusion milestone. */
export function excludedVolumeMilestones(input: RuleInput): Observation[] {
  const out: Observation[] = [];
  for (
    let b = EXCLUDED_STEP_ATOMIC;
    b <= input.excludedVolumeAtomic;
    b += EXCLUDED_STEP_ATOMIC
  ) {
    out.push({
      dedupKey: `wash-excluded:${b}`,
      kind: "anomaly",
      severity: "hi",
      title: `${usd(b)} of wash and speculation, excluded`,
      body:
        `The real-commerce filter has now excluded more than ${usd(b)} of ` +
        `round-tripped and speculative volume from the headline totals — ` +
        `believable numbers where competitors count spam.`,
      occurredAt: input.now,
      refs: { thresholdUsd: usd(b) },
    });
  }
  return out;
}

/** One observation per facilitator that actually classifies settlements — a
 *  facilitator with none is noise, not news, so it is skipped. */
export function facilitatorRotation(input: RuleInput): Observation[] {
  return input.facilitators
    .filter((f) => f.settlementCount > 0)
    .map((f) => ({
      dedupKey: `facilitator:${f.facilitatorId}`,
      kind: "anomaly" as const,
      severity: "pos" as const,
      title: `${f.facilitatorName} classifies ${plural(f.settlementCount, "settlement")}`,
      body:
        `We classify x402 by joining against the facilitator set rather than ` +
        `filtering at index time. ${f.facilitatorName} contributes ` +
        `${plural(f.walletCount, "facilitator wallet")}; ${group(f.settlementCount)} ` +
        `indexed settlements are labelled x402 through them — no re-indexing.`,
      occurredAt: f.firstDate ?? input.now,
      refs: {
        facilitatorId: f.facilitatorId,
        wallets: f.walletCount,
        settlements: f.settlementCount,
      },
    }));
}

/** An agent first seen with x402 earnings above the top-earner threshold. */
export function topEarners(input: RuleInput): Observation[] {
  return input.topEarners
    .filter((a) => a.earningAtomic >= TOP_EARNER_ATOMIC)
    .map((a) => {
      const who = a.name ?? `Agent ${a.agentId}`;
      return {
        dedupKey: `top-earner:${a.agentKey}`,
        kind: "newcomer" as const,
        severity: "pos" as const,
        title: `${who} breaks into the earners`,
        body:
          `${who} has cleared ${usd(a.earningAtomic)} across ` +
          `${plural(a.earningCount, "x402 settlement")} — enough to register as a ` +
          `top earner. Worth watching whether the earnings hold or fade.`,
        occurredAt: input.now,
        refs: {
          agentId: a.agentId,
          earningUsd: usd(a.earningAtomic),
          settlements: a.earningCount,
        },
      };
    });
}

export const RULES: { name: string; run: Rule }[] = [
  { name: "register-milestone", run: registerMilestones },
  { name: "whale", run: whaleSettlements },
  { name: "wash-excluded", run: excludedVolumeMilestones },
  { name: "facilitator", run: facilitatorRotation },
  { name: "top-earner", run: topEarners },
];

/**
 * Run every rule over the snapshot. A rule that throws is skipped (reported via
 * `onError`) so one bad rule never drops the others (feed spec: "One failing rule
 * does not abort the job").
 */
export function runRules(
  input: RuleInput,
  onError?: (rule: string, err: unknown) => void,
): Observation[] {
  const out: Observation[] = [];
  for (const { name, run } of RULES) {
    try {
      out.push(...run(input));
    } catch (err) {
      onError?.(name, err);
    }
  }
  return out;
}
