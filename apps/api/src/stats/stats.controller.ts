import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";

import { CommerceBreakdownItemDto, StatsDto } from "./stats.dto";
import { StatsService } from "./stats.service";

@ApiTags("stats")
@Controller("stats")
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get()
  @ApiOperation({ summary: "Classified x402 stats (with raw diagnostics)" })
  @ApiOkResponse({ type: StatsDto })
  stats(): Promise<StatsDto> {
    return this.statsService.stats();
  }

  @Get("commerce")
  @ApiOperation({ summary: "x402 payment counts and volume by commerce class" })
  @ApiOkResponse({ type: CommerceBreakdownItemDto, isArray: true })
  commerce(): Promise<CommerceBreakdownItemDto[]> {
    return this.statsService.commerceBreakdown();
  }
}
