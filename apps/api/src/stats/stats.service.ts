import { Inject, Injectable } from "@nestjs/common";

import { DB, type Db } from "../db/db.module";
import { vCommerceBreakdown, vStats } from "../db/schema";
import type { CommerceBreakdownItemDto, StatsDto } from "./stats.dto";

const USDC_DECIMALS = 6;

/** Format USDC atomic units (numeric string) as a decimal USDC string — BigInt
 *  math only, never a JS number (volumes can exceed Number.MAX_SAFE_INTEGER). */
export function atomicToUsd(atomic: string | null): string {
  const n = BigInt(atomic ?? "0");
  const neg = n < 0n;
  const digits = (neg ? -n : n).toString().padStart(USDC_DECIMALS + 1, "0");
  const whole = digits.slice(0, -USDC_DECIMALS);
  const frac = digits.slice(-USDC_DECIMALS);
  return `${neg ? "-" : ""}${whole}.${frac}`;
}

@Injectable()
export class StatsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async stats(): Promise<StatsDto> {
    const rows = await this.db.select().from(vStats);
    const row = rows[0];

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
