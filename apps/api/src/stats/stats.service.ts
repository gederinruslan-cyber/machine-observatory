import { Inject, Injectable } from "@nestjs/common";

import { DB, type Db } from "../db/db.module";
import {
  mvAgentLivenessBreakdown,
  mvAgentStats,
  mvCommerceBreakdown,
  mvOperatorStats,
  mvStats,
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

  /** Cached agent counts, defaulting to zero until the cache is populated
   *  (agents indexing may lag behind settlements). */
  private async agentCounts(): Promise<{
    agentsRegistered: number;
    agentsX402Linked: number;
    refreshedAt: Date | null;
  }> {
    try {
      const rows = await this.db.select().from(mvAgentStats);
      const row = rows[0];
      return {
        agentsRegistered: row?.agentsRegistered ?? 0,
        agentsX402Linked: row?.agentsX402Linked ?? 0,
        refreshedAt: row?.refreshedAt ?? null,
      };
    } catch {
      return { agentsRegistered: 0, agentsX402Linked: 0, refreshedAt: null };
    }
  }

  /** Cached liveness breakdown, zeroed until refreshed (agent-liveness
   *  spec: single-source breakdown; surfaces render calibrating on zeros). */
  private async livenessBreakdown(): Promise<
    AgentLivenessBreakdownDto & { refreshedAt: Date | null }
  > {
    try {
      const rows = await this.db.select().from(mvAgentLivenessBreakdown);
      const row = rows[0];
      return {
        refreshedAt: row?.refreshedAt ?? null,
        earning: row?.earning ?? 0,
        reachable: row?.reachable ?? 0,
        registeredOnly: row?.registeredOnly ?? 0,
        inert: row?.inert ?? 0,
        total: row?.total ?? 0,
      };
    } catch {
      return {
        refreshedAt: null,
        earning: 0,
        reachable: 0,
        registeredOnly: 0,
        inert: 0,
        total: 0,
      };
    }
  }

  /** Cached operator concentration, zeroed until refreshed. */
  private async operatorConcentration(): Promise<
    OperatorConcentrationDto & { refreshedAt: Date | null }
  > {
    try {
      const rows = await this.db.select().from(mvOperatorStats);
      const row = rows[0];
      return {
        refreshedAt: row?.refreshedAt ?? null,
        uniqueOperators: row?.uniqueOperators ?? 0,
        largestCluster: row?.largestCluster ?? 0,
        multiAgentOperators: row?.multiAgentOperators ?? 0,
        agentsInTop10Clusters: row?.agentsInTop10Clusters ?? 0,
        clusteredAgents: row?.clusteredAgents ?? 0,
      };
    } catch {
      return {
        refreshedAt: null,
        uniqueOperators: 0,
        largestCluster: 0,
        multiAgentOperators: 0,
        agentsInTop10Clusters: 0,
        clusteredAgents: 0,
      };
    }
  }

  async stats(): Promise<StatsDto> {
    // Cached read (stats-cache spec) — the live v_stats stays the audit path.
    let rows: (typeof mvStats.$inferSelect)[] = [];
    try {
      rows = await this.db.select().from(mvStats);
    } catch {
      // Cache absent (fresh DB before the first refresh) — zero shapes below.
    }
    const row = rows[0];
    const agents = await this.agentCounts();
    const { refreshedAt: livenessStamp, ...agentLiveness } =
      await this.livenessBreakdown();
    const { refreshedAt: operatorStamp, ...operatorConcentration } =
      await this.operatorConcentration();

    const indexed = row?.indexedSettlements ?? 0;
    const decoded = row?.decoded ?? 0;
    const decodedPct =
      indexed === 0 ? 0 : Math.round((decoded / indexed) * 10000) / 100;

    // Staleness provenance: the freshest of ALL caches feeding this payload.
    const stamps = [
      row?.refreshedAt,
      agents.refreshedAt,
      livenessStamp,
      operatorStamp,
    ].filter((d): d is Date => d instanceof Date);
    const refreshedAt =
      stamps.length === 0
        ? null
        : new Date(Math.max(...stamps.map((d) => d.getTime()))).toISOString();

    return {
      refreshedAt,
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
    let rows: (typeof mvCommerceBreakdown.$inferSelect)[] = [];
    try {
      rows = await this.db.select().from(mvCommerceBreakdown);
    } catch {
      // Cache absent — empty breakdown, surfaces render calibrating.
    }
    return rows.map((r) => ({
      commerceClass: r.commerceClass ?? "unknown",
      payments: r.payments ?? 0,
      volumeUsd: atomicToUsd(r.volume ?? "0"),
    }));
  }
}
