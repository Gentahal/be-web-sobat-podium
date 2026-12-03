/** Kode error PostgreSQL untuk pelanggaran unique constraint */
const UNIQUE_VIOLATION = '23505';

/** Drizzle membungkus error driver (DrizzleQueryError.cause) */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    if (
      typeof current === 'object' &&
      'code' in current &&
      (current as { code?: unknown }).code === UNIQUE_VIOLATION
    ) {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
