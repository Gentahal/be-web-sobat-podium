import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../common/user.serializer.js';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  /** US-02: Dashboard Overview milik user yang login */
  @Can.Anyone()
  @Get()
  getDashboard(@CurrentUser() user: AuthUser) {
    return this.dashboardService.getOverview(user);
  }
}
