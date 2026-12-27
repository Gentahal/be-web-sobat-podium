import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../common/user.serializer.js';
import {
  matchmakingQuerySchema,
  type MatchmakingQuery,
} from './matchmaking.schemas.js';
import { MatchmakingService } from './matchmaking.service.js';

@Controller()
export class MatchmakingController {
  constructor(private readonly matchmakingService: MatchmakingService) {}

  // GET /matchmaking (alias lama: /users)
  @Can.Anyone()
  @Get(['matchmaking', 'users'])
  findAll(
    @Query({ schema: matchmakingQuerySchema }) query: MatchmakingQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.matchmakingService.findAll(query, user);
  }

  // GET /matchmaking/filters (alias lama: /users/filters)
  @Can.Anyone()
  @Get(['matchmaking/filters', 'users/filters'])
  getFilterOptions() {
    return this.matchmakingService.getFilterOptions();
  }
}
