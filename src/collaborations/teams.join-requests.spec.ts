import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CollaborationsService } from './collaborations.service.js';
import {
  createJoinRequestSchema,
  listTeamsQuerySchema,
  respondJoinRequestSchema,
} from './teams.schemas.js';

function mockServiceWithTeam(team: Record<string, unknown> | null) {
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => (team ? [team] : []),
        }),
      }),
    }),
  };
  return new CollaborationsService(db as never);
}

describe('Teams Join Requests (two-way recruitment)', () => {
  it('validates list, create, and respond schemas', () => {
    expect(listTeamsQuerySchema.parse({ competitionId: '5' })).toEqual({
      competitionId: 5,
      status: 'recruiting',
    });
    expect(
      createJoinRequestSchema.parse({
        role: 'Hacker / Frontend',
        message: 'Halo, saya siap membantu frontend dan integrasi API.',
      }),
    ).toEqual({
      role: 'Hacker / Frontend',
      message: 'Halo, saya siap membantu frontend dan integrasi API.',
    });
    expect(respondJoinRequestSchema.parse({ status: 'accepted' })).toEqual({
      status: 'accepted',
    });
  });

  it('rejects leader applying to own team and locked teams', async () => {
    const leaderTeam = { id: 1, leaderId: 10, competitionId: 2, status: 'recruiting' };
    const service = mockServiceWithTeam(leaderTeam);

    await expect(
      service.createJoinRequest(
        { id: 10 } as never,
        1,
        { role: 'Hacker', message: 'Saya mau gabung ke tim sendiri.' },
      ),
    ).rejects.toThrow(BadRequestException);

    const lockedService = mockServiceWithTeam({ ...leaderTeam, status: 'locked' });
    await expect(
      lockedService.createJoinRequest(
        { id: 11 } as never,
        1,
        { role: 'Hacker', message: 'Saya mau melamar ke tim yang terkunci.' },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('forbids non-leader from responding to join requests', async () => {
    const service = mockServiceWithTeam({
      id: 1,
      leaderId: 10,
      competitionId: 2,
      status: 'recruiting',
    });

    await expect(
      service.respondJoinRequest({ id: 99 } as never, 1, 7, 'accepted'),
    ).rejects.toThrow(ForbiddenException);
  });
});
