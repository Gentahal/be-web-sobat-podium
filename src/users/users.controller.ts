import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Put,
  Query,
} from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../common/user.serializer.js';
import {
  changePasswordSchema,
  matchmakingQuerySchema,
  toggleAvailabilitySchema,
  updatePortfolioSchema,
  updateProfileSchema,
  updateSkillsSchema,
  type ChangePasswordDto,
  type MatchmakingQuery,
  type ToggleAvailabilityDto,
  type UpdatePortfolioDto,
  type UpdateProfileDto,
  type UpdateSkillsDto,
} from './users.schemas.js';
import { UsersService } from './users.service.js';

const PASSWORD_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

@Controller()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Can.Anyone()
  @Get(['matchmaking', 'users'])
  findAll(
    @Query({ schema: matchmakingQuerySchema }) query: MatchmakingQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.findAllForMatchmaking(query, user);
  }

  @Can.Anyone()
  @Get(['matchmaking/filters', 'users/filters'])
  getFilterOptions() {
    return this.usersService.getMatchmakingFilterOptions();
  }

  @Can.Anyone()
  @Get(['profil/me', 'users/me'])
  findMe(@CurrentUser() user: AuthUser) {
    return this.usersService.findProfile(user.id, user);
  }

  @Can.Anyone()
  @Patch(['profil/me', 'users/me'])
  updateMe(
    @Body({ schema: updateProfileSchema }) dto: UpdateProfileDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.updateProfile(user, dto);
  }

  @Can.Anyone()
  @Put(['profil/me/skills', 'users/me/skills'])
  updateSkills(
    @Body({ schema: updateSkillsSchema }) dto: UpdateSkillsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.updateSkills(user, dto.skills);
  }

  @Can.Anyone()
  @Put(['profil/me/portfolio', 'users/me/portfolio'])
  updatePortfolio(
    @Body({ schema: updatePortfolioSchema }) dto: UpdatePortfolioDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.updatePortfolio(user, dto);
  }

  @Can.Anyone()
  @Patch(['profil/me/availability', 'users/me/availability'])
  toggleAvailability(
    @Body({ schema: toggleAvailabilitySchema }) dto: ToggleAvailabilityDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.setAvailability(user, dto.openToCollaborate);
  }

  @Can.Anyone()
  @Throttle(PASSWORD_THROTTLE)
  @Patch(['profil/me/password', 'users/me/password'])
  changePassword(
    @Body({ schema: changePasswordSchema }) dto: ChangePasswordDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.changePassword(user, dto);
  }

  @Authenticate({ optional: true })
  @Can.Anyone()
  @Get(['profil/:id', 'users/:id'])
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser | null,
  ) {
    return this.usersService.findProfile(id, user);
  }
}