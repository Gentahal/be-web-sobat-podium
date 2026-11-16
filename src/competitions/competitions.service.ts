import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq } from 'drizzle-orm';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import type {
  CreateCompetitionDto,
  UpdateCompetitionDto,
} from './competitions.schemas.js';

export interface CompetitionFilter {
  category?: string;
  level?: string;
  search?: string;
  urgentOnly?: boolean;
}

@Injectable()
export class CompetitionsService {
  constructor(@InjectDrizzle() private readonly db: DrizzleDb) {}

  /**
   * FR-3: Menghitung sisa waktu menuju deadline dan indikator urgensi (< 3 hari = Merah)
   */
  public enrichWithUrgency(comp: typeof schema.competitions.$inferSelect) {
    const nowMs = Date.now();
    const deadlineMs = new Date(comp.deadline).getTime();
    const diffMs = deadlineMs - nowMs;
    const daysRemaining = Math.max(
      0,
      Math.ceil(diffMs / (1000 * 60 * 60 * 24)),
    );
    const hoursRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60)));
    const isExpired = diffMs <= 0;
    const isUrgent = !isExpired && diffMs < 3 * 24 * 60 * 60 * 1000;

    return {
      ...comp,
      daysRemaining,
      hoursRemaining,
      isUrgent,
      isExpired,
      urgencyColor: isUrgent ? 'red' : 'goldenrod',
    };
  }

  /**
   * US-03 & Product Goal 1:
   * 100% feed lomba diurutkan berdasarkan tingkat urgensi (deadline terdekat)
   */
  async findAll(filter: CompetitionFilter = {}) {
    const rows = await this.db
      .select()
      .from(schema.competitions)
      .orderBy(asc(schema.competitions.deadline));

    const categoryQuery = filter.category?.trim().toLowerCase();
    const levelQuery = filter.level?.trim().toLowerCase();
    const searchQuery = filter.search?.trim().toLowerCase();

    return rows
      .map((c) => this.enrichWithUrgency(c))
      .filter((c) => {
        if (
          categoryQuery &&
          categoryQuery !== 'semua' &&
          categoryQuery !== 'all' &&
          c.category.toLowerCase() !== categoryQuery
        ) {
          return false;
        }
        if (levelQuery && c.level.toLowerCase() !== levelQuery) {
          return false;
        }
        if (filter.urgentOnly && !c.isUrgent) {
          return false;
        }
        if (searchQuery) {
          const haystack = [
            c.title,
            c.organizer,
            c.category,
            c.description,
            ...c.requiredSkills,
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(searchQuery)) {
            return false;
          }
        }
        return true;
      });
  }

  /**
   * US-03: Quick Filter Chips di Halaman Aggregator (/lomba)
   */
  async getCategoriesSummary() {
    const rows = await this.db.select().from(schema.competitions);
    const counts = new Map<string, number>();

    for (const row of rows) {
      counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
    }

    const categories = Array.from(counts.entries()).map(([name, count]) => ({
      name,
      count,
    }));

    return {
      total: rows.length,
      categories: [{ name: 'Semua', count: rows.length }, ...categories],
    };
  }

  async findOne(id: number) {
    const [comp] = await this.db
      .select()
      .from(schema.competitions)
      .where(eq(schema.competitions.id, id))
      .limit(1);

    if (!comp) {
      throw new NotFoundException(`Lomba dengan ID ${id} tidak ditemukan`);
    }

    return this.enrichWithUrgency(comp);
  }

  /**
   * Halaman Detail Lomba (/lomba/:id) - CTA "Cari Rekan"
   * Merekomendasikan kandidat rekan tim berdasarkan irisan requiredSkills lomba
   */
  async findRecommendedPartnersForCompetition(
    competitionId: number,
    excludeUserId?: number,
  ) {
    const competition = await this.findOne(competitionId);
    const allUsers = await this.db.select().from(schema.users);

    const reqSkillsLower = competition.requiredSkills.map((s) =>
      s.toLowerCase(),
    );

    const candidates = allUsers
      .filter((u) => u.id !== excludeUserId)
      .map((u) => {
        const { passwordHash: _passwordHash, ...safeUser } = u;
        const matchedSkills = u.skills.filter((skill) =>
          reqSkillsLower.some(
            (req) =>
              req.includes(skill.toLowerCase()) ||
              skill.toLowerCase().includes(req),
          ),
        );

        const skillRatio =
          reqSkillsLower.length > 0
            ? matchedSkills.length / reqSkillsLower.length
            : 0.5;
        const availabilityBonus = u.openToCollaborate ? 20 : 0;
        const reputationBonus = (Number(u.reputationScore) / 5) * 20;
        const matchScore = Math.min(
          100,
          Math.round(skillRatio * 60 + availabilityBonus + reputationBonus),
        );

        return {
          ...safeUser,
          reputationScore: Number(u.reputationScore),
          matchedSkills,
          matchScore,
        };
      })
      .sort((a, b) => {
        if (a.openToCollaborate !== b.openToCollaborate) {
          return a.openToCollaborate ? -1 : 1;
        }
        if (b.matchScore !== a.matchScore) {
          return b.matchScore - a.matchScore;
        }
        return b.reputationScore - a.reputationScore;
      });

    return {
      competition: {
        id: competition.id,
        title: competition.title,
        category: competition.category,
        requiredSkills: competition.requiredSkills,
      },
      recommendations: candidates,
    };
  }

  async create(dto: CreateCompetitionDto) {
    const [created] = await this.db
      .insert(schema.competitions)
      .values({
        title: dto.title,
        organizer: dto.organizer,
        category: dto.category,
        level: dto.level ?? 'Nasional',
        description: dto.description,
        requirements: dto.requirements ?? [],
        requiredSkills: dto.requiredSkills ?? [],
        prizePool: dto.prizePool ?? null,
        registrationUrl: dto.registrationUrl ?? null,
        posterUrl: dto.posterUrl ?? null,
        deadline: new Date(dto.deadline),
        teamSizeMin: dto.teamSizeMin ?? 1,
        teamSizeMax: dto.teamSizeMax ?? 3,
      })
      .returning();

    return this.enrichWithUrgency(created);
  }

  async update(id: number, dto: UpdateCompetitionDto) {
    await this.findOne(id);

    const [updated] = await this.db
      .update(schema.competitions)
      .set({
        ...dto,
        deadline: dto.deadline ? new Date(dto.deadline) : undefined,
        updatedAt: new Date(),
      })
      .where(eq(schema.competitions.id, id))
      .returning();

    return this.enrichWithUrgency(updated);
  }

  async remove(id: number) {
    await this.findOne(id);
    await this.db
      .delete(schema.competitions)
      .where(eq(schema.competitions.id, id));

    return { message: `Lomba dengan ID ${id} berhasil dihapus` };
  }

  async saveCompetition(userId: number, competitionId: number) {
    await this.findOne(competitionId);

    const existing = await this.db
      .select()
      .from(schema.savedCompetitions)
      .where(
        and(
          eq(schema.savedCompetitions.userId, userId),
          eq(schema.savedCompetitions.competitionId, competitionId),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      return { message: 'Lomba sudah tersimpan', saved: existing[0] };
    }

    const [saved] = await this.db
      .insert(schema.savedCompetitions)
      .values({ userId, competitionId })
      .returning();

    return { message: 'Lomba berhasil disimpan', saved };
  }

  async unsaveCompetition(userId: number, competitionId: number) {
    await this.db
      .delete(schema.savedCompetitions)
      .where(
        and(
          eq(schema.savedCompetitions.userId, userId),
          eq(schema.savedCompetitions.competitionId, competitionId),
        ),
      );

    return { message: 'Lomba dihapus dari daftar tersimpan' };
  }

  async findSavedByUser(userId: number) {
    const rows = await this.db
      .select({
        savedId: schema.savedCompetitions.id,
        savedAt: schema.savedCompetitions.createdAt,
        competition: schema.competitions,
      })
      .from(schema.savedCompetitions)
      .innerJoin(
        schema.competitions,
        eq(schema.savedCompetitions.competitionId, schema.competitions.id),
      )
      .where(eq(schema.savedCompetitions.userId, userId))
      .orderBy(asc(schema.competitions.deadline));

    return rows.map((r) => ({
      savedId: r.savedId,
      savedAt: r.savedAt,
      ...this.enrichWithUrgency(r.competition),
    }));
  }
}
