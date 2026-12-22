import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, inArray, ne, or } from 'drizzle-orm';
import { isUniqueViolation } from '../common/db-errors.js';
import { isExpired } from '../common/urgency.js';
import type { AuthUser } from '../common/user.serializer.js';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import type {
  CreateJoinRequestDto,
  CreateTeamDto,
  ListTeamsQuery,
  UpdateTeamDto,
} from './teams.schemas.js';

/** Bisa berupa koneksi utama atau transaksi Drizzle */
export type DbOrTx = Pick<DrizzleDb, 'select' | 'update'>;

export interface Team {
  competitionId: number;
  /** Pengirim undangan = ketua/pembentuk tim */
  leaderId: number;
  /** Ketua + semua penerima undangan yang berstatus accepted */
  memberIds: number[];
  /** Peran tiap anggota (dari undangan); ketua tidak punya peran tercatat */
  roles: Map<number, string>;
}

/**
 * Model tim SobatPodium:
 * Satu tim = (lomba, ketua). Ketua adalah pengirim undangan formal; anggota adalah
 * penerima yang menerima (accepted) undangan dari ketua tersebut untuk lomba yang sama.
 */
@Injectable()
export class CollaborationsService {
  constructor(@InjectDrizzle() private readonly db: DrizzleDb) {}

  private buildTeams(
    rows: {
      competitionId: number;
      senderId: number;
      receiverId: number;
      role: string;
    }[],
  ): Team[] {
    const teams = new Map<string, Team>();
    for (const row of rows) {
      const key = `${row.competitionId}:${row.senderId}`;
      let team = teams.get(key);
      if (!team) {
        team = {
          competitionId: row.competitionId,
          leaderId: row.senderId,
          memberIds: [row.senderId],
          roles: new Map(),
        };
        teams.set(key, team);
      }
      if (!team.memberIds.includes(row.receiverId)) {
        team.memberIds.push(row.receiverId);
      }
      team.roles.set(row.receiverId, row.role);
    }
    return [...teams.values()];
  }

  /** Semua tim (pada lomba mana pun) yang diikuti user */
  async findTeamsOfUser(userId: number, db: DbOrTx = this.db) {
    const involved = await db
      .select({
        competitionId: schema.invitations.competitionId,
        senderId: schema.invitations.senderId,
      })
      .from(schema.invitations)
      .where(
        and(
          eq(schema.invitations.status, 'accepted'),
          or(
            eq(schema.invitations.senderId, userId),
            eq(schema.invitations.receiverId, userId),
          ),
        ),
      );
    if (involved.length === 0) {
      return [];
    }

    const competitionIds = [...new Set(involved.map((r) => r.competitionId))];
    const rows = await db
      .select({
        competitionId: schema.invitations.competitionId,
        senderId: schema.invitations.senderId,
        receiverId: schema.invitations.receiverId,
        role: schema.invitations.role,
      })
      .from(schema.invitations)
      .where(
        and(
          eq(schema.invitations.status, 'accepted'),
          inArray(schema.invitations.competitionId, competitionIds),
        ),
      );

    return this.buildTeams(rows).filter((t) => t.memberIds.includes(userId));
  }

  /** Tim yang dipimpin `leaderId` untuk satu lomba (dipakai untuk cek kuota tim) */
  async findTeam(
    competitionId: number,
    leaderId: number,
    db: DbOrTx = this.db,
  ): Promise<Team> {
    const rows = await db
      .select({
        competitionId: schema.invitations.competitionId,
        senderId: schema.invitations.senderId,
        receiverId: schema.invitations.receiverId,
        role: schema.invitations.role,
      })
      .from(schema.invitations)
      .where(
        and(
          eq(schema.invitations.status, 'accepted'),
          eq(schema.invitations.competitionId, competitionId),
          eq(schema.invitations.senderId, leaderId),
        ),
      );
    return (
      this.buildTeams(rows)[0] ?? {
        competitionId,
        leaderId,
        memberIds: [leaderId],
        roles: new Map(),
      }
    );
  }

  /** Apakah user sudah tergabung dalam suatu tim untuk lomba ini */
  async isInTeamForCompetition(
    userId: number,
    competitionId: number,
    db: DbOrTx = this.db,
  ) {
    const teams = await this.findTeamsOfUser(userId, db);
    return teams.some((t) => t.competitionId === competitionId);
  }

  /** Apakah dua user satu tim pada lomba tertentu (syarat Rapor Kolaborasi) */
  async areTeammates(
    userA: number,
    userB: number,
    competitionId: number,
    db: DbOrTx = this.db,
  ) {
    const teams = await this.findTeamsOfUser(userA, db);
    return teams.some(
      (t) => t.competitionId === competitionId && t.memberIds.includes(userB),
    );
  }

  /**
   * Ringkasan kolaborasi user:
   * - completedCompetitionsCount: lomba yang sudah selesai (deadline lewat) bersama tim
   * - activeTeamsCount: tim yang lombanya masih berjalan
   * - activeMembershipsCount: tim aktif yang diikuti sebagai anggota (bukan ketua),
   *   yaitu setelah menerima undangan → dasar penguncian toggle FR-4
   */
  async getCollaborationStats(userId: number, db: DbOrTx = this.db) {
    const teams = await this.findTeamsOfUser(userId, db);
    if (teams.length === 0) {
      return {
        completedCompetitionsCount: 0,
        activeTeamsCount: 0,
        activeMembershipsCount: 0,
      };
    }
    const competitionIds = [...new Set(teams.map((t) => t.competitionId))];
    const comps = await db
      .select({
        id: schema.competitions.id,
        deadline: schema.competitions.deadline,
      })
      .from(schema.competitions)
      .where(inArray(schema.competitions.id, competitionIds));

    const now = Date.now();
    const expiredIds = new Set(
      comps.filter((c) => isExpired(c.deadline, now)).map((c) => c.id),
    );
    let completed = 0;
    let active = 0;
    let activeMemberships = 0;
    for (const team of teams) {
      if (expiredIds.has(team.competitionId)) {
        completed += 1;
      } else {
        active += 1;
        if (team.leaderId !== userId) {
          activeMemberships += 1;
        }
      }
    }
    return {
      completedCompetitionsCount: completed,
      activeTeamsCount: active,
      activeMembershipsCount: activeMemberships,
    };
  }

  /** Tolak undangan baru/diterima bila ketua sudah mengunci formasi tim */
  async assertTeamNotLocked(
    competitionId: number,
    leaderId: number,
    db: DbOrTx = this.db,
  ) {
    const [team] = await db
      .select({ status: schema.teams.status })
      .from(schema.teams)
      .where(
        and(
          eq(schema.teams.competitionId, competitionId),
          eq(schema.teams.leaderId, leaderId),
        ),
      )
      .limit(1);
    if (team?.status === 'locked') {
      throw new ConflictException('Formasi tim sudah dikunci oleh ketua');
    }
  }

  /** Sinkronkan status tim menjadi `full` bila kuota anggota sudah terpenuhi */
  async syncTeamFullStatus(
    competitionId: number,
    leaderId: number,
    teamSizeMax: number,
    db: DbOrTx = this.db,
  ) {
    const team = await this.findTeam(competitionId, leaderId, db);
    if (team.memberIds.length < teamSizeMax) return;
    await db
      .update(schema.teams)
      .set({ status: 'full', updatedAt: new Date() })
      .where(
        and(
          eq(schema.teams.competitionId, competitionId),
          eq(schema.teams.leaderId, leaderId),
          eq(schema.teams.status, 'recruiting'),
        ),
      );
  }

  /** Perkaya baris `teams` dengan info lomba, ketua, anggota, dan (opsional) join requests */
  private async hydrateTeams(
    teamRows: (typeof schema.teams.$inferSelect)[],
    viewerId: number | null,
    { includePrivate = true }: { includePrivate?: boolean } = {},
  ) {
    if (teamRows.length === 0) return [];

    const teamIds = teamRows.map((t) => t.id);
    const competitionIds = [...new Set(teamRows.map((t) => t.competitionId))];
    const leaderIds = [...new Set(teamRows.map((t) => t.leaderId))];
    const invStatuses: schema.InvitationStatus[] = includePrivate
      ? ['accepted', 'pending']
      : ['accepted'];

    const [comps, invRows, joinReqRows] = await Promise.all([
      this.db
        .select({
          id: schema.competitions.id,
          title: schema.competitions.title,
          category: schema.competitions.category,
          deadline: schema.competitions.deadline,
          teamSizeMin: schema.competitions.teamSizeMin,
          teamSizeMax: schema.competitions.teamSizeMax,
        })
        .from(schema.competitions)
        .where(inArray(schema.competitions.id, competitionIds)),
      this.db
        .select({
          id: schema.invitations.id,
          competitionId: schema.invitations.competitionId,
          senderId: schema.invitations.senderId,
          receiverId: schema.invitations.receiverId,
          role: schema.invitations.role,
          status: schema.invitations.status,
          createdAt: schema.invitations.createdAt,
        })
        .from(schema.invitations)
        .where(
          and(
            inArray(schema.invitations.competitionId, competitionIds),
            inArray(schema.invitations.senderId, leaderIds),
            inArray(schema.invitations.status, invStatuses),
          ),
        )
        .orderBy(desc(schema.invitations.createdAt)),
      includePrivate
        ? this.db
            .select()
            .from(schema.teamJoinRequests)
            .where(
              and(
                inArray(schema.teamJoinRequests.teamId, teamIds),
                eq(schema.teamJoinRequests.status, 'pending'),
              ),
            )
            .orderBy(desc(schema.teamJoinRequests.createdAt))
        : viewerId
          ? this.db
              .select()
              .from(schema.teamJoinRequests)
              .where(
                and(
                  inArray(schema.teamJoinRequests.teamId, teamIds),
                  eq(schema.teamJoinRequests.applicantId, viewerId),
                ),
              )
              .orderBy(desc(schema.teamJoinRequests.createdAt))
          : Promise.resolve([]),
    ]);

    const userIds = [
      ...new Set([
        ...leaderIds,
        ...invRows.map((i) => i.receiverId),
        ...joinReqRows.map((r) => r.applicantId),
      ]),
    ];
    const userRows = await this.db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        faculty: schema.users.faculty,
        major: schema.users.major,
        roleTitle: schema.users.roleTitle,
        avatarUrl: schema.users.avatarUrl,
        reputationScore: schema.users.reputationScore,
      })
      .from(schema.users)
      .where(inArray(schema.users.id, userIds));

    const compMap = new Map(comps.map((c) => [c.id, c]));
    const userMap = new Map(
      userRows.map((u) => [
        u.id,
        { ...u, reputationScore: Number(u.reputationScore) },
      ]),
    );

    return teamRows.map((row) => {
      const comp = compMap.get(row.competitionId);
      const leader = userMap.get(row.leaderId) ?? null;
      const isLeader = viewerId !== null && row.leaderId === viewerId;
      const relatedInvs = invRows.filter(
        (i) =>
          i.competitionId === row.competitionId && i.senderId === row.leaderId,
      );
      const acceptedInvs = relatedInvs.filter((i) => i.status === 'accepted');
      const pendingInvs = includePrivate
        ? relatedInvs.filter((i) => i.status === 'pending')
        : [];
      const relatedReqs = joinReqRows.filter((r) => r.teamId === row.id);

      const members = [
        ...(leader
          ? [
              {
                userId: leader.id,
                name: leader.name,
                faculty: leader.faculty,
                major: leader.major,
                roleTitle: leader.roleTitle,
                avatarUrl: leader.avatarUrl,
                reputationScore: leader.reputationScore,
                role: 'Ketua Tim',
                status: 'accepted' as const,
                isLeader: true,
                invitationId: null as number | null,
              },
            ]
          : []),
        ...[...acceptedInvs, ...pendingInvs].map((inv) => {
          const person = userMap.get(inv.receiverId);
          return {
            userId: inv.receiverId,
            name: person?.name ?? 'Mahasiswa',
            faculty: person?.faculty ?? '-',
            major: person?.major ?? null,
            roleTitle: person?.roleTitle ?? null,
            avatarUrl: person?.avatarUrl ?? null,
            reputationScore: person?.reputationScore ?? 0,
            role: inv.role,
            status: inv.status as 'accepted' | 'pending',
            isLeader: false,
            invitationId: inv.id,
          };
        }),
      ];

      const acceptedCount = 1 + acceptedInvs.length;
      const teamSizeMax = comp?.teamSizeMax ?? 3;
      const effectiveStatus: schema.TeamStatus =
        row.status === 'locked'
          ? 'locked'
          : acceptedCount >= teamSizeMax
            ? 'full'
            : row.status;

      const myReq =
        viewerId !== null
          ? relatedReqs.find((r) => r.applicantId === viewerId)
          : undefined;

      return {
        ...row,
        status: effectiveStatus,
        isLeader,
        competition: comp
          ? { ...comp, isExpired: isExpired(comp.deadline) }
          : null,
        leader,
        members,
        ...(includePrivate
          ? {
              joinRequests: isLeader
                ? relatedReqs.map((r) => ({
                    id: r.id,
                    teamId: r.teamId,
                    role: r.role,
                    message: r.message,
                    status: r.status,
                    createdAt: r.createdAt,
                    applicant: userMap.get(r.applicantId) ?? null,
                  }))
                : [],
            }
          : {
              myJoinRequestStatus: myReq?.status ?? null,
            }),
        summary: {
          acceptedCount,
          pendingCount: pendingInvs.length,
          openSlotsCount: Math.max(0, teamSizeMax - acceptedCount),
          teamSizeMax,
          ...(includePrivate
            ? {
                pendingReceiverIds: [
                  ...new Set(pendingInvs.map((i) => i.receiverId)),
                ],
              }
            : {}),
        },
      };
    });
  }

  /** GET /api/teams — daftar tim yang sedang mencari anggota (untuk /competition/[id]) */
  async listRecruitingTeams(query: ListTeamsQuery, viewer: AuthUser | null) {
    const conditions = [eq(schema.teams.status, query.status)];
    if (query.competitionId) {
      conditions.push(eq(schema.teams.competitionId, query.competitionId));
    }

    const rows = await this.db
      .select()
      .from(schema.teams)
      .where(and(...conditions))
      .orderBy(desc(schema.teams.createdAt));

    const hydrated = await this.hydrateTeams(rows, viewer?.id ?? null, {
      includePrivate: false,
    });
    const filtered = hydrated.filter((t) => t.status === query.status);

    return { teams: filtered };
  }

  /** POST /api/teams — simpan ruang rekrutmen tim baru */
  async createTeam(user: AuthUser, dto: CreateTeamDto) {
    const [competition] = await this.db
      .select()
      .from(schema.competitions)
      .where(eq(schema.competitions.id, dto.competitionId))
      .limit(1);

    if (!competition) {
      throw new NotFoundException('Lomba yang dipilih tidak ditemukan');
    }
    if (isExpired(competition.deadline)) {
      throw new BadRequestException(
        'Tidak dapat membuat tim karena lomba sudah melewati deadline',
      );
    }

    const joinedTeams = await this.findTeamsOfUser(user.id);
    if (
      joinedTeams.some(
        (t) => t.competitionId === competition.id && t.leaderId !== user.id,
      )
    ) {
      throw new ConflictException(
        'Kamu sudah menjadi anggota tim lain untuk lomba ini',
      );
    }

    const existingFormation = await this.findTeam(competition.id, user.id);
    const initialStatus: schema.TeamStatus =
      existingFormation.memberIds.length >= competition.teamSizeMax
        ? 'full'
        : 'recruiting';

    try {
      const [created] = await this.db
        .insert(schema.teams)
        .values({
          name: dto.name,
          description: dto.description ?? null,
          competitionId: competition.id,
          leaderId: user.id,
          openRoles: dto.openRoles,
          requiredSkills:
            dto.requiredSkills.length > 0
              ? dto.requiredSkills
              : competition.requiredSkills,
          status: initialStatus,
        })
        .returning();

      const [hydrated] = await this.hydrateTeams([created], user.id);
      return {
        message: 'Ruang rekrutmen tim berhasil dibuat',
        team: hydrated,
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'Kamu sudah memiliki ruang rekrutmen tim untuk lomba ini',
        );
      }
      throw error;
    }
  }

  /** GET /api/teams/my — daftar tim yang dipimpin atau diikuti user beserta status anggota */
  async findMyTeams(user: AuthUser) {
    const joinedInvitations = await this.db
      .select({
        competitionId: schema.invitations.competitionId,
        leaderId: schema.invitations.senderId,
      })
      .from(schema.invitations)
      .where(
        and(
          eq(schema.invitations.receiverId, user.id),
          eq(schema.invitations.status, 'accepted'),
        ),
      );

    const conditions = [
      eq(schema.teams.leaderId, user.id),
      ...joinedInvitations.map((inv) =>
        and(
          eq(schema.teams.competitionId, inv.competitionId),
          eq(schema.teams.leaderId, inv.leaderId),
        ),
      ),
    ];

    const [rows, myJoinRequests, pendingSentInvitations] = await Promise.all([
      this.db
        .select()
        .from(schema.teams)
        .where(or(...conditions))
        .orderBy(desc(schema.teams.createdAt)),
      this.db
        .select({
          id: schema.teamJoinRequests.id,
          teamId: schema.teamJoinRequests.teamId,
          teamName: schema.teams.name,
          competitionId: schema.teams.competitionId,
          competitionTitle: schema.competitions.title,
          role: schema.teamJoinRequests.role,
          message: schema.teamJoinRequests.message,
          status: schema.teamJoinRequests.status,
          createdAt: schema.teamJoinRequests.createdAt,
          respondedAt: schema.teamJoinRequests.respondedAt,
        })
        .from(schema.teamJoinRequests)
        .innerJoin(
          schema.teams,
          eq(schema.teamJoinRequests.teamId, schema.teams.id),
        )
        .innerJoin(
          schema.competitions,
          eq(schema.teams.competitionId, schema.competitions.id),
        )
        .where(eq(schema.teamJoinRequests.applicantId, user.id))
        .orderBy(desc(schema.teamJoinRequests.createdAt)),
      this.db
        .select({
          id: schema.invitations.id,
          competitionId: schema.invitations.competitionId,
          receiverId: schema.invitations.receiverId,
          role: schema.invitations.role,
          status: schema.invitations.status,
          createdAt: schema.invitations.createdAt,
        })
        .from(schema.invitations)
        .where(
          and(
            eq(schema.invitations.senderId, user.id),
            eq(schema.invitations.status, 'pending'),
          ),
        )
        .orderBy(desc(schema.invitations.createdAt)),
    ]);

    return {
      teams: await this.hydrateTeams(rows, user.id),
      myJoinRequests,
      pendingSentInvitations,
    };
  }

  /** PATCH /api/teams/:id — ubah nama tim, peran terbuka, skill, atau kunci formasi */
  async updateTeam(user: AuthUser, teamId: number, dto: UpdateTeamDto) {
    const [existing] = await this.db
      .select()
      .from(schema.teams)
      .where(eq(schema.teams.id, teamId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Tim dengan ID ${teamId} tidak ditemukan`);
    }
    if (existing.leaderId !== user.id) {
      throw new ForbiddenException(
        'Hanya ketua tim yang dapat mengubah tim ini',
      );
    }

    if (dto.status === 'recruiting') {
      const [comp] = await this.db
        .select({ teamSizeMax: schema.competitions.teamSizeMax })
        .from(schema.competitions)
        .where(eq(schema.competitions.id, existing.competitionId))
        .limit(1);
      const currentTeam = await this.findTeam(existing.competitionId, user.id);
      if (comp && currentTeam.memberIds.length >= comp.teamSizeMax) {
        throw new ConflictException(
          'Tim sudah penuh sehingga tidak dapat dibuka kembali untuk rekrutmen',
        );
      }
    }

    const [updated] = await this.db
      .update(schema.teams)
      .set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.openRoles !== undefined ? { openRoles: dto.openRoles } : {}),
        ...(dto.requiredSkills !== undefined
          ? { requiredSkills: dto.requiredSkills }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.teams.id, teamId))
      .returning();

    const [hydrated] = await this.hydrateTeams([updated], user.id);
    return {
      message: 'Tim berhasil diperbarui',
      team: hydrated,
    };
  }

  /** POST /api/teams/:id/join-requests — mahasiswa melamar bergabung ke tim */
  async createJoinRequest(
    user: AuthUser,
    teamId: number,
    dto: CreateJoinRequestDto,
  ) {
    const [team] = await this.db
      .select()
      .from(schema.teams)
      .where(eq(schema.teams.id, teamId))
      .limit(1);

    if (!team) {
      throw new NotFoundException(`Tim dengan ID ${teamId} tidak ditemukan`);
    }
    if (team.leaderId === user.id) {
      throw new BadRequestException(
        'Kamu adalah ketua tim ini sehingga tidak perlu melamar',
      );
    }
    if (team.status === 'locked') {
      throw new ConflictException('Formasi tim ini sudah dikunci oleh ketua');
    }
    if (team.status === 'full') {
      throw new ConflictException('Kuota anggota tim ini sudah penuh');
    }

    const [competition] = await this.db
      .select()
      .from(schema.competitions)
      .where(eq(schema.competitions.id, team.competitionId))
      .limit(1);
    if (!competition || isExpired(competition.deadline)) {
      throw new BadRequestException(
        'Pendaftaran lomba sudah ditutup (melewati deadline)',
      );
    }

    if (await this.isInTeamForCompetition(user.id, team.competitionId)) {
      throw new ConflictException(
        'Kamu sudah tergabung dalam tim untuk lomba ini',
      );
    }

    const currentFormation = await this.findTeam(
      team.competitionId,
      team.leaderId,
    );
    if (currentFormation.memberIds.length >= competition.teamSizeMax) {
      throw new ConflictException(
        `Tim sudah penuh (maksimal ${competition.teamSizeMax} orang)`,
      );
    }

    try {
      const [created] = await this.db
        .insert(schema.teamJoinRequests)
        .values({
          teamId: team.id,
          applicantId: user.id,
          role: dto.role,
          message: dto.message,
          status: 'pending',
        })
        .returning();

      return {
        message: 'Lamaran bergabung ke tim berhasil dikirim',
        joinRequest: created,
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'Kamu sudah mengirim lamaran yang masih menunggu konfirmasi ke tim ini',
        );
      }
      throw error;
    }
  }

  /**
   * PATCH /api/teams/:id/join-requests/:requestId/respond
   * Ketua tim menerima/menolak lamaran. Saat diterima, keanggotaan dicatat ke
   * `invitations` (status = accepted) dalam satu transaksi sehingga seluruh
   * fitur (Dashboard, FR-4, Rapor Kolaborasi) otomatis sinkron.
   */
  async respondJoinRequest(
    user: AuthUser,
    teamId: number,
    requestId: number,
    status: 'accepted' | 'rejected',
  ) {
    const [team] = await this.db
      .select()
      .from(schema.teams)
      .where(eq(schema.teams.id, teamId))
      .limit(1);

    if (!team) {
      throw new NotFoundException(`Tim dengan ID ${teamId} tidak ditemukan`);
    }
    if (team.leaderId !== user.id) {
      throw new ForbiddenException(
        'Hanya ketua tim yang dapat merespon lamaran masuk',
      );
    }

    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(schema.teamJoinRequests)
        .where(
          and(
            eq(schema.teamJoinRequests.id, requestId),
            eq(schema.teamJoinRequests.teamId, team.id),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundException('Lamaran tidak ditemukan pada tim ini');
      }
      if (existing.status !== 'pending') {
        throw new ConflictException(
          `Lamaran ini sudah direspon sebelumnya (${existing.status})`,
        );
      }

      const now = new Date();
      let competitionTeamSizeMax = 3;

      if (status === 'accepted') {
        const [competition] = await tx
          .select()
          .from(schema.competitions)
          .where(eq(schema.competitions.id, team.competitionId))
          .for('update')
          .limit(1);

        if (!competition || isExpired(competition.deadline)) {
          throw new BadRequestException(
            'Lamaran tidak dapat diterima karena lomba sudah melewati deadline',
          );
        }
        competitionTeamSizeMax = competition.teamSizeMax;

        await this.assertTeamNotLocked(team.competitionId, team.leaderId, tx);

        if (
          await this.isInTeamForCompetition(
            existing.applicantId,
            team.competitionId,
            tx,
          )
        ) {
          throw new ConflictException(
            'Pelamar sudah tergabung dalam tim lain untuk lomba ini',
          );
        }

        const currentFormation = await this.findTeam(
          team.competitionId,
          team.leaderId,
          tx,
        );
        if (currentFormation.memberIds.length >= competition.teamSizeMax) {
          throw new ConflictException(
            `Tim sudah penuh (maksimal ${competition.teamSizeMax} orang)`,
          );
        }
      }

      const [updatedReq] = await tx
        .update(schema.teamJoinRequests)
        .set({ status, respondedAt: now })
        .where(
          and(
            eq(schema.teamJoinRequests.id, requestId),
            eq(schema.teamJoinRequests.status, 'pending'),
          ),
        )
        .returning();

      if (!updatedReq) {
        throw new ConflictException('Lamaran ini sudah direspon sebelumnya');
      }

      if (status === 'accepted') {
        // Jika ketua sebelumnya sudah mengirim undangan pending ke pelamar ini, terima langsung
        const [promotedInvite] = await tx
          .update(schema.invitations)
          .set({ status: 'accepted', role: existing.role, respondedAt: now })
          .where(
            and(
              eq(schema.invitations.senderId, team.leaderId),
              eq(schema.invitations.receiverId, existing.applicantId),
              eq(schema.invitations.competitionId, team.competitionId),
              eq(schema.invitations.status, 'pending'),
            ),
          )
          .returning();

        if (!promotedInvite) {
          await tx.insert(schema.invitations).values({
            senderId: team.leaderId,
            receiverId: existing.applicantId,
            competitionId: team.competitionId,
            role: existing.role,
            message: existing.message,
            status: 'accepted',
            respondedAt: now,
          });
        }

        // FR-4: pelamar kini tergabung di tim → nonaktifkan Open to Collaborate
        await tx
          .update(schema.users)
          .set({ openToCollaborate: false, updatedAt: now })
          .where(eq(schema.users.id, existing.applicantId));

        // Tolak lamaran pending lain milik pelamar pada lomba yang sama
        const siblingTeams = await tx
          .select({ id: schema.teams.id })
          .from(schema.teams)
          .where(eq(schema.teams.competitionId, team.competitionId));
        const siblingTeamIds = siblingTeams.map((t) => t.id);
        if (siblingTeamIds.length > 0) {
          await tx
            .update(schema.teamJoinRequests)
            .set({ status: 'rejected', respondedAt: now })
            .where(
              and(
                eq(schema.teamJoinRequests.applicantId, existing.applicantId),
                inArray(schema.teamJoinRequests.teamId, siblingTeamIds),
                eq(schema.teamJoinRequests.status, 'pending'),
                ne(schema.teamJoinRequests.id, requestId),
              ),
            );
        }

        // Tolak undangan masuk lain & batalkan undangan keluar milik pelamar pada lomba yang sama
        await tx
          .update(schema.invitations)
          .set({ status: 'rejected', respondedAt: now })
          .where(
            and(
              eq(schema.invitations.receiverId, existing.applicantId),
              eq(schema.invitations.competitionId, team.competitionId),
              eq(schema.invitations.status, 'pending'),
            ),
          );
        await tx
          .delete(schema.invitations)
          .where(
            and(
              eq(schema.invitations.senderId, existing.applicantId),
              eq(schema.invitations.competitionId, team.competitionId),
              eq(schema.invitations.status, 'pending'),
            ),
          );

        await this.syncTeamFullStatus(
          team.competitionId,
          team.leaderId,
          competitionTeamSizeMax,
          tx,
        );
      }

      return {
        message:
          status === 'accepted'
            ? 'Lamaran diterima! Pelamar kini resmi bergabung ke tim.'
            : 'Lamaran ditolak.',
        joinRequest: updatedReq,
      };
    });
  }
}
