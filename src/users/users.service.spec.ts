import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { PasswordHasher, TokenService } from '@nestjs/authentication';
import { describe, expect, it, vi } from 'vitest';
import type { CollaborationsService } from '../collaborations/collaborations.service.js';
import type { AuthUser, UserRow } from '../common/user.serializer.js';
import type { DrizzleDb } from '../database/types.js';
import { UsersService } from './users.service.js';

const mockUserRow: UserRow = {
  id: 1,
  name: 'Dimas Pratama',
  email: 'dimas@student.ac.id',
  passwordHash: 'hashed_old_password',
  role: 'student',
  nim: '130122001',
  faculty: 'Fakultas Industri Kreatif (FIK)',
  major: 'Desain Komunikasi Visual',
  roleTitle: 'Hipster / UI/UX Designer',
  bio: 'Fokus di UI/UX Design.',
  avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Dimas',
  skills: ['UI/UX Design', 'Figma'],
  portfolioLinks: { github: 'https://github.com/dimasui' },
  openToCollaborate: true,
  reputationScore: '4.90',
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

const mockAuthUser: AuthUser = {
  id: 1,
  name: 'Dimas Pratama',
  email: 'dimas@student.ac.id',
  role: 'student',
  nim: '130122001',
  faculty: 'Fakultas Industri Kreatif (FIK)',
  major: 'Desain Komunikasi Visual',
  roleTitle: 'Hipster / UI/UX Designer',
  bio: 'Fokus di UI/UX Design.',
  avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Dimas',
  skills: ['UI/UX Design', 'Figma'],
  portfolioLinks: { github: 'https://github.com/dimasui' },
  openToCollaborate: true,
  reputationScore: 4.9,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
};

function createServiceHarness(options?: {
  activeMembershipsCount?: number;
  verifyResult?: boolean;
}) {
  const activeMembershipsCount = options?.activeMembershipsCount ?? 0;
  const verifyResult = options?.verifyResult ?? true;

  const returningMock = vi.fn().mockResolvedValue([mockUserRow]);
  const updateWhereMock = vi.fn().mockReturnValue({ returning: returningMock });
  const updateSetMock = vi.fn().mockReturnValue({ where: updateWhereMock });
  const updateMock = vi.fn().mockReturnValue({ set: updateSetMock });

  const selectMock = vi.fn().mockImplementation((fields?: unknown) => {
    if (fields) {
      return {
        from: () => ({
          innerJoin: () => ({
            leftJoin: () => ({
              where: () => ({
                orderBy: vi.fn().mockResolvedValue([]),
              }),
            }),
          }),
        }),
      };
    }
    return {
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue([mockUserRow]),
        }),
      }),
    };
  });

  const db = {
    select: selectMock,
    update: updateMock,
  } as unknown as DrizzleDb;

  const collaborations = {
    getCollaborationStats: vi.fn().mockResolvedValue({
      activeMembershipsCount,
      completedCompetitionsCount: 2,
    }),
    findTeamsOfUser: vi.fn().mockResolvedValue([]),
  } as unknown as CollaborationsService;

  const passwordHasher = {
    verify: vi.fn().mockResolvedValue(verifyResult),
    hash: vi.fn().mockResolvedValue('hashed_new_password'),
  } as unknown as PasswordHasher;

  const tokens = {
    revokeAll: vi.fn().mockResolvedValue(undefined),
    issue: vi.fn().mockResolvedValue({
      accessToken: 'new_access_token',
      refreshToken: 'new_refresh_token',
      expiresIn: 3600,
    }),
  } as unknown as TokenService;

  const service = new UsersService(db, collaborations, passwordHasher, tokens);

  return {
    service,
    updateMock,
    updateSetMock,
    passwordHasher,
    tokens,
  };
}

describe('UsersService', () => {
  it('hides email and nim when viewing another user profile', async () => {
    const { service } = createServiceHarness({ activeMembershipsCount: 1 });
    const result = await service.findProfile(1, null);

    expect(result.isSelf).toBe(false);
    expect(result.availabilityLocked).toBe(true);
    expect('email' in result).toBe(false);
    expect('nim' in result).toBe(false);
  });

  it('includes email and nim when viewing own profile', async () => {
    const { service } = createServiceHarness();
    const result = await service.findProfile(1, mockAuthUser);

    expect(result.isSelf).toBe(true);
    expect('email' in result && result.email).toBe('dimas@student.ac.id');
    expect('nim' in result && result.nim).toBe('130122001');
  });

  it('deduplicates skills case-insensitively and normalizes empty optional fields to null', async () => {
    const { service, updateSetMock } = createServiceHarness();

    await service.updateProfile(mockAuthUser, {
      skills: ['Figma', 'figma', 'React', 'FIGMA'],
      nim: '',
      avatarUrl: null,
    });

    expect(updateSetMock).toHaveBeenCalledWith(
      expect.objectContaining({
        skills: ['Figma', 'React'],
        nim: null,
        avatarUrl: null,
      }),
    );
  });

  it('skips database update when payload is empty', async () => {
    const { service, updateMock } = createServiceHarness();
    const result = await service.updateProfile(mockAuthUser, {});

    expect(updateMock).not.toHaveBeenCalled();
    expect(result.id).toBe(1);
  });

  it('rejects enabling availability when user is in an active team', async () => {
    const { service } = createServiceHarness({ activeMembershipsCount: 1 });

    await expect(service.setAvailability(mockAuthUser, true)).rejects.toThrow(
      ConflictException,
    );
  });

  it('rejects password change when current password is invalid', async () => {
    const { service, updateMock, tokens } = createServiceHarness({
      verifyResult: false,
    });

    await expect(
      service.changePassword(mockAuthUser, {
        currentPassword: 'wrongPassword1',
        newPassword: 'newPassword123',
      }),
    ).rejects.toThrow(UnauthorizedException);

    expect(updateMock).not.toHaveBeenCalled();
    expect(tokens.revokeAll).not.toHaveBeenCalled();
  });

  it('updates password hash, revokes previous sessions, and issues a fresh token pair', async () => {
    const { service, updateSetMock, tokens } = createServiceHarness({
      verifyResult: true,
    });

    const result = await service.changePassword(mockAuthUser, {
      currentPassword: 'oldPassword1',
      newPassword: 'newPassword123',
    });

    expect(updateSetMock).toHaveBeenCalledWith(
      expect.objectContaining({
        passwordHash: 'hashed_new_password',
      }),
    );
    expect(tokens.revokeAll).toHaveBeenCalledWith('1');
    expect(result).toMatchObject({
      message: 'Password berhasil diperbarui',
      accessToken: 'new_access_token',
      refreshToken: 'new_refresh_token',
      tokenType: 'Bearer',
      expiresIn: 3600,
    });
  });
});