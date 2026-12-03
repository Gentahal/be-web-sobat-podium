import { describe, expect, it } from 'vitest';
import { withUrgency } from './urgency.js';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('withUrgency (FR-3 Countdown Timer)', () => {
  const now = Date.UTC(2026, 10, 16, 7, 0, 0);

  it('marks competitions with deadline < 3 days as urgent (red)', () => {
    const enriched = withUrgency({ deadline: new Date(now + 2 * DAY_MS) }, now);
    expect(enriched.isUrgent).toBe(true);
    expect(enriched.isExpired).toBe(false);
    expect(enriched.urgencyColor).toBe('red');
    expect(enriched.daysRemaining).toBe(2);
    expect(enriched.hoursRemaining).toBe(48);
  });

  it('marks competitions with deadline >= 3 days as non-urgent (goldenrod)', () => {
    const enriched = withUrgency({ deadline: new Date(now + 7 * DAY_MS) }, now);
    expect(enriched.isUrgent).toBe(false);
    expect(enriched.urgencyColor).toBe('goldenrod');
    expect(enriched.daysRemaining).toBe(7);
  });

  it('marks competitions past their deadline as expired (gray), never urgent', () => {
    const enriched = withUrgency({ deadline: new Date(now - DAY_MS) }, now);
    expect(enriched.isExpired).toBe(true);
    expect(enriched.isUrgent).toBe(false);
    expect(enriched.urgencyColor).toBe('gray');
    expect(enriched.daysRemaining).toBe(0);
  });
});
