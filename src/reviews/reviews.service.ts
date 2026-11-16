import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import type { CreatePeerReviewDto } from './reviews.schemas.js';

@Injectable()
export class ReviewsService {
  constructor(@InjectDrizzle() private readonly db: DrizzleDb) {}

  /**
   * US-07: Menyimpan penilaian Rapor Kolaborasi (Bintang 1-5 & ulasan teks)
   * dan memperbarui skor reputasi profil penerima.
   */
  async create(dto: CreatePeerReviewDto) {
    if (dto.reviewerId === dto.revieweeId) {
      throw new BadRequestException(
        'Tidak dapat memberikan penilaian Rapor Kolaborasi kepada diri sendiri',
      );
    }

    const [reviewee] = await this.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, dto.revieweeId))
      .limit(1);

    if (!reviewee) {
      throw new NotFoundException('Rekan tim yang dinilai tidak ditemukan');
    }

    const [created] = await this.db
      .insert(schema.peerReviews)
      .values({
        reviewerId: dto.reviewerId,
        revieweeId: dto.revieweeId,
        competitionId: dto.competitionId ?? null,
        roleInTeam: dto.roleInTeam ?? null,
        rating: dto.rating,
        comment: dto.comment,
      })
      .returning();

    // Hitung ulang skor reputasi rata-rata reviewee (US-07)
    const allReviews = await this.db
      .select({ rating: schema.peerReviews.rating })
      .from(schema.peerReviews)
      .where(eq(schema.peerReviews.revieweeId, dto.revieweeId));

    const avgRating =
      allReviews.reduce((sum, r) => sum + r.rating, 0) / allReviews.length;

    await this.db
      .update(schema.users)
      .set({
        reputationScore: avgRating.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(schema.users.id, dto.revieweeId));

    return {
      message: 'Rapor Kolaborasi berhasil disimpan',
      review: created,
      newReputationScore: Number(avgRating.toFixed(2)),
    };
  }

  /**
   * US-07: Menampilkan daftar Rapor Kolaborasi yang diterima user beserta statistik bintang 1-5
   */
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

    const breakdown: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of reviews) {
      if (breakdown[r.rating] !== undefined) {
        breakdown[r.rating] += 1;
      }
    }

    const avg =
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
        averageRating: avg,
        ratingBreakdown: breakdown,
      },
      reviews,
    };
  }

  /**
   * US-07: Daftar rekan setim (dari undangan kolaborasi yang berstatus 'accepted')
   * untuk mengisi dropdown Form Peer Review pasca-lomba.
   */
  async findTeammatesForReview(userId: number) {
    const senderUser = alias(schema.users, 'sender_user');
    const receiverUser = alias(schema.users, 'receiver_user');

    const rows = await this.db
      .select({
        invitationId: schema.invitations.id,
        senderId: schema.invitations.senderId,
        receiverId: schema.invitations.receiverId,
        role: schema.invitations.role,
        respondedAt: schema.invitations.respondedAt,
        sender: {
          id: senderUser.id,
          name: senderUser.name,
          faculty: senderUser.faculty,
          roleTitle: senderUser.roleTitle,
          avatarUrl: senderUser.avatarUrl,
        },
        receiver: {
          id: receiverUser.id,
          name: receiverUser.name,
          faculty: receiverUser.faculty,
          roleTitle: receiverUser.roleTitle,
          avatarUrl: receiverUser.avatarUrl,
        },
        competition: {
          id: schema.competitions.id,
          title: schema.competitions.title,
          category: schema.competitions.category,
        },
      })
      .from(schema.invitations)
      .innerJoin(senderUser, eq(schema.invitations.senderId, senderUser.id))
      .innerJoin(
        receiverUser,
        eq(schema.invitations.receiverId, receiverUser.id),
      )
      .innerJoin(
        schema.competitions,
        eq(schema.invitations.competitionId, schema.competitions.id),
      )
      .where(
        and(
          eq(schema.invitations.status, 'accepted'),
          or(
            eq(schema.invitations.senderId, userId),
            eq(schema.invitations.receiverId, userId),
          ),
        ),
      )
      .orderBy(desc(schema.invitations.respondedAt));

    return rows.map((row) => {
      const teammate = row.senderId === userId ? row.receiver : row.sender;
      return {
        invitationId: row.invitationId,
        teammate,
        roleInTeam: row.role,
        competition: row.competition,
        collaboratedSince: row.respondedAt,
      };
    });
  }
}
