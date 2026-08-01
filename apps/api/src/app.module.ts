import { Module } from "@nestjs/common";

import { AgentsController } from "./agents/agents.controller";
import { AgentsService } from "./agents/agents.service";
import { DbModule } from "./db/db.module";
import { HealthController } from "./health/health.controller";
import { StatsController } from "./stats/stats.controller";
import { StatsService } from "./stats/stats.service";

@Module({
  imports: [DbModule],
  controllers: [HealthController, StatsController, AgentsController],
  providers: [StatsService, AgentsService],
})
export class AppModule {}
