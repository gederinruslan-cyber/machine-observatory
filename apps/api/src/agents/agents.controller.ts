import { Controller, Get, Param, Query } from "@nestjs/common";
import {
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";

import { AgentListDto, AgentProfileDto } from "./agents.dto";
import { AgentsService, type AgentSort } from "./agents.service";

@ApiTags("agents")
@Controller("agents")
export class AgentsController {
  constructor(private readonly agents: AgentsService) {}

  @Get()
  @ApiOperation({
    summary: "Paginated, sortable, tier-filterable list of agents",
  })
  @ApiQuery({ name: "limit", required: false, example: 50 })
  @ApiQuery({ name: "offset", required: false, example: 0 })
  @ApiQuery({ name: "sort", required: false, enum: ["earnings", "recent"] })
  @ApiQuery({
    name: "tier",
    required: false,
    enum: ["earning", "reachable", "registered-only", "inert"],
  })
  @ApiQuery({
    name: "operator",
    required: false,
    description:
      "Operator id (lowercased owner wallet) — returns that cluster's agents",
  })
  @ApiOkResponse({ type: AgentListDto })
  list(
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
    @Query("sort") sort?: string,
    @Query("tier") tier?: string,
    @Query("operator") operator?: string,
  ): Promise<AgentListDto> {
    return this.agents.list({
      limit: limit === undefined ? undefined : Number(limit),
      offset: offset === undefined ? undefined : Number(offset),
      sort: sort as AgentSort | undefined,
      tier,
      operator,
    });
  }

  @Get(":id")
  @ApiOperation({
    summary: "Canonical agent profile (identity + registration + x402)",
  })
  @ApiOkResponse({ type: AgentProfileDto })
  profile(@Param("id") id: string): Promise<AgentProfileDto> {
    return this.agents.profile(id);
  }
}
