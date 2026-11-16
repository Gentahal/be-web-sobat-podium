import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, desc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import type { CreateInvitationDto } from './invitations.schemas.js';

@Injectable()
export class InvitationsService {
  constructor(@InjectDrizzle() private readonly db: DrizzleDb) {}

  /**
   * US-06 & Product Goal 4:
   * Menyediakan daftar Lomba, pilihan Peran (Role), dan Template Pesan Formal
   * untuk Modal Form "Undang" tanpa canggung via DM medsos pribadi.
   */
  async getFormOptions() {
    const activeCompetitions = await this.db
      .select({
        id: schema.competitions.id,
        title: schema.competitions.title,
        category: schema.competitions.category,
        deadline: schema.competitions.deadline,
        requiredSkills: schema.competitions.requiredSkills,
      })
      .from(schema.competitions)
      .orderBy(asc(schema.competitions.deadline));

    const suggestedRoles = [
      'Hipster / UI/UX Designer',
      'Hacker / Frontend Developer',
      'Hacker / Backend & API Engineer',
      'Hacker / AI & Data Scientist',
      'Hustler / Business & Pitch Strategist',
      'Hustler / Product Manager & Researcher',
    ];

    const messageTemplates = [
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
    ];

    return {
      competitions: activeCompetitions,
      suggestedRoles,
      messageTemplates,
    };
  }

  async create(dto: CreateInvitationDto) {
    if (dto.senderId === dto.receiverId) {
      throw new BadRequestException(
        'Tidak dapat mengirim undangan kolaborasi ke diri sendiri',
      );
    }

    const [receiver] = await this.db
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

    const [competition] = await this.db
      .select()
      .from(schema.competitions)
      .where(eq(schema.competitions.id, dto.competitionId))
      .limit(1);

    if (!competition) {
      throw new NotFoundException('Lomba yang dipilih tidak ditemukan');
    }

    const [created] = await this.db
      .insert(schema.invitations)
      .values({
        senderId: dto.senderId,
        receiverId: dto.receiverId,
        competitionId: dto.competitionId,
        role: dto.role,
        message: dto.message,
        status: 'pending',
      })
      .returning();

    return {
      message: 'Undangan kolaborasi formal berhasil dikirim',
      invitation: created,
    };
  }

  /**
   * US-06: Halaman Inbox (/api/inbox/:userId)
   * Mengembalikan daftar undangan masuk (incoming) dan keluar (outgoing)
   */
  async getInboxForUser(
    userId: number,
    statusFilter?: schema.InvitationStatus,
  ) {
    const senderUser = alias(schema.users, 'sender_user');
    const receiverUser = alias(schema.users, 'receiver_user');

    const incomingRows = await this.db
      .select({
        id: schema.invitations.id,
        role: schema.invitations.role,
        message: schema.invitations.message,
        status: schema.invitations.status,
        createdAt: schema.invitations.createdAt,
        respondedAt: schema.invitations.respondedAt,
        sender: {
          id: senderUser.id,
          name: senderUser.name,
          faculty: senderUser.faculty,
          roleTitle: senderUser.roleTitle,
          avatarUrl: senderUser.avatarUrl,
          reputationScore: senderUser.reputationScore,
        },
        competition: {
          id: schema.competitions.id,
          title: schema.competitions.title,
          category: schema.competitions.category,
          deadline: schema.competitions.deadline,
        },
      })
      .from(schema.invitations)
      .innerJoin(senderUser, eq(schema.invitations.senderId, senderUser.id))
      .innerJoin(
        schema.competitions,
        eq(schema.invitations.competitionId, schema.competitions.id),
      )
      .where(eq(schema.invitations.receiverId, userId))
      .orderBy(desc(schema.invitations.createdAt));

    const outgoingRows = await this.db
      .select({
        id: schema.invitations.id,
        role: schema.invitations.role,
        message: schema.invitations.message,
        status: schema.invitations.status,
        createdAt: schema.invitations.createdAt,
        respondedAt: schema.invitations.respondedAt,
        receiver: {
          id: receiverUser.id,
          name: receiverUser.name,
          faculty: receiverUser.faculty,
          roleTitle: receiverUser.roleTitle,
          avatarUrl: receiverUser.avatarUrl,
          reputationScore: receiverUser.reputationScore,
        },
        competition: {
          id: schema.competitions.id,
          title: schema.competitions.title,
          category: schema.competitions.category,
          deadline: schema.competitions.deadline,
        },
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
      .where(eq(schema.invitations.senderId, userId))
      .orderBy(desc(schema.invitations.createdAt));

    const incoming = statusFilter
      ? incomingRows.filter((r) => r.status === statusFilter)
      : incomingRows;
    const outgoing = statusFilter
      ? outgoingRows.filter((r) => r.status === statusFilter)
      : outgoingRows;

    return {
      summary: {
        pendingIncomingCount: incomingRows.filter((r) => r.status === 'pending')
          .length,
        acceptedCount:
          incomingRows.filter((r) => r.status === 'accepted').length +
          outgoingRows.filter((r) => r.status === 'accepted').length,
      },
      incoming,
      outgoing,
    };
  }

  /**
   * US-06 & FR-4: Menerima atau menolak undangan kolaborasi.
   * Edge Case FR-4: Jika status === 'accepted', otomatis ubah openToCollaborate = false
   * pada profil penerima agar tidak di-spam undangan baru.
   */
  async respond(invitationId: number, status: 'accepted' | 'rejected') {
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

    const [updatedInvitation] = await this.db
      .update(schema.invitations)
      .set({
        status,
        respondedAt: new Date(),
      })
      .where(eq(schema.invitations.id, invitationId))
      .returning();

    let availabilityUpdated = false;
    if (status === 'accepted') {
      await this.db
        .update(schema.users)
        .set({
          openToCollaborate: false,
          updatedAt: new Date(),
        })
        .where(eq(schema.users.id, existing.receiverId));
      availabilityUpdated = true;
    }

    return {
      message:
        status === 'accepted'
          ? 'Undangan diterima. Status Open to Collaborate otomatis dinonaktifkan.'
          : 'Undangan ditolak.',
      invitation: updatedInvitation,
      receiverOpenToCollaborateDisabled: availabilityUpdated,
    };
  }

  async cancel(invitationId: number) {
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

    if (existing.status !== 'pending') {
      throw new BadRequestException(
        'Hanya undangan berstatus pending yang dapat dibatalkan',
      );
    }

    await this.db
      .delete(schema.invitations)
      .where(eq(schema.invitations.id, invitationId));

    return {
      message: 'Undangan kolaborasi berhasil dibatalkan',
    };
  }
}
