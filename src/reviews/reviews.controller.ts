import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../common/user.serializer.js';
import {
  createPeerReviewSchema,
  type CreatePeerReviewDto,
} from './reviews.schemas.js';
import { ReviewsService } from './reviews.service.js';

@Controller(['reviews', 'rapor-kolaborasi'])
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  /** US-07: Kirim Rapor Kolaborasi (penilai = user yang login) */
  @Can.Anyone()
  @Post()
  create(
    @Body({ schema: createPeerReviewSchema }) dto: CreatePeerReviewDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reviewsService.create(user, dto);
  }

  /** US-07: Rekan setim yang bisa dinilai oleh user yang login */
  @Can.Anyone()
  @Get('teammates')
  findTeammates(@CurrentUser() user: AuthUser) {
    return this.reviewsService.findTeammatesForReview(user.id);
  }

  /** US-07: Rapor Kolaborasi publik milik seorang mahasiswa */
  @Authenticate({ optional: true })
  @Can.Anyone()
  @Get('user/:userId')
  findByUser(@Param('userId', ParseIntPipe) userId: number) {
    return this.reviewsService.findByUser(userId);
  }
}
