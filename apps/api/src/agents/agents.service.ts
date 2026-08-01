import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { asc, desc, eq } from "drizzle-orm";

import { DB, type Db } from "../db/db.module";
import {
  vAgentActivity,
  vAgentList,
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

@Injectable()
export class AgentsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async list(opts: {
    limit?: number;
    offset?: number;
    sort?: AgentSort;
  }): Promise<AgentListDto> {
    const limit = Math.min(Math.max(opts.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    const offset = Math.max(opts.offset ?? 0, 0);
    const sort: AgentSort = opts.sort === "recent" ? "recent" : "earnings";

    // Deterministic order: primary sort key desc, tie-broken by agent_id asc.
    const orderBy =
      sort === "recent"
        ? [desc(vAgentList.createdBlock), asc(vAgentList.agentId)]
        : [desc(vAgentList.earningVolume), asc(vAgentList.agentId)];

    const rows = await this.db
      .select()
      .from(vAgentList)
      .orderBy(...orderBy)
      .limit(limit)
      .offset(offset);

    return {
      agents: rows.map((r) => ({
        agentId: r.agentId ?? "0",
        name: r.name,
        agentWallet: r.agentWallet,
        active: r.active,
        earningCount: r.earningCount ?? 0,
        earningVolumeUsd: atomicToUsd(r.earningVolume ?? "0"),
      })),
      limit,
      offset,
      sort,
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
