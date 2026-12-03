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
import type { AuthUser } from '../common/user.serializer.js';
import {
  matchmakingQuerySchema,
  toggleAvailabilitySchema,
  updatePortfolioSchema,
  updateProfileSchema,
  updateSkillsSchema,
  type MatchmakingQuery,
  type ToggleAvailabilityDto,
  type UpdatePortfolioDto,
  type UpdateProfileDto,
  type UpdateSkillsDto,
} from './users.schemas.js';
import { UsersService } from './users.service.js';

@Controller()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /** US-05: Direktori Matchmaking (search + filter dropdown) */
  @Can.Anyone()
  @Get(['matchmaking', 'users'])
  findAll(
    @Query({ schema: matchmakingQuerySchema }) query: MatchmakingQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.findAllForMatchmaking(query, user);
  }

  /** US-05: Opsi dropdown filter Matchmaking */
  @Can.Anyone()
  @Get(['matchmaking/filters', 'users/filters'])
  getFilterOptions() {
    return this.usersService.getMatchmakingFilterOptions();
  }

  /** US-04: Profil milik sendiri */
  @Can.Anyone()
  @Get(['profil/me', 'users/me'])
  findMe(@CurrentUser() user: AuthUser) {
    return this.usersService.findProfile(user.id, user);
  }

  /** US-04: Edit profil sendiri */
  @Can.Anyone()
  @Patch(['profil/me', 'users/me'])
  updateMe(
    @Body({ schema: updateProfileSchema }) dto: UpdateProfileDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.updateProfile(user, dto);
  }

  /** US-04: Kelola Skill Tags */
  @Can.Anyone()
  @Put(['profil/me/skills', 'users/me/skills'])
  updateSkills(
    @Body({ schema: updateSkillsSchema }) dto: UpdateSkillsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.updateSkills(user, dto.skills);
  }

  /** US-04 & NFR Visual Validation: Kelola link portofolio */
  @Can.Anyone()
  @Put(['profil/me/portfolio', 'users/me/portfolio'])
  updatePortfolio(
    @Body({ schema: updatePortfolioSchema }) dto: UpdatePortfolioDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.updatePortfolio(user, dto);
  }

  /** FR-4: Toggle "Open to Collaborate" */
  @Can.Anyone()
  @Patch(['profil/me/availability', 'users/me/availability'])
  toggleAvailability(
    @Body({ schema: toggleAvailabilitySchema }) dto: ToggleAvailabilityDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.setAvailability(user, dto.openToCollaborate);
  }

  /** US-04 & US-07: Profil publik mahasiswa */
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
