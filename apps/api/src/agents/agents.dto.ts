import { ApiProperty } from "@nestjs/swagger";

export class AgentListItemDto {
  @ApiProperty({ description: "ERC-8004 agent id", example: "1" })
  agentId!: string;

  @ApiProperty({
    description: "Agent name (from registration)",
    nullable: true,
    example: "ClawNews",
  })
  name!: string | null;

  @ApiProperty({
    description: "Current agentWallet",
    nullable: true,
    example: "0x89e9…5029",
  })
  agentWallet!: string | null;

  @ApiProperty({
    description: "Active flag (from registration)",
    nullable: true,
    example: true,
  })
  active!: boolean | null;

  @ApiProperty({
    description: "x402 settlements attributed as earnings",
    example: 3,
  })
  earningCount!: number;

  @ApiProperty({
    description: "x402 earnings in USDC (decimal string)",
    example: "12.500000",
  })
  earningVolumeUsd!: string;
}

export class AgentListDto {
  @ApiProperty({ type: AgentListItemDto, isArray: true })
  agents!: AgentListItemDto[];

  @ApiProperty({ description: "Applied limit", example: 50 })
  limit!: number;

  @ApiProperty({ description: "Applied offset", example: 0 })
  offset!: number;

  @ApiProperty({
    description: "Sort key applied",
    example: "earnings",
    enum: ["earnings", "recent"],
  })
  sort!: string;
}

export class AgentRegistrationDto {
  @ApiProperty({ nullable: true }) name!: string | null;
  @ApiProperty({ nullable: true }) description!: string | null;
  @ApiProperty({ nullable: true }) image!: string | null;
  @ApiProperty({
    description: "services[] from the registration file",
    nullable: true,
    type: Object,
    isArray: true,
  })
  services!: unknown[] | null;
  @ApiProperty({ nullable: true }) x402Support!: boolean | null;
  @ApiProperty({ nullable: true }) active!: boolean | null;
}

export class AgentActivityDto {
  @ApiProperty({ example: 3 }) earningCount!: number;
  @ApiProperty({ example: "12.500000" }) earningVolumeUsd!: string;
  @ApiProperty({ example: 1 }) spendCount!: number;
  @ApiProperty({ example: "2.000000" }) spendVolumeUsd!: string;
}

export class RecentSettlementDto {
  @ApiProperty({ example: "eip155:8453:0xabc…:5" }) settlementId!: string;
  @ApiProperty({ example: "earning", enum: ["earning", "spend"] })
  role!: string;
  @ApiProperty({
    description: "USDC amount (decimal string)",
    example: "0.012493",
  })
  amountUsd!: string;
  @ApiProperty({ description: "Unix seconds (string)", example: "1783801947" })
  blockTimestamp!: string;
}

export class AgentProfileDto {
  @ApiProperty({ example: "1" }) agentId!: string;
  @ApiProperty({ example: "eip155:8453" }) chainId!: string;
  @ApiProperty() registryAddress!: string;
  @ApiProperty() owner!: string;
  @ApiProperty({ nullable: true }) agentUri!: string | null;
  @ApiProperty({ nullable: true }) agentWallet!: string | null;

  @ApiProperty({ type: AgentRegistrationDto })
  registration!: AgentRegistrationDto;

  @ApiProperty({ type: AgentActivityDto })
  activity!: AgentActivityDto;

  @ApiProperty({ type: RecentSettlementDto, isArray: true })
  recentSettlements!: RecentSettlementDto[];
}
