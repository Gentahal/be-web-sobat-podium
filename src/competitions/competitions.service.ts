import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, ne } from 'drizzle-orm';
import { paginate } from '../common/pagination.js';
import {
  isExpired,
  withUrgency,
  type CompetitionRow,
} from '../common/urgency.js';
import { toPublicUser, type AuthUser } from '../common/user.serializer.js';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import { CompetitionPolicy } from './competition.policy.js';
import type {
  CreateCompetitionDto,
  ListCompetitionsQuery,
  RecommendationsQuery,
  UpdateCompetitionDto,
} from './competitions.schemas.js';

@Injectable()
export class CompetitionsService {
  constructor(
    @InjectDrizzle() private readonly db: DrizzleDb,
    private readonly authorization: AuthorizationService,
  ) {}

  /** FR-3: Countdown Timer & indikator urgensi (< 3 hari = merah) */
  enrichWithUrgency(comp: CompetitionRow, now = Date.now()) {
    return withUrgency(comp, now);
  }

  private async savedIdsOf(userId: number) {
    const rows = await this.db
      .select({ competitionId: schema.savedCompetitions.competitionId })
      .from(schema.savedCompetitions)
      .where(eq(schema.savedCompetitions.userId, userId));
    return new Set(rows.map((r) => r.competitionId));
  }

  /**
   * Lomba aktif (belum lewat deadline), 100% diurutkan dari deadline terdekat.
   * Dipakai oleh feed dan dashboard.
   */
  async findActive(now = Date.now()) {
    const rows = await this.db
      .select()
      .from(schema.competitions)
      .orderBy(asc(schema.competitions.deadline));
    return rows
      .filter((c) => !isExpired(c.deadline, now))
      .map((c) => this.enrichWithUrgency(c, now));
  }

  /**
   * US-03 & Product Goal 1: Aggregator Feed.
   * Lomba aktif diurutkan dari deadline terdekat; lomba kedaluwarsa disembunyikan
   * (atau diletakkan paling akhir bila includeExpired=true).
   */
  async findAll(query: ListCompetitionsQuery, viewer: AuthUser | null) {
    const now = Date.now();
    const rows = await this.db
      .select()
      .from(schema.competitions)
      .orderBy(asc(schema.competitions.deadline));

    const categoryQuery = query.category?.toLowerCase();
    const levelQuery = query.level?.toLowerCase();
    const searchQuery = query.search?.toLowerCase();
    const savedIds = viewer ? await this.savedIdsOf(viewer.id) : new Set();

    const enriched = rows.map((c) => this.enrichWithUrgency(c, now));
    const ordered = [
      ...enriched.filter((c) => !c.isExpired),
      // Lomba kedaluwarsa di akhir, yang paling baru selesai lebih dulu
      ...(query.includeExpired
        ? enriched.filter((c) => c.isExpired).reverse()
        : []),
    ];

    const filtered = ordered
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
        if (query.urgentOnly && !c.isUrgent) {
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
      })
      .map((c) => ({ ...c, isSaved: savedIds.has(c.id) }));

    return paginate(filtered, query.page, query.limit);
  }

  /** US-03: Quick Filter Chips (hanya menghitung lomba aktif) */
  async getCategoriesSummary() {
    const active = await this.findActive();
    const counts = new Map<string, number>();
    for (const row of active) {
      counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
    }
    const categories = [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    return {
      total: active.length,
      categories: [{ name: 'Semua', count: active.length }, ...categories],
    };
  }

  private async findRow(id: number) {
    const [comp] = await this.db
      .select()
      .from(schema.competitions)
      .where(eq(schema.competitions.id, id))
      .limit(1);
    if (!comp) {
      throw new NotFoundException(`Lomba dengan ID ${id} tidak ditemukan`);
    }
    return comp;
  }

  /** US-03: Detail Lomba (/lomba/:id) */
  async findOne(id: number, viewer: AuthUser | null = null) {
    const comp = await this.findRow(id);
    const isSaved = viewer
      ? (await this.savedIdsOf(viewer.id)).has(comp.id)
      : false;
    return { ...this.enrichWithUrgency(comp), isSaved };
  }

  /**
   * Detail Lomba & Buat Tim: kandidat rekan tim yang cocok dengan `query.skills`
   * (atau `requiredSkills` bawaan lomba) dan `query.role`, diurutkan berdasarkan
   * ketersediaan, matchScore, dan reputasi.
   */
  async findRecommendedPartners(
    competitionId: number,
    viewer: AuthUser,
    query: RecommendationsQuery,
  ) {
    const competition = await this.findRow(competitionId);
    const candidates = await this.db
      .select()
      .from(schema.users)
      .where(ne(schema.users.id, viewer.id));

    const hasCustomSkills = Boolean(query.skills && query.skills.length > 0);
    const activeSkills = hasCustomSkills
      ? query.skills!
      : competition.requiredSkills;
    const reqSkillsLower = activeSkills.map((s) => s.toLowerCase());
    const roleLower = query.role?.toLowerCase();

    const recommendations = candidates
      .filter((u) => {
        if (query.openOnly && !u.openToCollaborate) return false;
        if (roleLower && !(u.roleTitle ?? '').toLowerCase().includes(roleLower)) {
          return false;
        }
        return true;
      })
      .map((u) => {
        const matchedSkills = u.skills.filter((skill) =>
          reqSkillsLower.some(
            (req) =>
              req.includes(skill.toLowerCase()) ||
              skill.toLowerCase().includes(req),
          ),
        );
        const matchedReqCount = reqSkillsLower.filter((req) =>
          u.skills.some(
            (skill) =>
              req.includes(skill.toLowerCase()) ||
              skill.toLowerCase().includes(req),
          ),
        ).length;
        const skillRatio =
          reqSkillsLower.length > 0
            ? matchedReqCount / reqSkillsLower.length
            : 0.5;
        const availabilityBonus = u.openToCollaborate ? 20 : 0;
        const reputationBonus = (Number(u.reputationScore) / 5) * 20;
        const matchScore = Math.min(
          100,
          Math.round(skillRatio * 60 + availabilityBonus + reputationBonus),
        );
        return { ...toPublicUser(u), matchedSkills, matchScore };
      })
      .filter((u) => !hasCustomSkills || u.matchedSkills.length > 0)
      .sort((a, b) => {
        if (a.openToCollaborate !== b.openToCollaborate) {
          return a.openToCollaborate ? -1 : 1;
        }
        if (b.matchScore !== a.matchScore) {
          return b.matchScore - a.matchScore;
        }
        return b.reputationScore - a.reputationScore;
      })
      .slice(0, query.limit);

    return {
      competition: {
        id: competition.id,
        title: competition.title,
        category: competition.category,
        requiredSkills: competition.requiredSkills,
      },
      appliedFilters: {
        skills: activeSkills,
        role: query.role ?? null,
      },
      recommendations,
    };
  }

  async create(dto: CreateCompetitionDto, user: AuthUser) {
    const [created] = await this.db
      .insert(schema.competitions)
      .values({
        title: dto.title,
        organizer: dto.organizer,
        category: dto.category,
        level: dto.level,
        description: dto.description,
        requirements: dto.requirements,
        requiredSkills: dto.requiredSkills,
        prizePool: dto.prizePool ?? null,
        registrationUrl: dto.registrationUrl ?? null,
        posterUrl: dto.posterUrl ?? null,
        deadline: new Date(dto.deadline),
        teamSizeMin: dto.teamSizeMin,
        teamSizeMax: dto.teamSizeMax,
        createdById: user.id,
      })
      .returning();
    return this.enrichWithUrgency(created);
  }

  async update(id: number, dto: UpdateCompetitionDto, user: AuthUser) {
    const existing = await this.findRow(id);
    await this.authorization.authorize(
      CompetitionPolicy,
      'manage',
      user,
      existing,
    );

    // Lomba yang sudah selesai sudah membuka Rapor Kolaborasi; deadline-nya dibekukan
    if (dto.deadline !== undefined && isExpired(existing.deadline)) {
      throw new ConflictException(
        'Deadline lomba yang sudah selesai tidak dapat diubah',
      );
    }

    const teamSizeMin = dto.teamSizeMin ?? existing.teamSizeMin;
    const teamSizeMax = dto.teamSizeMax ?? existing.teamSizeMax;
    if (teamSizeMin > teamSizeMax) {
      throw new BadRequestException(
        'teamSizeMax harus lebih besar atau sama dengan teamSizeMin',
      );
    }

    const { deadline, ...rest } = dto;
    const [updated] = await this.db
      .update(schema.competitions)
      .set({
        ...rest,
        ...(deadline ? { deadline: new Date(deadline) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.competitions.id, id))
      .returning();
    return this.enrichWithUrgency(updated);
  }

  async remove(id: number, user: AuthUser) {
    const existing = await this.findRow(id);
    await this.authorization.authorize(
      CompetitionPolicy,
      'manage',
      user,
      existing,
    );

    // Menghapus lomba akan ikut menghapus undangan (riwayat tim) & melepas
    // Rapor Kolaborasi dari lombanya, jadi hanya lomba tanpa tim yang boleh dihapus
    if (isExpired(existing.deadline)) {
      throw new ConflictException(
        'Lomba yang sudah selesai tidak dapat dihapus karena menjadi riwayat kolaborasi mahasiswa',
      );
    }
    const [team] = await this.db
      .select({ id: schema.invitations.id })
      .from(schema.invitations)
      .where(
        and(
          eq(schema.invitations.competitionId, id),
          eq(schema.invitations.status, 'accepted'),
        ),
      )
      .limit(1);
    if (team) {
      throw new ConflictException(
        'Lomba ini sudah memiliki tim yang terbentuk sehingga tidak dapat dihapus',
      );
    }

    await this.db
      .delete(schema.competitions)
      .where(eq(schema.competitions.id, id));
    return { message: `Lomba dengan ID ${id} berhasil dihapus` };
  }

  /** US-02: Simpan lomba (bookmark) */
  async saveCompetition(userId: number, competitionId: number) {
    await this.findRow(competitionId);
    const [saved] = await this.db
      .insert(schema.savedCompetitions)
      .values({ userId, competitionId })
      .onConflictDoNothing()
      .returning();
    return {
      message: saved ? 'Lomba berhasil disimpan' : 'Lomba sudah tersimpan',
      competitionId,
      isSaved: true,
    };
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
    return {
      message: 'Lomba dihapus dari daftar tersimpan',
      competitionId,
      isSaved: false,
    };
  }

  /** US-02: Daftar lomba tersimpan (deadline terdekat di atas, kedaluwarsa di akhir) */
  async findSavedByUser(userId: number) {
    const now = Date.now();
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

    const items = rows.map((r) => ({
      savedId: r.savedId,
      savedAt: r.savedAt,
      ...this.enrichWithUrgency(r.competition, now),
      isSaved: true,
    }));
    return [
      ...items.filter((c) => !c.isExpired),
      ...items.filter((c) => c.isExpired).reverse(),
    ];
  }
}
