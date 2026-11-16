import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) {
    return false;
  }
  const keyBuffer = Buffer.from(key, 'hex');
  const derivedKey = scryptSync(password, salt, 64);
  return (
    keyBuffer.length === derivedKey.length &&
    timingSafeEqual(keyBuffer, derivedKey)
  );
}

export function createSimpleToken(userId: number, email: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, email, iat: Date.now() }),
  ).toString('base64url');
  return `sp_${payload}`;
}

export function parseSimpleToken(
  token: string,
): { sub: number; email: string } | null {
  if (!token.startsWith('sp_')) {
    return null;
  }
  try {
    const raw = Buffer.from(token.slice(3), 'base64url').toString('utf8');
    const parsed = JSON.parse(raw) as { sub?: unknown; email?: unknown };
    if (typeof parsed.sub === 'number' && typeof parsed.email === 'string') {
      return { sub: parsed.sub, email: parsed.email };
    }
    return null;
  } catch {
    return null;
  }
}

