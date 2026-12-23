import { describe, expect, it } from 'vitest';
import { recommendationsQuerySchema, updateCompetitionSchema } from './competitions.schemas.js';
import { CompetitionsService } from './competitions.service.js';

function makeMockService(competition: Record<string, unknown>, users: Record<string, unknown>[]) {
  let call = 0;
  const db = {
    select: () => ({
      from: () => ({
        where: () => {
          call += 1;
          if (call === 1) {
            return { limit: async () => [competition] };
          }
          return Promise.resolve(users);
        },
      }),
    }),
  };
  return new CompetitionsService(db as never, {} as never);
}

describe('GET /lomba/:id/recommendations custom skills & role filter', () => {
  it('allows optional fields to be cleared while rejecting invalid URLs', () => {
    expect(updateCompetitionSchema.parse({ prizePool: null, registrationUrl: null, posterUrl: null }))
      .toEqual({ prizePool: null, registrationUrl: null, posterUrl: null });
    expect(updateCompetitionSchema.safeParse({ registrationUrl: 'invalid' }).success).toBe(false);
  });
  it('parses comma-separated skills and role query params', () => {
    const parsed = recommendationsQuerySchema.parse({
      skills: 'React, Figma , React',
      role: ' Hacker ',
      openOnly: 'true',
      limit: '5',
    });
    expect(parsed).toEqual({
      skills: ['React', 'Figma'],
      role: 'Hacker',
      openOnly: true,
      limit: 5,
    });
  });

  it('filters by custom skills and role and recalculates matchScore', async () => {
    const comp = {
      id: 1,
      title: 'GEMASTIK',
      category: 'UI/UX',
      requiredSkills: ['UI/UX Design', 'Figma'],
    };
    const users = [
      {
        id: 2,
        name: 'Raka',
        email: 'raka@test.ac.id',
        passwordHash: 'x',
        role: 'student',
        faculty: 'FIF',
        major: 'IF',
        roleTitle: 'Hacker / Fullstack',
        skills: ['React', 'TypeScript'],
        portfolioLinks: {},
        openToCollaborate: true,
        reputationScore: '5.00',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 3,
        name: 'Dimas',
        email: 'dimas@test.ac.id',
        passwordHash: 'x',
        role: 'student',
        faculty: 'FIK',
        major: 'DKV',
        roleTitle: 'Hipster / UI/UX',
        skills: ['Figma', 'UI/UX Design'],
        portfolioLinks: {},
        openToCollaborate: true,
        reputationScore: '5.00',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    const service = makeMockService(comp, users);
    const res = await service.findRecommendedPartners(
      1,
      { id: 99 } as never,
      recommendationsQuerySchema.parse({ skills: 'React,Figma', role: 'Hacker' }),
    );

    expect(res.appliedFilters).toEqual({
      skills: ['React', 'Figma'],
      role: 'Hacker',
    });
    expect(res.recommendations).toHaveLength(1);
    expect(res.recommendations[0].id).toBe(2);
    expect(res.recommendations[0].matchedSkills).toEqual(['React']);
    // 1/2 skills (30) + open (20) + rep 5/5 (20) = 70
    expect(res.recommendations[0].matchScore).toBe(70);
  });
});
