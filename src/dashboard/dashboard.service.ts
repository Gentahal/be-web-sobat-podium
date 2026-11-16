import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import { CompetitionsService } from '../competitions/competitions.service.js';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import { InvitationsService } from '../invitations/invitations.service.js';

@Injectable()
export class DashboardService {
  constructor(
    @InjectDrizzle() private readonly db: DrizzleDb,
    private readonly competitionsService: CompetitionsService,
    private readonly invitationsService: InvitationsService,
  ) {}

  /**
   * US-02 & FR-2: Halaman Dashboard Overview (/api/dashboard/:userId)
   * Menampilkan metrik lomba tersimpan, notifikasi undangan tim, skor reputasi profil,
   * serta flag Empty State jika pengguna baru belum pernah mengikuti lomba.
   */
  async getOverview(userId: number) {
    const [user] = await this.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException(`Pengguna dengan ID ${userId} tidak ditemukan`);
    }

    const savedCompetitions =
      await this.competitionsService.findSavedByUser(userId);
    const inbox = await this.invitationsService.getInboxForUser(userId);
    const pendingIncomingInvitations = inbox.incoming.filter(
      (inv) => inv.status === 'pending',
    );
    const allCompetitions = await this.competitionsService.findAll();

    const isEmptyState =
      user.completedCompetitionsCount === 0 &&
      savedCompetitions.length === 0 &&
      inbox.incoming.length === 0 &&
      inbox.outgoing.length === 0;

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        faculty: user.faculty,
        roleTitle: user.roleTitle,
        avatarUrl: user.avatarUrl,
        openToCollaborate: user.openToCollaborate,
        reputationScore: Number(user.reputationScore),
        completedCompetitionsCount: user.completedCompetitionsCount,
      },
      metrics: {
        savedCompetitionsCount: savedCompetitions.length,
        pendingInvitationsCount: pendingIncomingInvitations.length,
        reputationScore: Number(user.reputationScore),
        completedCompetitionsCount: user.completedCompetitionsCount,
      },
      emptyState: {
        isEmpty: isEmptyState,
        message: isEmptyState
          ? 'Kamu belum memiliki aktivitas lomba. Yuk mulai eksplor lomba dan temukan tim pertamamu!'
          : null,
        ctaText: 'Eksplor Lomba Sekarang',
        ctaPath: '/lomba',
      },
      savedCompetitions,
      recentInvitations: pendingIncomingInvitations.slice(0, 5),
      urgentCompetitions: allCompetitions.slice(0, 3),
    };
  }
}

