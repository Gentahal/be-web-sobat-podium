import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, isNull, lt } from 'drizzle-orm';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';

/**
 * Penyimpanan refresh token di PostgreSQL (Drizzle) untuk `TokenService`
 * dari @nestjs/authentication. Menggantikan store in-memory agar sesi
 * tetap valid setelah server restart dan bisa dicabut saat logout.
 */
@Injectable()
export class DrizzleRefreshTokenStore implements RefreshTokenStore {
  constructor(
    @InjectDrizzle() private readonly db: DrizzleDb,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const [row] = await this.db
      .select()
      .from(schema.authRefreshTokens)
      .where(eq(schema.authRefreshTokens.id, id))
      .limit(1);
    if (!row) {
      return undefined;
    }
    const record: RefreshTokenRecord = {
      id: row.id,
      familyId: row.familyId,
      userId: row.userId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      familyExpiresAt: row.familyExpiresAt,
    };
    if (row.usedAt) {
      record.usedAt = row.usedAt;
    }
    if (row.claims) {
      record.claims = row.claims;
    }
    return record;
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    // Bersihkan token dari family yang sudah melewati umur maksimalnya
    await this.db
      .delete(schema.authRefreshTokens)
      .where(lt(schema.authRefreshTokens.familyExpiresAt, record.createdAt));

    await this.db.insert(schema.authRefreshTokens).values({
      id: record.id,
      familyId: record.familyId,
      userId: record.userId,
      claims: record.claims ?? null,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      familyExpiresAt: record.familyExpiresAt,
      usedAt: record.usedAt ?? null,
    });
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    // Satu conditional write (compare-and-set) untuk mendeteksi token dicuri
    const updated = await this.db
      .update(schema.authRefreshTokens)
      .set({ usedAt: at })
      .where(
        and(
          eq(schema.authRefreshTokens.id, id),
          isNull(schema.authRefreshTokens.usedAt),
        ),
      )
      .returning({ id: schema.authRefreshTokens.id });
    return updated.length === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.db
      .insert(schema.authRevokedTokenFamilies)
      .values({ familyId })
      .onConflictDoNothing();
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ familyId: schema.authRevokedTokenFamilies.familyId })
      .from(schema.authRevokedTokenFamilies)
      .where(eq(schema.authRevokedTokenFamilies.familyId, familyId))
      .limit(1);
    return Boolean(row);
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    const families = await this.db
      .selectDistinct({ familyId: schema.authRefreshTokens.familyId })
      .from(schema.authRefreshTokens)
      .where(eq(schema.authRefreshTokens.userId, userId));
    if (families.length === 0) {
      return;
    }
    await this.db
      .insert(schema.authRevokedTokenFamilies)
      .values(families.map((f) => ({ familyId: f.familyId })))
      .onConflictDoNothing();
  }
}
