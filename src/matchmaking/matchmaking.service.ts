import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { toPublicUser, type AuthUser } from '../common/user.serializer.js';
import { users } from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import type { MatchmakingQuery } from './matchmaking.schemas.js';

/** Filter kosong, "semua", atau "all" berarti tidak menyaring apa pun. */
function isActive(value?: string): value is string {
  return Boolean(value) && !['semua', 'all'].includes(value!.toLowerCase());
}

/** Pola LIKE "mengandung teks"; %, _ dan \ dianggap huruf biasa. */
function contains(text: string) {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}

/** Benar bila salah satu skill mahasiswa mengandung teks yang dicari. */
function hasSkill(text: string) {
  return sql`exists (
    select 1 from jsonb_array_elements_text(${users.skills}) as skill
    where skill ilike ${contains(text)}
  )`;
}

@Injectable()
export class MatchmakingService {
  constructor(@InjectDrizzle() private readonly db: DrizzleDb) {}

  /** Direktori mahasiswa: disaring dan dibagi per halaman oleh database. */
  async findAll(query: MatchmakingQuery, viewer: AuthUser) {
    const { page, limit } = query;
    const where = this.buildWhere(query, viewer.id);

    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(users)
        .where(where)
        .orderBy(
          desc(users.openToCollaborate),
          desc(users.reputationScore),
          asc(users.id), // urutan tetap bila skor sama, agar halaman tidak tumpang tindih
        )
        .limit(limit)
        .offset((page - 1) * limit),
      this.db.select({ total: count() }).from(users).where(where),
    ]);

    return {
      data: rows.map((user) => toPublicUser(user)), // tanpa email & NIM
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  /** Pilihan fakultas, skill, dan peran untuk filter di frontend. */
  async getFilterOptions() {
    const rows = await this.db
      .select({
        faculty: users.faculty,
        skills: users.skills,
        roleTitle: users.roleTitle,
      })
      .from(users);

    const faculties = new Set<string>();
    const skills = new Map<string, string>(); // kunci huruf kecil, agar "figma" dan "Figma" jadi satu
    const roles = new Set<string>();

    for (const user of rows) {
      faculties.add(user.faculty);
      if (user.roleTitle) roles.add(user.roleTitle);
      for (const skill of user.skills) {
        const key = skill.toLowerCase();
        if (!skills.has(key)) skills.set(key, skill);
      }
    }

    return {
      faculties: [...faculties].sort(),
      skills: [...skills.values()].sort((a, b) => a.localeCompare(b)),
      roleGroups: ['Hustler', 'Hacker', 'Hipster'],
      roles: [...roles].sort(),
    };
  }

  /** Menyusun syarat WHERE dari filter yang dipilih pengguna. */
  private buildWhere(query: MatchmakingQuery, viewerId: number) {
    // Diri sendiri tidak ditampilkan
    const conditions: (SQL | undefined)[] = [ne(users.id, viewerId)];

    if (query.openOnly) {
      conditions.push(eq(users.openToCollaborate, true));
    }
    if (isActive(query.faculty)) {
      conditions.push(ilike(users.faculty, contains(query.faculty)));
    }
    if (isActive(query.role)) {
      conditions.push(ilike(users.roleTitle, contains(query.role)));
    }
    if (isActive(query.skill)) {
      conditions.push(hasSkill(query.skill));
    }
    if (query.search) {
      const pattern = contains(query.search);
      conditions.push(
        or(
          ilike(users.name, pattern),
          ilike(users.faculty, pattern),
          ilike(users.major, pattern),
          ilike(users.roleTitle, pattern),
          ilike(users.bio, pattern),
          hasSkill(query.search),
        ),
      );
    }

    return and(...conditions);
  }
}
