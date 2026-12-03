import type * as schema from '../database/schema.js';

export type CompetitionRow = typeof schema.competitions.$inferSelect;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** FR-3: deadline tersisa < 3 hari dianggap mendesak (countdown merah) */
export const URGENT_THRESHOLD_MS = 3 * DAY_MS;

export function isExpired(deadline: Date, now = Date.now()): boolean {
  return new Date(deadline).getTime() <= now;
}

/**
 * FR-3: Menghitung sisa waktu menuju deadline (untuk Countdown Timer)
 * dan indikator urgensi (< 3 hari = merah).
 */
export function withUrgency<T extends { deadline: Date }>(
  comp: T,
  now = Date.now(),
) {
  const diffMs = new Date(comp.deadline).getTime() - now;
  const expired = diffMs <= 0;
  const isUrgent = !expired && diffMs < URGENT_THRESHOLD_MS;
  return {
    ...comp,
    daysRemaining: Math.max(0, Math.ceil(diffMs / DAY_MS)),
    hoursRemaining: Math.max(0, Math.ceil(diffMs / HOUR_MS)),
    isUrgent,
    isExpired: expired,
    urgencyColor: expired ? 'gray' : isUrgent ? 'red' : 'goldenrod',
  } as const;
}
