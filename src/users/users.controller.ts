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
import {
  toggleAvailabilitySchema,
  updatePortfolioSchema,
  updateProfileSchema,
  updateSkillsSchema,
  type ToggleAvailabilityDto,
  type UpdatePortfolioDto,
  type UpdateProfileDto,
  type UpdateSkillsDto,
} from './users.schemas.js';
import { UsersService } from './users.service.js';

@Controller()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * US-05: Halaman Matchmaking (/api/matchmaking & /api/users)
   * Filter mahasiswa berdasarkan skill, fakultas, role (Hustler/Hacker/Hipster), keyword, atau status Open to Collaborate
   */
  @Get(['matchmaking', 'users'])
  async findAll(
    @Query('skill') skill?: string,
    @Query('faculty') faculty?: string,
    @Query('role') role?: string,
    @Query('search') search?: string,
    @Query('openOnly') openOnly?: string,
  ) {
    return this.usersService.findAllForMatchmaking({
      skill,
      faculty,
      role,
      search,
      openOnly: openOnly === 'true',
    });
  }

  /**
   * US-05: Opsi Dropdown Filter untuk Halaman Matchmaking (Fakultas, Skill Tags, & Role)
   */
  @Get(['matchmaking/filters', 'users/filters'])
  async getFilterOptions() {
    return this.usersService.getMatchmakingFilterOptions();
  }

  /**
   * US-04 & US-07: Halaman Profil Publik (/api/profil/:id & /api/users/:id)
   * Menampilkan Skill Tags, Portfolio Links, Availability Toggle, & Rapor Kolaborasi
   */
  @Get(['profil/:id', 'users/:id'])
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.findPublicProfile(id);
  }

  /**
   * US-04: Edit Profil lengkap
   */
  @Patch(['profil/:id', 'users/:id'])
  async updateProfile(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: updateProfileSchema }) dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(id, dto);
  }

  /**
   * US-04: Kelola Skill Tags (Pills Navajo White) pada Profil
   */
  @Put(['profil/:id/skills', 'users/:id/skills'])
  async updateSkills(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: updateSkillsSchema }) dto: UpdateSkillsDto,
  ) {
    return this.usersService.updateSkills(id, dto);
  }

  /**
   * US-04 & NFR Visual Validation: Kelola Link Portofolio (GitHub, Behance, LinkedIn, Website)
   */
  @Put(['profil/:id/portfolio', 'users/:id/portfolio'])
  async updatePortfolio(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: updatePortfolioSchema }) dto: UpdatePortfolioDto,
  ) {
    return this.usersService.updatePortfolio(id, dto);
  }

  /**
   * FR-4: Toggle indikator "Open to Collaborate" (Green Light)
   */
  @Patch(['profil/:id/availability', 'users/:id/availability'])
  async toggleAvailability(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: toggleAvailabilitySchema }) dto: ToggleAvailabilityDto,
  ) {
    return this.usersService.setAvailability(id, dto.openToCollaborate);
  }
}
