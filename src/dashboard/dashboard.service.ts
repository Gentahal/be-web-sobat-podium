import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { count, eq } from 'drizzle-orm';
import type { AuthUser } from '../common/user.serializer.js';
import { CollaborationsService } from '../collaborations/collaborations.service.js';
import { CompetitionsService } from '../competitions/competitions.service.js';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import { InvitationsService } from '../invitations/invitations.service.js';
import { ReviewsService } from '../reviews/reviews.service.js';

@Injectable()
export class DashboardService {
  constructor(
    @InjectDrizzle() private readonly db: DrizzleDb,
    private readonly competitionsService: CompetitionsService,
    private readonly invitationsService: InvitationsService,
    private readonly reviewsService: ReviewsService,
    private readonly collaborations: CollaborationsService,
  ) {}

  /**
   * US-02 & FR-2: Dashboard Overview user yang sedang login —
   * metrik lomba tersimpan, notifikasi undangan, skor reputasi, lomba mendesak,
   * pengingat Rapor Kolaborasi, dan Empty State untuk pengguna baru.
   */
  async getOverview(user: AuthUser) {
    const [saved, inbox, active, stats, teammates, [reviews]] =
      await Promise.all([
        this.competitionsService.findSavedByUser(user.id),
        this.invitationsService.getInbox(user.id),
        this.competitionsService.findActive(),
        this.collaborations.getCollaborationStats(user.id),
        this.reviewsService.findTeammatesForReview(user.id),
        this.db
          .select({ total: count() })
          .from(schema.peerReviews)
          .where(eq(schema.peerReviews.revieweeId, user.id)),
      ]);

    const pendingInvitations = inbox.incoming.filter(
      (inv) => inv.status === 'pending',
    );
    const pendingReviews = teammates.filter((t) => t.canReview);
    const savedIds = new Set(saved.map((s) => s.id));

    const isEmptyState =
      stats.completedCompetitionsCount === 0 &&
      stats.activeTeamsCount === 0 &&
      saved.length === 0 &&
      inbox.incoming.length === 0 &&
      inbox.outgoing.length === 0;

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        faculty: user.faculty,
        roleTitle: user.roleTitle,
        avatarUrl: user.avatarUrl,
        openToCollaborate: user.openToCollaborate,
        availabilityLocked: stats.activeMembershipsCount > 0,
        reputationScore: user.reputationScore,
        completedCompetitionsCount: stats.completedCompetitionsCount,
      },
      metrics: {
        savedCompetitionsCount: saved.length,
        pendingInvitationsCount: pendingInvitations.length,
        reputationScore: user.reputationScore,
        reviewsCount: reviews?.total ?? 0,
        completedCompetitionsCount: stats.completedCompetitionsCount,
        activeTeamsCount: stats.activeTeamsCount,
        pendingReviewsCount: pendingReviews.length,
      },
      emptyState: {
        isEmpty: isEmptyState,
        message: isEmptyState
          ? 'Kamu belum memiliki aktivitas lomba. Yuk mulai eksplor lomba dan temukan tim pertamamu!'
          : null,
        ctaText: 'Eksplor Lomba Sekarang',
        ctaPath: '/lomba',
      },
      savedCompetitions: saved,
      recentInvitations: pendingInvitations.slice(0, 5),
      pendingReviews: pendingReviews.slice(0, 5),
      urgentCompetitions: active
        .filter((c) => c.isUrgent)
        .slice(0, 3)
        .map((c) => ({ ...c, isSaved: savedIds.has(c.id) })),
    };
  }
}
