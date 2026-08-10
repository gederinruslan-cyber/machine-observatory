import { Inject, Injectable } from "@nestjs/common";

import { DB, type Db } from "../db/db.module";
import {
  vAgentLivenessBreakdown,
  vAgentStats,
  vCommerceBreakdown,
  vOperatorStats,
  vStats,
} from "../db/schema";
import { atomicToUsd } from "../usd";
import type {
  AgentLivenessBreakdownDto,
  CommerceBreakdownItemDto,
  OperatorConcentrationDto,
  StatsDto,
} from "./stats.dto";

@Injectable()
export class StatsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Agent counts, defaulting to zero until the identity views exist (agents
   *  indexing may lag behind settlements). */
  private async agentCounts(): Promise<{
    agentsRegistered: number;
    agentsX402Linked: number;
  }> {
    try {
      const rows = await this.db.select().from(vAgentStats);
      const row = rows[0];
      return {
        agentsRegistered: row?.agentsRegistered ?? 0,
        agentsX402Linked: row?.agentsX402Linked ?? 0,
      };
    } catch {
      return { agentsRegistered: 0, agentsX402Linked: 0 };
    }
  }

  /** Liveness breakdown, zeroed until the liveness views exist (agent-liveness
   *  spec: single-source breakdown; surfaces render calibrating on zeros). */
  private async livenessBreakdown(): Promise<AgentLivenessBreakdownDto> {
    try {
      const rows = await this.db.select().from(vAgentLivenessBreakdown);
      const row = rows[0];
      return {
        earning: row?.earning ?? 0,
        reachable: row?.reachable ?? 0,
        registeredOnly: row?.registeredOnly ?? 0,
        inert: row?.inert ?? 0,
        total: row?.total ?? 0,
      };
    } catch {
      return {
        earning: 0,
        reachable: 0,
        registeredOnly: 0,
        inert: 0,
        total: 0,
      };
    }
  }

  /** Operator concentration, zeroed until the operator views exist. */
  private async operatorConcentration(): Promise<OperatorConcentrationDto> {
    try {
      const rows = await this.db.select().from(vOperatorStats);
      const row = rows[0];
      return {
        uniqueOperators: row?.uniqueOperators ?? 0,
        largestCluster: row?.largestCluster ?? 0,
        multiAgentOperators: row?.multiAgentOperators ?? 0,
        agentsInTop10Clusters: row?.agentsInTop10Clusters ?? 0,
        clusteredAgents: row?.clusteredAgents ?? 0,
      };
    } catch {
      return {
        uniqueOperators: 0,
        largestCluster: 0,
        multiAgentOperators: 0,
        agentsInTop10Clusters: 0,
        clusteredAgents: 0,
      };
    }
  }

  async stats(): Promise<StatsDto> {
    const rows = await this.db.select().from(vStats);
    const row = rows[0];
    const agents = await this.agentCounts();
    const agentLiveness = await this.livenessBreakdown();
    const operatorConcentration = await this.operatorConcentration();

    const indexed = row?.indexedSettlements ?? 0;
    const decoded = row?.decoded ?? 0;
    const decodedPct =
      indexed === 0 ? 0 : Math.round((decoded / indexed) * 10000) / 100;

    return {
      x402Payments: row?.x402Payments ?? 0,
      x402VolumeUsd: atomicToUsd(row?.x402Volume ?? "0"),
      uniqueBuyers: row?.uniqueBuyers ?? 0,
      uniqueSellers: row?.uniqueSellers ?? 0,
      uniqueFacilitators: row?.uniqueFacilitators ?? 0,
      realCommercePayments: row?.realCommercePayments ?? 0,
      realCommerceVolumeUsd: atomicToUsd(row?.realCommerceVolume ?? "0"),
      agentsRegistered: agents.agentsRegistered,
      agentsX402Linked: agents.agentsX402Linked,
      agentLiveness,
      operatorConcentration,
      diagnostics: {
        indexedSettlements: indexed,
        decodedPct,
        uniqueSenders: row?.uniqueSenders ?? 0,
      },
    };
  }

  async commerceBreakdown(): Promise<CommerceBreakdownItemDto[]> {
    const rows = await this.db.select().from(vCommerceBreakdown);
    return rows.map((r) => ({
      commerceClass: r.commerceClass ?? "unknown",
      payments: r.payments ?? 0,
      volumeUsd: atomicToUsd(r.volume ?? "0"),
    }));
  }
}
