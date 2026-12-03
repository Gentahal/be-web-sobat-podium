import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, inArray, or } from 'drizzle-orm';
import { isExpired } from '../common/urgency.js';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';

/** Bisa berupa koneksi utama atau transaksi Drizzle */
export type DbOrTx = Pick<DrizzleDb, 'select'>;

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
}
