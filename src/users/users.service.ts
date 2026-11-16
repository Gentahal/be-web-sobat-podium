import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, or } from 'drizzle-orm';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import type {
  UpdatePortfolioDto,
  UpdateProfileDto,
  UpdateSkillsDto,
} from './users.schemas.js';

export interface MatchmakingFilter {
  skill?: string;
  faculty?: string;
  role?: string;
  search?: string;
  openOnly?: boolean;
}

@Injectable()
export class UsersService {
  constructor(@InjectDrizzle() private readonly db: DrizzleDb) {}

  private sanitizeUser(user: typeof schema.users.$inferSelect) {
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return {
      ...safeUser,
      reputationScore: Number(user.reputationScore),
    };
  }

  /**
   * US-05: Pencarian & Filter Mahasiswa di Halaman Matchmaking (/matchmaking)
   */
  async findAllForMatchmaking(filter: MatchmakingFilter = {}) {
    const rows = await this.db
      .select()
      .from(schema.users)
      .orderBy(
        desc(schema.users.openToCollaborate),
        desc(schema.users.reputationScore),
      );

    const skillQuery = filter.skill?.trim().toLowerCase();
    const facultyQuery = filter.faculty?.trim().toLowerCase();
    const roleQuery = filter.role?.trim().toLowerCase();
    const searchQuery = filter.search?.trim().toLowerCase();

    return rows
      .filter((u) => {
        if (filter.openOnly && !u.openToCollaborate) {
          return false;
        }
        if (
          facultyQuery &&
          facultyQuery !== 'semua' &&
          facultyQuery !== 'all' &&
          !u.faculty.toLowerCase().includes(facultyQuery)
        ) {
          return false;
        }
        if (
          roleQuery &&
          roleQuery !== 'semua' &&
          roleQuery !== 'all' &&
          !(u.roleTitle ?? '').toLowerCase().includes(roleQuery)
        ) {
          return false;
        }
        if (
          skillQuery &&
          skillQuery !== 'semua' &&
          skillQuery !== 'all' &&
          !u.skills.some((s) => s.toLowerCase().includes(skillQuery))
        ) {
          return false;
        }
        if (searchQuery) {
          const haystack = [
            u.name,
            u.faculty,
            u.major ?? '',
            u.roleTitle ?? '',
            u.bio ?? '',
            ...u.skills,
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(searchQuery)) {
            return false;
          }
        }
        return true;
      })
      .map((u) => this.sanitizeUser(u));
  }

  /**
   * US-05: Opsi Filter Dropdown (Daftar Fakultas, Skill Tags, & Role Hustler/Hacker/Hipster)
   */
  async getMatchmakingFilterOptions() {
    const rows = await this.db.select().from(schema.users);
    const facultiesSet = new Set<string>();
    const skillsSet = new Set<string>();
    const rolesSet = new Set<string>(['Hustler', 'Hacker', 'Hipster']);

    for (const user of rows) {
      if (user.faculty) {
        facultiesSet.add(user.faculty);
      }
      for (const skill of user.skills) {
        skillsSet.add(skill);
      }
      if (user.roleTitle) {
        rolesSet.add(user.roleTitle);
      }
    }

    return {
      faculties: Array.from(facultiesSet).sort(),
      skills: Array.from(skillsSet).sort(),
      roles: Array.from(rolesSet),
    };
  }

  /**
   * US-04 & US-07: Halaman Profil Publik (/profil/:id)
   */
  async findPublicProfile(userId: number) {
    const [user] = await this.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, userId))
      .limit(1);

    if (!user) {
      throw new NotFoundException(
        `Pengguna dengan ID ${userId} tidak ditemukan`,
      );
    }

    const reviews = await this.db
      .select({
        id: schema.peerReviews.id,
        rating: schema.peerReviews.rating,
        comment: schema.peerReviews.comment,
        roleInTeam: schema.peerReviews.roleInTeam,
        createdAt: schema.peerReviews.createdAt,
        reviewerId: schema.users.id,
        reviewerName: schema.users.name,
        reviewerFaculty: schema.users.faculty,
        reviewerAvatarUrl: schema.users.avatarUrl,
        competitionId: schema.competitions.id,
        competitionTitle: schema.competitions.title,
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

    const acceptedCollaborations = await this.db
      .select({
        invitationId: schema.invitations.id,
        role: schema.invitations.role,
        respondedAt: schema.invitations.respondedAt,
        competitionId: schema.competitions.id,
        competitionTitle: schema.competitions.title,
        competitionCategory: schema.competitions.category,
      })
      .from(schema.invitations)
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

    return {
      ...this.sanitizeUser(user),
      activeCollaborations: acceptedCollaborations,
      peerReviews: reviews,
    };
  }

  async updateProfile(userId: number, dto: UpdateProfileDto) {
    const [existing] = await this.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, userId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(
        `Pengguna dengan ID ${userId} tidak ditemukan`,
      );
    }

    const [updated] = await this.db
      .update(schema.users)
      .set({
        ...dto,
        updatedAt: new Date(),
      })
      .where(eq(schema.users.id, userId))
      .returning();

    return this.sanitizeUser(updated);
  }

  async updateSkills(userId: number, dto: UpdateSkillsDto) {
    return this.updateProfile(userId, { skills: dto.skills });
  }

  async updatePortfolio(userId: number, dto: UpdatePortfolioDto) {
    return this.updateProfile(userId, { portfolioLinks: dto.portfolioLinks });
  }

  async setAvailability(userId: number, openToCollaborate: boolean) {
    return this.updateProfile(userId, { openToCollaborate });
  }
}
