import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser, UserRow } from '../common/user.serializer.js';
import type { DrizzleDb } from '../database/types.js';
import { matchmakingQuerySchema } from './matchmaking.schemas.js';
import { MatchmakingService } from './matchmaking.service.js';

const viewer = { id: 1 } as AuthUser;

const raka = {
  id: 3,
  name: 'Raka Aditya',
  email: 'raka@student.ac.id',
  passwordHash: 'hash',
  nim: '130122003',
  faculty: 'Fakultas Informatika (FIF)',
  roleTitle: 'Hacker / Fullstack Engineer',
  skills: ['React', 'figma'],
  openToCollaborate: true,
  reputationScore: '4.80',
} as UserRow;

const nadia = {
  ...raka,
  id: 4,
  name: 'Nadia Kusuma',
  roleTitle: null,
  skills: ['Figma', 'Python'],
} as UserRow;

// Database palsu: mencatat where/limit/offset yang diminta service
const whereMock = vi.fn();
const limitMock = vi.fn();
const offsetMock = vi.fn();

function createService(rows: UserRow[], total = rows.length) {
  offsetMock.mockResolvedValue(rows);
  limitMock.mockReturnValue({ offset: offsetMock });

  const db = {
    select: (fields?: { total?: unknown }) => ({
      from: () => {
        // Query filter options: select(...).from(users) langsung di-await
        if (fields && !fields.total) return Promise.resolve(rows);
        return {
          where: (condition: SQL) => {
            whereMock(condition);
            return fields?.total
              ? Promise.resolve([{ total }])
              : { orderBy: () => ({ limit: limitMock }) };
          },
        };
      },
    }),
  } as unknown as DrizzleDb;

  return new MatchmakingService(db);
}

/** Mengubah syarat WHERE menjadi teks SQL dan parameternya. */
function getWhere() {
  return new PgDialect().sqlToQuery(whereMock.mock.calls[0][0] as SQL);
}

describe('MatchmakingService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('tidak mengirim email, NIM, dan password mahasiswa lain', async () => {
    // Arrange
    const service = createService([raka]);
    const query = matchmakingQuerySchema.parse({});

    // Act
    const result = await service.findAll(query, viewer);

    // Assert
    expect(result.data[0]).toMatchObject({ id: 3, name: 'Raka Aditya' });
    expect(result.data[0]).not.toHaveProperty('email');
    expect(result.data[0]).not.toHaveProperty('nim');
    expect(result.data[0]).not.toHaveProperty('passwordHash');
  });

  it('mengambil halaman yang diminta saja dari database', async () => {
    const service = createService([raka], 25);
    const query = matchmakingQuerySchema.parse({ page: '3', limit: '10' });

    const result = await service.findAll(query, viewer);

    expect(limitMock).toHaveBeenCalledWith(10);
    expect(offsetMock).toHaveBeenCalledWith(20);
    expect(result.meta).toEqual({
      page: 3,
      limit: 10,
      total: 25,
      totalPages: 3,
    });
  });

  it('tanpa filter hanya mengecualikan diri sendiri', async () => {
    const service = createService([raka]);
    const query = matchmakingQuerySchema.parse({
      faculty: 'Semua',
      role: 'all',
    });

    await service.findAll(query, viewer);

    expect(getWhere().params).toEqual([viewer.id]);
  });

  it('meneruskan semua filter ke database sebagai parameter', async () => {
    const service = createService([raka]);
    const query = matchmakingQuerySchema.parse({
      faculty: 'FIF',
      role: 'Hacker',
      skill: 'React',
      openOnly: 'true',
    });

    await service.findAll(query, viewer);

    const where = getWhere();
    expect(where.params).toEqual([
      viewer.id,
      true,
      '%FIF%',
      '%Hacker%',
      '%React%',
    ]);
    expect(where.sql).not.toContain('Hacker'); // aman dari SQL Injection
  });

  it('memperlakukan % dan _ pada pencarian sebagai huruf biasa', async () => {
    const service = createService([]);
    const query = matchmakingQuerySchema.parse({ search: '50%_a' });

    await service.findAll(query, viewer);

    expect(getWhere().params).toContain('%50\\%\\_a%');
  });

  it('menggabungkan skill yang sama walau beda huruf besar-kecil', async () => {
    const service = createService([raka, nadia]);

    const result = await service.getFilterOptions();

    expect(result.skills).toEqual(['figma', 'Python', 'React']);
    expect(result.faculties).toEqual(['Fakultas Informatika (FIF)']);
    expect(result.roles).toEqual(['Hacker / Fullstack Engineer']);
  });
});
