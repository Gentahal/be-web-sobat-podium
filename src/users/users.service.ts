import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { desc, eq, inArray } from 'drizzle-orm';
import { isExpired } from '../common/urgency.js';
import {
  toAuthUser,
  toPublicUser,
  type AuthUser,
} from '../common/user.serializer.js';
import { CollaborationsService } from '../collaborations/collaborations.service.js';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import type {
  ChangePasswordDto,
  UpdatePortfolioDto,
  UpdateProfileDto,
} from './users.schemas.js';

function dedupeSkills(skills: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const skill of skills) {
    const key = skill.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(skill);
    }
  }
  return result;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectDrizzle() private readonly db: DrizzleDb,
    private readonly collaborations: CollaborationsService,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  private async findRow(userId: number) {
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
    return user;
  }

  private async findCollaborations(userId: number) {
    const teams = await this.collaborations.findTeamsOfUser(userId);
    if (teams.length === 0) {
      return [];
    }
    const competitionIds = [...new Set(teams.map((t) => t.competitionId))];
    const memberIds = [...new Set(teams.flatMap((t) => t.memberIds))];
    const [comps, members] = await Promise.all([
      this.db
        .select()
        .from(schema.competitions)
        .where(inArray(schema.competitions.id, competitionIds)),
      this.db
        .select()
        .from(schema.users)
        .where(inArray(schema.users.id, memberIds)),
    ]);
    const compById = new Map(comps.map((c) => [c.id, c]));
    const userById = new Map(members.map((u) => [u.id, u]));
    const now = Date.now();

    return teams
      .map((team) => {
        const comp = compById.get(team.competitionId)!;
        return {
          competitionId: comp.id,
          competitionTitle: comp.title,
          competitionCategory: comp.category,
          deadline: comp.deadline,
          status: isExpired(comp.deadline, now)
            ? ('completed' as const)
            : ('active' as const),
          leaderId: team.leaderId,
          myRole:
            team.leaderId === userId
              ? 'Ketua Tim'
              : (team.roles.get(userId) ?? null),
          teammates: team.memberIds
            .filter((id) => id !== userId)
            .map((id) => {
              const u = userById.get(id)!;
              return {
                id: u.id,
                name: u.name,
                faculty: u.faculty,
                avatarUrl: u.avatarUrl,
                role:
                  id === team.leaderId
                    ? 'Ketua Tim'
                    : (team.roles.get(id) ?? null),
              };
            }),
        };
      })
      .sort(
        (a, b) =>
          new Date(b.deadline).getTime() - new Date(a.deadline).getTime(),
      );
  }

  private async findReviews(userId: number) {
    return this.db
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
  }

  async findProfile(userId: number, viewer: AuthUser | null) {
    const user = await this.findRow(userId);
    const isSelf = viewer?.id === user.id;
    const [stats, collaborations, peerReviews] = await Promise.all([
      this.collaborations.getCollaborationStats(user.id),
      this.findCollaborations(user.id),
      this.findReviews(user.id),
    ]);

    const base = isSelf ? toAuthUser(user) : toPublicUser(user);
    return {
      ...base,
      isSelf,
      completedCompetitionsCount: stats.completedCompetitionsCount,
      availabilityLocked: stats.activeMembershipsCount > 0,
      reviewsCount: peerReviews.length,
      activeCollaborations: collaborations.filter((c) => c.status === 'active'),
      pastCollaborations: collaborations.filter(
        (c) => c.status === 'completed',
      ),
      peerReviews,
    };
  }

  async updateProfile(user: AuthUser, dto: UpdateProfileDto) {
    const updates: Partial<typeof schema.users.$inferInsert> = {};
    if (dto.name !== undefined) updates.name = dto.name;
    if (dto.faculty !== undefined) updates.faculty = dto.faculty;
    if (dto.major !== undefined) {
      updates.major = dto.major === '' ? null : dto.major;
    }
    if (dto.nim !== undefined) {
      updates.nim = dto.nim === '' ? null : dto.nim;
    }
    if (dto.roleTitle !== undefined) {
      updates.roleTitle = dto.roleTitle === '' ? null : dto.roleTitle;
    }
    if (dto.bio !== undefined) {
      updates.bio = dto.bio === '' ? null : dto.bio;
    }
    if (dto.avatarUrl !== undefined) updates.avatarUrl = dto.avatarUrl;
    if (dto.skills !== undefined) updates.skills = dedupeSkills(dto.skills);
    if (dto.portfolioLinks !== undefined) {
      updates.portfolioLinks = dto.portfolioLinks;
    }

    if (Object.keys(updates).length === 0) {
      const current = await this.findRow(user.id);
      return toAuthUser(current);
    }

    const [updated] = await this.db
      .update(schema.users)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(schema.users.id, user.id))
      .returning();
    return toAuthUser(updated);
  }

  async updateSkills(user: AuthUser, skills: string[]) {
    return this.updateProfile(user, { skills });
  }

  async updatePortfolio(user: AuthUser, dto: UpdatePortfolioDto) {
    return this.updateProfile(user, { portfolioLinks: dto.portfolioLinks });
  }

  async setAvailability(user: AuthUser, openToCollaborate: boolean) {
    if (openToCollaborate) {
      const stats = await this.collaborations.getCollaborationStats(user.id);
      if (stats.activeMembershipsCount > 0) {
        throw new ConflictException(
          'Kamu sedang tergabung dalam tim lomba yang masih aktif, sehingga status Open to Collaborate dikunci sampai lomba selesai',
        );
      }
    }
    const [row] = await this.db
      .update(schema.users)
      .set({ openToCollaborate, updatedAt: new Date() })
      .where(eq(schema.users.id, user.id))
      .returning();
    return toAuthUser(row);
  }

  async changePassword(user: AuthUser, dto: ChangePasswordDto) {
    const row = await this.findRow(user.id);
    const valid = await this.passwordHasher.verify(
      dto.currentPassword,
      row.passwordHash,
    );
    if (!valid) {
      throw new UnauthorizedException('Password saat ini salah');
    }

    const nextHash = await this.passwordHasher.hash(dto.newPassword);
    await this.db
      .update(schema.users)
      .set({
        passwordHash: nextHash,
        updatedAt: new Date(),
      })
      .where(eq(schema.users.id, user.id));

    await this.tokens.revokeAll(String(user.id));
    const pair = await this.tokens.issue(String(user.id), {
      method: 'password',
      claims: { amr: ['pwd'] },
    });

    return {
      message: 'Password berhasil diperbarui',
      token: pair.accessToken,
      accessToken: pair.accessToken,
      refreshToken: pair.refreshToken,
      tokenType: 'Bearer' as const,
      expiresIn: pair.expiresIn,
    };
  }
}