import { Module } from "@nestjs/common";

import { AgentsController } from "./agents/agents.controller";
import { AgentsService } from "./agents/agents.service";
import { DbModule } from "./db/db.module";
import { FeedController } from "./feed/feed.controller";
import { FeedService } from "./feed/feed.service";
import { HealthController } from "./health/health.controller";
import { StatsController } from "./stats/stats.controller";
import { StatsService } from "./stats/stats.service";

@Module({
  imports: [DbModule],
  controllers: [
    HealthController,
    StatsController,
    AgentsController,
    FeedController,
  ],
  providers: [StatsService, AgentsService, FeedService],
})
export class AppModule {}
