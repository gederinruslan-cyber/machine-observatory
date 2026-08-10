import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { and, asc, desc, eq } from "drizzle-orm";

import { DB, type Db } from "../db/db.module";
import {
  vAgentActivity,
  vAgentList,
  vAgentLiveness,
  vAgentOperator,
  vAgentPayments,
  vAgentRegistration,
  vAgents,
} from "../db/schema";
import { atomicToUsd } from "../usd";
import type {
  AgentListDto,
  AgentProfileDto,
  RecentSettlementDto,
} from "./agents.dto";

export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 100;
const RECENT_LIMIT = 25;

export type AgentSort = "earnings" | "recent";

export const LIVENESS_TIERS = [
  "earning",
  "reachable",
  "registered-only",
  "inert",
] as const;
export type LivenessTier = (typeof LIVENESS_TIERS)[number];

const isTier = (t: string): t is LivenessTier =>
  (LIVENESS_TIERS as readonly string[]).includes(t);

@Injectable()
export class AgentsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async list(opts: {
    limit?: number;
    offset?: number;
    sort?: AgentSort;
    tier?: string;
    operator?: string;
  }): Promise<AgentListDto> {
    const limit = Math.min(Math.max(opts.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    const offset = Math.max(opts.offset ?? 0, 0);
    const sort: AgentSort = opts.sort === "recent" ? "recent" : "earnings";
    if (opts.tier !== undefined && !isTier(opts.tier)) {
      throw new BadRequestException(
        `unknown tier "${opts.tier}" — expected one of ${LIVENESS_TIERS.join(", ")}`,
      );
    }
    const operator = opts.operator?.toLowerCase();

    // Deterministic order: primary sort key desc, tie-broken by agent_id asc.
    const orderBy =
      sort === "recent"
        ? [desc(vAgentList.createdBlock), asc(vAgentList.agentId)]
        : [desc(vAgentList.earningVolume), asc(vAgentList.agentId)];

    // Liveness + operator join in (still views-only reads); filters pre-page.
    const filters = [
      ...(opts.tier === undefined ? [] : [eq(vAgentLiveness.tier, opts.tier)]),
      ...(operator === undefined
        ? []
        : [eq(vAgentOperator.operatorId, operator)]),
    ];
    const base = this.db
      .select({
        list: vAgentList,
        tier: vAgentLiveness.tier,
        clusterSize: vAgentOperator.clusterSize,
      })
      .from(vAgentList)
      .leftJoin(
        vAgentLiveness,
        eq(vAgentLiveness.agentKey, vAgentList.agentKey),
      )
      .leftJoin(
        vAgentOperator,
        eq(vAgentOperator.agentKey, vAgentList.agentKey),
      );
    const rows = await (
      filters.length === 0 ? base : base.where(and(...filters))
    )
      .orderBy(...orderBy)
      .limit(limit)
      .offset(offset);

    return {
      agents: rows.map(({ list: r, tier, clusterSize }) => ({
        agentId: r.agentId ?? "0",
        name: r.name,
        agentWallet: r.agentWallet,
        active: r.active,
        livenessTier: tier,
        clusterSize: clusterSize ?? null,
        earningCount: r.earningCount ?? 0,
        earningVolumeUsd: atomicToUsd(r.earningVolume ?? "0"),
      })),
      limit,
      offset,
      sort,
      tier: opts.tier ?? null,
      operator: operator ?? null,
    };
  }

  async profile(agentId: string): Promise<AgentProfileDto> {
    const identity = (
      await this.db.select().from(vAgents).where(eq(vAgents.agentId, agentId))
    )[0];
    if (!identity) {
      throw new NotFoundException(`agent ${agentId} not found`);
    }
    const key = identity.agentKey!;

    const reg = (
      await this.db
        .select()
        .from(vAgentRegistration)
        .where(eq(vAgentRegistration.agentKey, key))
    )[0];

    const act = (
      await this.db
        .select()
        .from(vAgentActivity)
        .where(eq(vAgentActivity.agentKey, key))
    )[0];

    const recent = await this.db
      .select()
      .from(vAgentPayments)
      .where(eq(vAgentPayments.agentKey, key))
      .orderBy(desc(vAgentPayments.blockTimestamp))
      .limit(RECENT_LIMIT);

    const live = (
      await this.db
        .select()
        .from(vAgentLiveness)
        .where(eq(vAgentLiveness.agentKey, key))
    )[0];

    const op = (
      await this.db
        .select()
        .from(vAgentOperator)
        .where(eq(vAgentOperator.agentKey, key))
    )[0];

    return {
      agentId: identity.agentId ?? agentId,
      chainId: identity.chainId ?? "",
      registryAddress: identity.registryAddress ?? "",
      owner: identity.owner ?? "",
      agentUri: identity.agentUri,
      agentWallet: identity.agentWallet,
      registration: {
        name: reg?.name ?? null,
        description: reg?.description ?? null,
        image: reg?.image ?? null,
        services: Array.isArray(reg?.services)
          ? (reg.services as unknown[])
          : null,
        x402Support: reg?.x402Support ?? null,
        active: reg?.active ?? null,
      },
      liveness: {
        tier: live?.tier ?? null,
        // Provenance: null when never probed (spec: "null provenance").
        probeOutcome: live?.probeOutcome ?? null,
        probedAt: live?.probedAt?.toISOString() ?? null,
      },
      operator: {
        // Null when not yet clustered — never a fabricated cluster.
        operatorId: op?.operatorId ?? null,
        clusterSize: op?.clusterSize ?? null,
      },
      activity: {
        earningCount: act?.earningCount ?? 0,
        earningVolumeUsd: atomicToUsd(act?.earningVolume ?? "0"),
        spendCount: act?.spendCount ?? 0,
        spendVolumeUsd: atomicToUsd(act?.spendVolume ?? "0"),
      },
      recentSettlements: recent.map((s): RecentSettlementDto => ({
        settlementId: s.settlementId ?? "",
        role: s.role ?? "",
        amountUsd: atomicToUsd(s.amount ?? "0"),
        blockTimestamp: s.blockTimestamp ?? "0",
      })),
    };
  }
}
