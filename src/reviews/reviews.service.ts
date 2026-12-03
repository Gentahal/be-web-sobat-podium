import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, avg, desc, eq, inArray } from 'drizzle-orm';
import { isUniqueViolation } from '../common/db-errors.js';
import { isExpired } from '../common/urgency.js';
import type { AuthUser } from '../common/user.serializer.js';
import { CollaborationsService } from '../collaborations/collaborations.service.js';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import type { CreatePeerReviewDto } from './reviews.schemas.js';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectDrizzle() private readonly db: DrizzleDb,
    private readonly collaborations: CollaborationsService,
  ) {}

  /**
   * US-07: Rapor Kolaborasi (Bintang 1-5 + ulasan teks).
   * Aturan anti free-rider & anti manipulasi:
   * - Hanya untuk rekan satu tim pada lomba tersebut
   * - Hanya pasca-lomba (deadline lomba sudah lewat)
   * - Satu penilaian per (penilai, yang dinilai, lomba)
   * Skor reputasi yang dinilai dihitung ulang dalam transaksi yang sama.
   */
  async create(reviewer: AuthUser, dto: CreatePeerReviewDto) {
    if (reviewer.id === dto.revieweeId) {
      throw new BadRequestException(
        'Tidak dapat memberikan penilaian Rapor Kolaborasi kepada diri sendiri',
      );
    }

    const [[reviewee], [competition]] = await Promise.all([
      this.db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.id, dto.revieweeId))
        .limit(1),
      this.db
        .select()
        .from(schema.competitions)
        .where(eq(schema.competitions.id, dto.competitionId))
        .limit(1),
    ]);
    if (!reviewee) {
      throw new NotFoundException('Rekan tim yang dinilai tidak ditemukan');
    }
    if (!competition) {
      throw new NotFoundException('Lomba tidak ditemukan');
    }
    if (!isExpired(competition.deadline)) {
      throw new BadRequestException(
        'Rapor Kolaborasi baru bisa diisi setelah lomba selesai (melewati deadline)',
      );
    }
    if (
      !(await this.collaborations.areTeammates(
        reviewer.id,
        dto.revieweeId,
        dto.competitionId,
      ))
    ) {
      throw new ForbiddenException(
        'Kamu hanya bisa menilai rekan yang satu tim denganmu pada lomba ini',
      );
    }

    try {
      return await this.db.transaction(async (tx) => {
        // Kunci baris user yang dinilai: penilaian bersamaan diproses berurutan
        // sehingga rata-rata reputasi selalu menghitung semua rapor
        await tx
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(eq(schema.users.id, dto.revieweeId))
          .for('update');

        const [created] = await tx
          .insert(schema.peerReviews)
          .values({
            reviewerId: reviewer.id,
            revieweeId: dto.revieweeId,
            competitionId: dto.competitionId,
            roleInTeam: dto.roleInTeam ?? null,
            rating: dto.rating,
            comment: dto.comment,
          })
          .returning();

        const [{ average }] = await tx
          .select({ average: avg(schema.peerReviews.rating) })
          .from(schema.peerReviews)
          .where(eq(schema.peerReviews.revieweeId, dto.revieweeId));
        const newScore = Number(Number(average ?? 0).toFixed(2));

        await tx
          .update(schema.users)
          .set({ reputationScore: newScore.toFixed(2), updatedAt: new Date() })
          .where(eq(schema.users.id, dto.revieweeId));

        return {
          message: 'Rapor Kolaborasi berhasil disimpan',
          review: created,
          newReputationScore: newScore,
        };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'Kamu sudah memberikan Rapor Kolaborasi untuk rekan ini pada lomba ini',
        );
      }
      throw error;
    }
  }

  /** US-07: Semua Rapor Kolaborasi yang diterima user + distribusi bintang */
  async findByUser(userId: number) {
    const reviews = await this.db
      .select({
        id: schema.peerReviews.id,
        rating: schema.peerReviews.rating,
        comment: schema.peerReviews.comment,
        roleInTeam: schema.peerReviews.roleInTeam,
        createdAt: schema.peerReviews.createdAt,
        reviewer: {
          id: schema.users.id,
          name: schema.users.name,
          faculty: schema.users.faculty,
          avatarUrl: schema.users.avatarUrl,
        },
        competition: {
          id: schema.competitions.id,
          title: schema.competitions.title,
        },
      })
      .from(schema.peerReviews)
      .innerJoin(
        schema.users,
        eq(schema.peerReviews.reviewerId, schema.users.id),
      )
      .leftJoin(
        schema.competitions,
        eq(schema.peerReviews.competitionId, schema.competitions.id),
      )
      .where(eq(schema.peerReviews.revieweeId, userId))
      .orderBy(desc(schema.peerReviews.createdAt));

    const breakdown: Record<'1' | '2' | '3' | '4' | '5', number> = {
      '5': 0,
      '4': 0,
      '3': 0,
      '2': 0,
      '1': 0,
    };
    for (const r of reviews) {
      const key = String(r.rating) as keyof typeof breakdown;
      if (key in breakdown) {
        breakdown[key] += 1;
      }
    }
    const average =
      reviews.length > 0
        ? Number(
            (
              reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
            ).toFixed(2),
          )
        : 0;

    return {
      summary: {
        totalReviews: reviews.length,
        averageRating: average,
        ratingBreakdown: breakdown,
      },
      reviews,
    };
  }

  /**
   * US-07: Rekan setim yang bisa dinilai user (Form Peer Review).
   * `canReview` true bila lomba sudah selesai dan belum pernah dinilai.
   */
  async findTeammatesForReview(userId: number) {
    const teams = await this.collaborations.findTeamsOfUser(userId);
    if (teams.length === 0) {
      return [];
    }
    const competitionIds = [...new Set(teams.map((t) => t.competitionId))];
    const teammateIds = [
      ...new Set(
        teams.flatMap((t) => t.memberIds).filter((id) => id !== userId),
      ),
    ];

    const [comps, users, given] = await Promise.all([
      this.db
        .select()
        .from(schema.competitions)
        .where(inArray(schema.competitions.id, competitionIds)),
      teammateIds.length
        ? this.db
            .select()
            .from(schema.users)
            .where(inArray(schema.users.id, teammateIds))
        : Promise.resolve([]),
      this.db
        .select({
          id: schema.peerReviews.id,
          revieweeId: schema.peerReviews.revieweeId,
          competitionId: schema.peerReviews.competitionId,
        })
        .from(schema.peerReviews)
        .where(
          and(
            eq(schema.peerReviews.reviewerId, userId),
            inArray(schema.peerReviews.competitionId, competitionIds),
          ),
        ),
    ]);
    const compById = new Map(comps.map((c) => [c.id, c]));
    const userById = new Map(users.map((u) => [u.id, u]));
    const now = Date.now();

    return teams.flatMap((team) => {
      const comp = compById.get(team.competitionId)!;
      const completed = isExpired(comp.deadline, now);
      return team.memberIds
        .filter((id) => id !== userId)
        .map((id) => {
          const u = userById.get(id)!;
          const existing = given.find(
            (g) => g.revieweeId === id && g.competitionId === comp.id,
          );
          return {
            teammate: {
              id: u.id,
              name: u.name,
              faculty: u.faculty,
              roleTitle: u.roleTitle,
              avatarUrl: u.avatarUrl,
            },
            roleInTeam:
              id === team.leaderId ? 'Ketua Tim' : (team.roles.get(id) ?? null),
            competition: {
              id: comp.id,
              title: comp.title,
              category: comp.category,
              deadline: comp.deadline,
              isCompleted: completed,
            },
            alreadyReviewed: Boolean(existing),
            reviewId: existing?.id ?? null,
            canReview: completed && !existing,
          };
        });
    });
  }
}
