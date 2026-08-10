import { ApiProperty } from "@nestjs/swagger";

// Raw superset diagnostics — kept available but visually/verbally distinct from
// the classified x402 figures (proposal: credibility rule).
export class StatsDiagnosticsDto {
  @ApiProperty({
    description: "Total indexed settlements (raw superset)",
    example: 1514,
  })
  indexedSettlements!: number;

  @ApiProperty({
    description: "Percent of settlements decoded from calldata",
    example: 95.64,
  })
  decodedPct!: number;

  @ApiProperty({ description: "Distinct transaction senders", example: 36 })
  uniqueSenders!: number;
}

// Per-tier agent counts (agent-liveness spec: "Liveness breakdown aggregate").
// Counts only — surfaces compute percentages at render time.
export class AgentLivenessBreakdownDto {
  @ApiProperty({
    description: "Agents with attributed x402 activity",
    example: 12,
  })
  earning!: number;

  @ApiProperty({
    description: "Latest probe resolved a registration file",
    example: 30,
  })
  reachable!: number;

  @ApiProperty({ description: "Has an agentURI, not yet probed", example: 50 })
  registeredOnly!: number;

  @ApiProperty({ description: "No URI, or latest probe failed", example: 36 })
  inert!: number;

  @ApiProperty({ description: "All indexed agents", example: 128 })
  total!: number;
}

// Operator concentration counts (operator-clustering spec) — percentages are
// computed at render time.
export class OperatorConcentrationDto {
  @ApiProperty({ description: "Distinct operator clusters", example: 394 })
  uniqueOperators!: number;

  @ApiProperty({ description: "Agents in the largest cluster", example: 779 })
  largestCluster!: number;

  @ApiProperty({
    description: "Operators controlling ≥ 2 agents",
    example: 120,
  })
  multiAgentOperators!: number;

  @ApiProperty({
    description: "Agents held by the ten largest clusters",
    example: 5140,
  })
  agentsInTop10Clusters!: number;

  @ApiProperty({
    description: "Agents with a cluster assignment",
    example: 10000,
  })
  clusteredAgents!: number;
}

export class StatsDto {
  @ApiProperty({
    description:
      "When the headline caches were last refreshed (ISO; null before first refresh)",
    nullable: true,
    example: "2026-08-10T07:30:00.000Z",
  })
  refreshedAt!: string | null;

  @ApiProperty({
    description: "Settlements classified x402 (facilitator-sent)",
    example: 1496,
  })
  x402Payments!: number;

  @ApiProperty({
    description: "x402 volume in USDC (decimal string)",
    example: "61.508792",
  })
  x402VolumeUsd!: string;

  @ApiProperty({ description: "Distinct x402 buyers", example: 60 })
  uniqueBuyers!: number;

  @ApiProperty({ description: "Distinct x402 sellers", example: 34 })
  uniqueSellers!: number;

  @ApiProperty({
    description: "Distinct facilitators settling x402",
    example: 6,
  })
  uniqueFacilitators!: number;

  @ApiProperty({
    description: "x402 payments classified as real commerce",
    example: 1200,
  })
  realCommercePayments!: number;

  @ApiProperty({
    description: "Real-commerce volume in USDC (decimal string)",
    example: "40.123456",
  })
  realCommerceVolumeUsd!: string;

  @ApiProperty({ description: "Registered ERC-8004 agents", example: 128 })
  agentsRegistered!: number;

  @ApiProperty({ description: "Agents linked to x402 activity", example: 47 })
  agentsX402Linked!: number;

  @ApiProperty({ type: AgentLivenessBreakdownDto })
  agentLiveness!: AgentLivenessBreakdownDto;

  @ApiProperty({ type: OperatorConcentrationDto })
  operatorConcentration!: OperatorConcentrationDto;

  @ApiProperty({ type: StatsDiagnosticsDto })
  diagnostics!: StatsDiagnosticsDto;
}

export class CommerceBreakdownItemDto {
  @ApiProperty({
    description: "Commerce class",
    example: "real",
    enum: ["real", "speculation", "wash", "unknown"],
  })
  commerceClass!: string;

  @ApiProperty({ description: "x402 payments in this class", example: 1200 })
  payments!: number;

  @ApiProperty({
    description: "Volume in USDC (decimal string)",
    example: "40.123456",
  })
  volumeUsd!: string;
}
