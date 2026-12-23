import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, gt, ne } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { isUniqueViolation } from '../common/db-errors.js';
import { isExpired } from '../common/urgency.js';
import type { AuthUser } from '../common/user.serializer.js';
import {
  CollaborationsService,
  type DbOrTx,
} from '../collaborations/collaborations.service.js';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import { InvitationPolicy } from './invitation.policy.js';
import type { CreateInvitationDto, InboxQuery } from './invitations.schemas.js';

@Injectable()
export class InvitationsService {
  constructor(
    @InjectDrizzle() private readonly db: DrizzleDb,
    private readonly authorization: AuthorizationService,
    private readonly collaborations: CollaborationsService,
  ) {}

  /**
   * US-06 & Product Goal 4: data untuk Modal Form "Undang" — lomba aktif,
   * saran peran, dan template pesan formal (tanpa DM medsos pribadi).
   */
  async getFormOptions() {
    const competitions = await this.db
      .select({
        id: schema.competitions.id,
        title: schema.competitions.title,
        category: schema.competitions.category,
        deadline: schema.competitions.deadline,
        requiredSkills: schema.competitions.requiredSkills,
        teamSizeMin: schema.competitions.teamSizeMin,
        teamSizeMax: schema.competitions.teamSizeMax,
      })
      .from(schema.competitions)
      .where(gt(schema.competitions.deadline, new Date()))
      .orderBy(asc(schema.competitions.deadline));

    return {
      competitions,
      suggestedRoles: [
        'Hipster / UI/UX Designer',
        'Hacker / Frontend Developer',
        'Hacker / Backend & API Engineer',
        'Hacker / AI & Data Scientist',
        'Hustler / Business & Pitch Strategist',
        'Hustler / Product Manager & Researcher',
      ],
      messageTemplates: [
        {
          id: 'template-standard',
          label: 'Template Formal Standar',
          template:
            'Halo {receiverName}! Saya melihat portofolio dan keahlian kamu di SobatPodium sangat sesuai dengan kebutuhan tim kami untuk lomba "{competitionTitle}". Apakah kamu tertarik bergabung sebagai {role}?',
        },
        {
          id: 'template-cross-faculty',
          label: 'Template Kolaborasi Lintas Fakultas',
          template:
            'Halo {receiverName}! Kami sedang membentuk tim lintas fakultas untuk mengikuti "{competitionTitle}" dan membutuhkan rekan di posisi {role}. Yuk diskusi lebih lanjut jika kamu sedang Open to Collaborate!',
        },
      ],
    };
  }

  /** Mengunci baris lomba agar pengecekan kuota tim tidak balapan (race) */
  private async lockCompetition(tx: DbOrTx, competitionId: number) {
    const [competition] = await tx
      .select()
      .from(schema.competitions)
      .where(eq(schema.competitions.id, competitionId))
      .for('update')
      .limit(1);
    if (!competition) {
      throw new NotFoundException('Lomba yang dipilih tidak ditemukan');
    }
    return competition;
  }

  /** Apakah user anggota (bukan ketua) suatu tim untuk lomba ini */
  private async isMemberOfOtherTeam(
    userId: number,
    competitionId: number,
    tx: DbOrTx,
  ) {
    const teams = await this.collaborations.findTeamsOfUser(userId, tx);
    return teams.some(
      (t) => t.competitionId === competitionId && t.leaderId !== userId,
    );
  }

  private async assertTeamHasRoom(
    tx: DbOrTx,
    competition: typeof schema.competitions.$inferSelect,
    leaderId: number,
  ) {
    await this.collaborations.assertTeamNotLocked(competition.id, leaderId, tx);
    const team = await this.collaborations.findTeam(
      competition.id,
      leaderId,
      tx,
    );
    if (team.memberIds.length >= competition.teamSizeMax) {
      throw new ConflictException(
        `Tim sudah penuh (maksimal ${competition.teamSizeMax} orang untuk lomba ini)`,
      );
    }
  }

  /** US-06: Kirim undangan kolaborasi formal (pengirim = user yang login) */
  async create(sender: AuthUser, dto: CreateInvitationDto) {
    if (sender.id === dto.receiverId) {
      throw new BadRequestException(
        'Tidak dapat mengirim undangan kolaborasi ke diri sendiri',
      );
    }

    try {
      return await this.db.transaction(async (tx) => {
        const competition = await this.lockCompetition(tx, dto.competitionId);
        if (isExpired(competition.deadline)) {
          throw new BadRequestException(
            'Pendaftaran lomba ini sudah ditutup (melewati deadline)',
          );
        }

        const [receiver] = await tx
          .select()
          .from(schema.users)
          .where(eq(schema.users.id, dto.receiverId))
          .limit(1);
        if (!receiver) {
          throw new NotFoundException('Calon rekan tim tidak ditemukan');
        }
        if (!receiver.openToCollaborate) {
          throw new BadRequestException(
            'Calon rekan tim sedang tidak membuka kolaborasi (Open to Collaborate nonaktif)',
          );
        }

        if (await this.isMemberOfOtherTeam(sender.id, competition.id, tx)) {
          throw new ConflictException(
            'Kamu sudah menjadi anggota tim lain untuk lomba ini, sehingga tidak bisa merekrut anggota baru',
          );
        }
        if (
          await this.collaborations.isInTeamForCompetition(
            receiver.id,
            competition.id,
            tx,
          )
        ) {
          throw new ConflictException(
            `${receiver.name} sudah tergabung dalam tim untuk lomba ini`,
          );
        }
        await this.assertTeamHasRoom(tx, competition, sender.id);

        const [created] = await tx
          .insert(schema.invitations)
          .values({
            senderId: sender.id,
            receiverId: receiver.id,
            competitionId: competition.id,
            role: dto.role,
            message: dto.message,
            status: 'pending',
          })
          .returning();

        return {
          message: 'Undangan kolaborasi formal berhasil dikirim',
          invitation: created,
        };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'Kamu sudah mengirim undangan yang masih pending ke orang ini untuk lomba yang sama',
        );
      }
      throw error;
    }
  }

  /**
   * US-06: Halaman Inbox & status undangan terkirim per lomba
   * Mendukung filter ?status=pending&type=sent|outgoing|received|incoming&competitionId=1
   */
  async getInbox(
    userId: number,
    query: InboxQuery | schema.InvitationStatus = {},
  ) {
    const normalizedQuery: InboxQuery =
      typeof query === 'string' ? { status: query } : query;
    const { status: statusFilter, type, competitionId } = normalizedQuery;

    const wantIncoming = !type || type === 'incoming' || type === 'received';
    const wantOutgoing = !type || type === 'outgoing' || type === 'sent';

    const senderUser = alias(schema.users, 'sender_user');
    const receiverUser = alias(schema.users, 'receiver_user');

    const competitionFields = {
      id: schema.competitions.id,
      title: schema.competitions.title,
      category: schema.competitions.category,
      deadline: schema.competitions.deadline,
    };
    const invitationFields = {
      id: schema.invitations.id,
      role: schema.invitations.role,
      message: schema.invitations.message,
      status: schema.invitations.status,
      createdAt: schema.invitations.createdAt,
      respondedAt: schema.invitations.respondedAt,
    };
    const personFields = (u: typeof senderUser | typeof receiverUser) => ({
      id: u.id,
      name: u.name,
      faculty: u.faculty,
      roleTitle: u.roleTitle,
      avatarUrl: u.avatarUrl,
      reputationScore: u.reputationScore,
    });

    const incomingWhere = competitionId
      ? and(
          eq(schema.invitations.receiverId, userId),
          eq(schema.invitations.competitionId, competitionId),
        )
      : eq(schema.invitations.receiverId, userId);

    const outgoingWhere = competitionId
      ? and(
          eq(schema.invitations.senderId, userId),
          eq(schema.invitations.competitionId, competitionId),
        )
      : eq(schema.invitations.senderId, userId);

    const [incomingRows, outgoingRows] = await Promise.all([
      wantIncoming
        ? this.db
            .select({
              ...invitationFields,
              sender: personFields(senderUser),
              competition: competitionFields,
            })
            .from(schema.invitations)
            .innerJoin(
              senderUser,
              eq(schema.invitations.senderId, senderUser.id),
            )
            .innerJoin(
              schema.competitions,
              eq(schema.invitations.competitionId, schema.competitions.id),
            )
            .where(incomingWhere)
            .orderBy(desc(schema.invitations.createdAt))
        : Promise.resolve([]),
      wantOutgoing
        ? this.db
            .select({
              ...invitationFields,
              receiver: personFields(receiverUser),
              competition: competitionFields,
            })
            .from(schema.invitations)
            .innerJoin(
              receiverUser,
              eq(schema.invitations.receiverId, receiverUser.id),
            )
            .innerJoin(
              schema.competitions,
              eq(schema.invitations.competitionId, schema.competitions.id),
            )
            .where(outgoingWhere)
            .orderBy(desc(schema.invitations.createdAt))
        : Promise.resolve([]),
    ]);

    const normalize = <T extends { competition: { deadline: Date } }>(
      row: T & Record<string, unknown>,
    ) => ({
      ...row,
      competition: {
        ...row.competition,
        isExpired: isExpired(row.competition.deadline),
      },
    });
    const withScore = <P extends { reputationScore: string }>(p: P) => ({
      ...p,
      reputationScore: Number(p.reputationScore),
    });

    const incoming = incomingRows.map((r) =>
      normalize({ ...r, sender: withScore(r.sender) }),
    );
    const outgoing = outgoingRows.map((r) =>
      normalize({ ...r, receiver: withScore(r.receiver) }),
    );
    const byStatus = <T extends { status: string }>(rows: T[]) =>
      statusFilter ? rows.filter((r) => r.status === statusFilter) : rows;

    const pendingOutgoing = outgoing.filter((r) => r.status === 'pending');

    return {
      summary: {
        pendingIncomingCount: incoming.filter((r) => r.status === 'pending')
          .length,
        pendingOutgoingCount: pendingOutgoing.length,
        acceptedCount:
          incoming.filter((r) => r.status === 'accepted').length +
          outgoing.filter((r) => r.status === 'accepted').length,
        pendingReceiverIds: [
          ...new Set(pendingOutgoing.map((r) => r.receiver.id)),
        ],
      },
      incoming: byStatus(incoming),
      outgoing: byStatus(outgoing),
    };
  }

  private async findRow(invitationId: number) {
    const [existing] = await this.db
      .select()
      .from(schema.invitations)
      .where(eq(schema.invitations.id, invitationId))
      .limit(1);
    if (!existing) {
      throw new NotFoundException(
        `Undangan dengan ID ${invitationId} tidak ditemukan`,
      );
    }
    return existing;
  }

  /**
   * US-06 & FR-4: Terima / Tolak undangan (hanya oleh penerima, hanya saat pending).
   * Saat diterima: status Open to Collaborate penerima otomatis dinonaktifkan dan
   * undangan pending lain untuk lomba yang sama otomatis ditolak.
   */
  async respond(
    user: AuthUser,
    invitationId: number,
    status: 'accepted' | 'rejected',
  ) {
    const existing = await this.findRow(invitationId);
    await this.authorization.authorize(
      InvitationPolicy,
      'respond',
      user,
      existing,
    );
    if (existing.status !== 'pending') {
      throw new ConflictException(
        `Undangan ini sudah direspon sebelumnya (${existing.status})`,
      );
    }

    return this.db.transaction(async (tx) => {
      let autoRejectedCount = 0;
      let cancelledOutgoingCount = 0;

      if (status === 'accepted') {
        const competition = await this.lockCompetition(
          tx,
          existing.competitionId,
        );
        if (isExpired(competition.deadline)) {
          throw new BadRequestException(
            'Undangan tidak dapat diterima karena lomba sudah melewati deadline',
          );
        }
        if (
          await this.collaborations.isInTeamForCompetition(
            user.id,
            competition.id,
            tx,
          )
        ) {
          throw new ConflictException(
            'Kamu sudah tergabung dalam tim lain untuk lomba ini',
          );
        }
        // Pengirim (ketua) mungkin sudah bergabung ke tim lain sejak undangan dikirim
        if (
          await this.isMemberOfOtherTeam(existing.senderId, competition.id, tx)
        ) {
          throw new ConflictException(
            'Pengirim undangan sudah bergabung dengan tim lain untuk lomba ini, sehingga undangan ini tidak berlaku lagi',
          );
        }
        await this.assertTeamHasRoom(tx, competition, existing.senderId);
      }

      const now = new Date();
      const [updatedInvitation] = await tx
        .update(schema.invitations)
        .set({ status, respondedAt: now })
        .where(
          and(
            eq(schema.invitations.id, invitationId),
            eq(schema.invitations.status, 'pending'),
          ),
        )
        .returning();
      if (!updatedInvitation) {
        throw new ConflictException('Undangan ini sudah direspon sebelumnya');
      }

      if (status === 'accepted') {
        await tx
          .update(schema.users)
          .set({ openToCollaborate: false, updatedAt: now })
          .where(eq(schema.users.id, user.id));

        const autoRejected = await tx
          .update(schema.invitations)
          .set({ status: 'rejected', respondedAt: now })
          .where(
            and(
              eq(schema.invitations.receiverId, user.id),
              eq(schema.invitations.competitionId, existing.competitionId),
              eq(schema.invitations.status, 'pending'),
              ne(schema.invitations.id, invitationId),
            ),
          )
          .returning({ id: schema.invitations.id });
        autoRejectedCount = autoRejected.length;

        // Penerima kini anggota tim lain → undangan rekrutmen yang ia kirim
        // untuk lomba yang sama tidak berlaku lagi
        const cancelled = await tx
          .delete(schema.invitations)
          .where(
            and(
              eq(schema.invitations.senderId, user.id),
              eq(schema.invitations.competitionId, existing.competitionId),
              eq(schema.invitations.status, 'pending'),
            ),
          )
          .returning({ id: schema.invitations.id });
        cancelledOutgoingCount = cancelled.length;

        const [compSize] = await tx
          .select({ teamSizeMax: schema.competitions.teamSizeMax })
          .from(schema.competitions)
          .where(eq(schema.competitions.id, existing.competitionId))
          .limit(1);
        if (compSize) {
          await this.collaborations.syncTeamFullStatus(
            existing.competitionId,
            existing.senderId,
            compSize.teamSizeMax,
            tx,
          );
        }
      }

      return {
        message:
          status === 'accepted'
            ? 'Undangan diterima. Status Open to Collaborate otomatis dinonaktifkan.'
            : 'Undangan ditolak.',
        invitation: updatedInvitation,
        receiverOpenToCollaborateDisabled: status === 'accepted',
        autoRejectedInvitationsCount: autoRejectedCount,
        cancelledOutgoingInvitationsCount: cancelledOutgoingCount,
      };
    });
  }

  /** US-06: Batalkan undangan pending (hanya oleh pengirim) */
  async cancel(user: AuthUser, invitationId: number) {
    const existing = await this.findRow(invitationId);
    await this.authorization.authorize(
      InvitationPolicy,
      'cancel',
      user,
      existing,
    );

    const deleted = await this.db
      .delete(schema.invitations)
      .where(
        and(
          eq(schema.invitations.id, invitationId),
          eq(schema.invitations.status, 'pending'),
        ),
      )
      .returning({ id: schema.invitations.id });
    if (deleted.length === 0) {
      throw new ConflictException(
        'Hanya undangan berstatus pending yang dapat dibatalkan',
      );
    }
    return { message: 'Undangan kolaborasi berhasil dibatalkan' };
  }
}
