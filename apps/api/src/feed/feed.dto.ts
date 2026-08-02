import { ApiProperty } from "@nestjs/swagger";

export class FeedItemDto {
  @ApiProperty({
    description: "Observation kind (also the ?kind= filter value)",
    example: "newcomer",
    enum: ["registration", "newcomer", "earnings", "anomaly"],
  })
  kind!: string;

  @ApiProperty({
    description: "Timeline severity / node colour",
    example: "pos",
    enum: ["hi", "pos", "note"],
  })
  severity!: string;

  @ApiProperty({ example: "ClawNews breaks into the earners" })
  title!: string;

  @ApiProperty({
    description: "Plain-English narrative",
    example: "ClawNews has cleared $128.45 across 41 x402 settlements…",
  })
  body!: string;

  @ApiProperty({
    description: "The event's real time (ISO 8601)",
    example: "2026-08-02T03:14:00.000Z",
  })
  occurredAt!: string;

  @ApiProperty({
    description: "Related entity identifiers (agent id, settlement id, …)",
    type: Object,
    example: { agentId: "1", earningUsd: "$128.45", settlements: 41 },
  })
  refs!: Record<string, unknown>;
}

export class FeedDto {
  @ApiProperty({ type: FeedItemDto, isArray: true })
  items!: FeedItemDto[];

  @ApiProperty({ description: "Applied limit", example: 50 })
  limit!: number;

  @ApiProperty({ description: "Applied offset", example: 0 })
  offset!: number;

  @ApiProperty({
    description: "Applied kind filter, if any",
    nullable: true,
    example: null,
  })
  kind!: string | null;
}
