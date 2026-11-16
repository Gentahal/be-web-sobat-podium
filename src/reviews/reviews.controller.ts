import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import {
  createPeerReviewSchema,
  type CreatePeerReviewDto,
} from './reviews.schemas.js';
import { ReviewsService } from './reviews.service.js';

@Controller(['reviews', 'rapor-kolaborasi'])
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  /**
   * US-07: Kirim Rapor Kolaborasi (Bintang 1-5 & ulasan teks)
   */
  @Post()
  async create(
    @Body({ schema: createPeerReviewSchema }) dto: CreatePeerReviewDto,
  ) {
    return this.reviewsService.create(dto);
  }

  /**
   * US-07: Lihat semua Rapor Kolaborasi milik seorang user
   */
  @Get('user/:userId')
  async findByUser(@Param('userId', ParseIntPipe) userId: number) {
    return this.reviewsService.findByUser(userId);
  }

  /**
   * US-07: Daftar rekan setim (dari kolaborasi accepted) yang bisa dinilai oleh user
   */
  @Get('teammates/:userId')
  async findTeammates(@Param('userId', ParseIntPipe) userId: number) {
    return this.reviewsService.findTeammatesForReview(userId);
  }
}
