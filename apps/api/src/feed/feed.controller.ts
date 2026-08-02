import { Controller, Get, Query } from "@nestjs/common";
import {
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";

import { FeedDto } from "./feed.dto";
import { FeedService } from "./feed.service";

@ApiTags("feed")
@Controller("feed")
export class FeedController {
  constructor(private readonly feed: FeedService) {}

  @Get()
  @ApiOperation({ summary: "Narrated observation feed (newest first)" })
  @ApiQuery({ name: "limit", required: false, example: 50 })
  @ApiQuery({ name: "offset", required: false, example: 0 })
  @ApiQuery({
    name: "kind",
    required: false,
    enum: ["registration", "newcomer", "earnings", "anomaly"],
  })
  @ApiOkResponse({ type: FeedDto })
  list(
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
    @Query("kind") kind?: string,
  ): Promise<FeedDto> {
    return this.feed.list({
      limit: limit === undefined ? undefined : Number(limit),
      offset: offset === undefined ? undefined : Number(offset),
      kind,
    });
  }
}
