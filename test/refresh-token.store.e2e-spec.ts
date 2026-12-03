/**
 * Uji kontrak resmi @nestjs/authentication untuk DrizzleRefreshTokenStore
 * (termasuk kasus konkurensi / deteksi pencurian token).
 * Membutuhkan DATABASE_URL ke database test yang sudah di-migrate.
 */
import { AuthenticationStorage } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { DrizzleRefreshTokenStore } from '../src/auth/refresh-token.store.js';
import * as schema from '../src/database/schema.js';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema });

const cases = authenticationStoreContract(
  () => {
    const storage = {
      registerSource: () => undefined,
    } as unknown as AuthenticationStorage;
    return { refreshTokens: new DrizzleRefreshTokenStore(db, storage) };
  },
  { contracts: ['refreshTokens'], concurrent: true },
);

describe('DrizzleRefreshTokenStore (kontrak @nestjs/authentication)', () => {
  afterAll(async () => {
    await pool.end();
  });

  for (const testCase of cases) {
    it(testCase.name, () => testCase.run());
  }
});
