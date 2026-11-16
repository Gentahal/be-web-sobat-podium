import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  async getDashboardByQuery(
    @Query('userId', new ParseIntPipe({ optional: true })) userId?: number,
  ) {
    return this.dashboardService.getOverview(userId ?? 1);
  }

  @Get(':userId')
  async getDashboardByParam(@Param('userId', ParseIntPipe) userId: number) {
    return this.dashboardService.getOverview(userId);
  }
}

