import { Inject, Injectable } from "@nestjs/common";
import { desc, eq } from "drizzle-orm";

import { DB, type Db } from "../db/db.module";
import { vFeed } from "../db/schema";
import type { FeedDto, FeedItemDto } from "./feed.dto";

export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 100;

// Valid ?kind= filter values (feed spec). An unknown kind simply matches nothing.
export const FEED_KINDS = [
  "registration",
  "newcomer",
  "earnings",
  "anomaly",
] as const;

@Injectable()
export class FeedService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async list(opts: {
    limit?: number;
    offset?: number;
    kind?: string;
  }): Promise<FeedDto> {
    const limit = Math.min(Math.max(opts.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    const offset = Math.max(opts.offset ?? 0, 0);
    const kind = opts.kind && opts.kind.length > 0 ? opts.kind : null;

    // Missing view (fresh DB before worker migrations) is an empty feed, not a
    // 500 — the view is guarded on the observations table existing.
    let rows: (typeof vFeed.$inferSelect)[];
    try {
      const base = this.db.select().from(vFeed);
      const filtered = kind ? base.where(eq(vFeed.kind, kind)) : base;
      rows = await filtered
        .orderBy(desc(vFeed.occurredAt))
        .limit(limit)
        .offset(offset);
    } catch {
      rows = [];
    }

    return {
      items: rows.map((r): FeedItemDto => ({
        kind: r.kind ?? "",
        severity: r.severity ?? "note",
        title: r.title ?? "",
        body: r.body ?? "",
        occurredAt:
          r.occurredAt instanceof Date
            ? r.occurredAt.toISOString()
            : String(r.occurredAt ?? ""),
        refs:
          r.refs && typeof r.refs === "object"
            ? (r.refs as Record<string, unknown>)
            : {},
      })),
      limit,
      offset,
      kind,
    };
  }
}
