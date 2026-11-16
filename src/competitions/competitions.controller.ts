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
import {
  createCompetitionSchema,
  saveCompetitionSchema,
  updateCompetitionSchema,
  type CreateCompetitionDto,
  type SaveCompetitionDto,
  type UpdateCompetitionDto,
} from './competitions.schemas.js';
import { CompetitionsService } from './competitions.service.js';

@Controller(['lomba', 'competitions'])
export class CompetitionsController {
  constructor(private readonly competitionsService: CompetitionsService) {}

  /**
   * US-03 & FR-3: Aggregator Feed (/api/lomba & /api/competitions)
   * Diurutkan berdasarkan deadline terdekat + Quick Filter Chips (category) + Countdown Urgency (< 3 hari)
   */
  @Get()
  async findAll(
    @Query('category') category?: string,
    @Query('level') level?: string,
    @Query('search') search?: string,
    @Query('urgentOnly') urgentOnly?: string,
  ) {
    return this.competitionsService.findAll({
      category,
      level,
      search,
      urgentOnly: urgentOnly === 'true',
    });
  }

  /**
   * US-03: Daftar Kategori Lomba untuk Quick Filter Chips di Halaman Aggregator
   */
  @Get('categories')
  async getCategories() {
    return this.competitionsService.getCategoriesSummary();
  }

  /**
   * US-02: Daftar Lomba Tersimpan milik User
   */
  @Get('saved/:userId')
  async findSaved(@Param('userId', ParseIntPipe) userId: number) {
    return this.competitionsService.findSavedByUser(userId);
  }

  /**
   * US-03: Halaman Detail Lomba (/api/lomba/:id)
   */
  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return this.competitionsService.findOne(id);
  }

  /**
   * Halaman Detail Lomba - CTA "Cari Rekan" (/api/lomba/:id/recommendations)
   * Menampilkan rekomendasi rekan tim yang cocok dengan requiredSkills lomba
   */
  @Get(':id/recommendations')
  async getRecommendations(
    @Param('id', ParseIntPipe) id: number,
    @Query('excludeUserId', new ParseIntPipe({ optional: true }))
    excludeUserId?: number,
  ) {
    return this.competitionsService.findRecommendedPartnersForCompetition(
      id,
      excludeUserId,
    );
  }

  @Post()
  async create(
    @Body({ schema: createCompetitionSchema }) dto: CreateCompetitionDto,
  ) {
    return this.competitionsService.create(dto);
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: updateCompetitionSchema }) dto: UpdateCompetitionDto,
  ) {
    return this.competitionsService.update(id, dto);
  }

  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    return this.competitionsService.remove(id);
  }

  @Post(':id/save')
  async saveCompetition(
    @Param('id', ParseIntPipe) competitionId: number,
    @Body({ schema: saveCompetitionSchema }) dto: SaveCompetitionDto,
  ) {
    return this.competitionsService.saveCompetition(dto.userId, competitionId);
  }

  @Delete(':id/save/:userId')
  async unsaveCompetition(
    @Param('id', ParseIntPipe) competitionId: number,
    @Param('userId', ParseIntPipe) userId: number,
  ) {
    return this.competitionsService.unsaveCompetition(userId, competitionId);
  }
}
