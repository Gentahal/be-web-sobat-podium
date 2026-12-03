import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../common/user.serializer.js';
import { CompetitionPolicy } from './competition.policy.js';
import {
  createCompetitionSchema,
  listCompetitionsQuerySchema,
  recommendationsQuerySchema,
  updateCompetitionSchema,
  type CreateCompetitionDto,
  type ListCompetitionsQuery,
  type RecommendationsQuery,
  type UpdateCompetitionDto,
} from './competitions.schemas.js';
import { CompetitionsService } from './competitions.service.js';

@Controller(['lomba', 'competitions'])
export class CompetitionsController {
  constructor(private readonly competitionsService: CompetitionsService) {}

  /**
   * US-03 & FR-3: Aggregator Feed. Boleh diakses tanpa login; bila login,
   * setiap item membawa `isSaved`.
   */
  @Authenticate({ optional: true })
  @Can.Anyone()
  @Get()
  findAll(
    @Query({ schema: listCompetitionsQuerySchema })
    query: ListCompetitionsQuery,
    @CurrentUser() user: AuthUser | null,
  ) {
    return this.competitionsService.findAll(query, user);
  }

  /** US-03: Quick Filter Chips */
  @Authenticate({ optional: true })
  @Can.Anyone()
  @Get('categories')
  getCategories() {
    return this.competitionsService.getCategoriesSummary();
  }

  /** US-02: Lomba tersimpan milik user yang login */
  @Can.Anyone()
  @Get('saved')
  findSaved(@CurrentUser() user: AuthUser) {
    return this.competitionsService.findSavedByUser(user.id);
  }

  /** US-03: Detail Lomba */
  @Authenticate({ optional: true })
  @Can.Anyone()
  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser | null,
  ) {
    return this.competitionsService.findOne(id, user);
  }

  /** Detail Lomba - CTA "Cari Rekan" */
  @Can.Anyone()
  @Get(':id/recommendations')
  getRecommendations(
    @Param('id', ParseIntPipe) id: number,
    @Query({ schema: recommendationsQuerySchema }) query: RecommendationsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.competitionsService.findRecommendedPartners(id, user, query);
  }

  /** Pengurus Organisasi/BEM: publikasikan lomba baru */
  @Can(CompetitionPolicy, 'create')
  @Post()
  create(
    @Body({ schema: createCompetitionSchema }) dto: CreateCompetitionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.competitionsService.create(dto, user);
  }

  /** Pengurus Organisasi/BEM: ubah lomba milik sendiri */
  @Can(CompetitionPolicy, 'create')
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: updateCompetitionSchema }) dto: UpdateCompetitionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.competitionsService.update(id, dto, user);
  }

  /** Pengurus Organisasi/BEM: hapus lomba milik sendiri */
  @Can(CompetitionPolicy, 'create')
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.competitionsService.remove(id, user);
  }

  /** US-02: Simpan lomba */
  @Can.Anyone()
  @Post(':id/save')
  save(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.competitionsService.saveCompetition(user.id, id);
  }

  /** US-02: Hapus lomba dari daftar tersimpan */
  @Can.Anyone()
  @Delete(':id/save')
  unsave(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.competitionsService.unsaveCompetition(user.id, id);
  }
}
