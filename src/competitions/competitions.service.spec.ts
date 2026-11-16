import { describe, expect, it, vi } from 'vitest';
import type { DrizzleDb } from '../database/types.js';
import { CompetitionsService } from './competitions.service.js';

describe('CompetitionsService', () => {
  const mockDb = {
    select: vi.fn(),
  } as unknown as DrizzleDb;

  const service = new CompetitionsService(mockDb);

  it('marks competitions with deadline < 3 days as urgent (red)', () => {
    const now = Date.now();
    const twoDaysLater = new Date(now + 2 * 24 * 60 * 60 * 1000);

    const enriched = service.enrichWithUrgency({
      id: 1,
      title: 'GEMASTIK XVII',
      organizer: 'BPTI',
      category: 'UI/UX',
      level: 'Nasional',
      description: 'Lomba UI/UX Nasional',
      requirements: [],
      requiredSkills: ['Figma'],
      prizePool: 'Rp 30.000.000',
      registrationUrl: null,
      posterUrl: null,
      deadline: twoDaysLater,
      teamSizeMin: 3,
      teamSizeMax: 3,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(enriched.isUrgent).toBe(true);
    expect(enriched.urgencyColor).toBe('red');
    expect(enriched.daysRemaining).toBe(2);
  });

  it('marks competitions with deadline >= 3 days as non-urgent (goldenrod)', () => {
    const now = Date.now();
    const sevenDaysLater = new Date(now + 7 * 24 * 60 * 60 * 1000);

    const enriched = service.enrichWithUrgency({
      id: 2,
      title: 'INBCC',
      organizer: 'FEB UI',
      category: 'Business Case',
      level: 'Nasional',
      description: 'Lomba Business Case Nasional',
      requirements: [],
      requiredSkills: ['Pitching'],
      prizePool: 'Rp 20.000.000',
      registrationUrl: null,
      posterUrl: null,
      deadline: sevenDaysLater,
      teamSizeMin: 3,
      teamSizeMax: 3,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(enriched.isUrgent).toBe(false);
    expect(enriched.urgencyColor).toBe('goldenrod');
    expect(enriched.daysRemaining).toBe(7);
  });
});

