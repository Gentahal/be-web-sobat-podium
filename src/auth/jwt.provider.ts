import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import { toAuthUser, type AuthUser } from '../common/user.serializer.js';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';

/**
 * Memverifikasi header `Authorization: Bearer <accessToken>` (JWT HS256 yang
 * ditandatangani dengan JWT_SECRET) dan memuat user dari database.
 * Token milik user yang sudah dihapus otomatis ditolak (401).
 */
@Injectable()
export class JwtAuth extends JwtBearerProvider<AuthUser> {
  constructor(
    @InjectDrizzle() private readonly db: DrizzleDb,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async validate({ sub }: JwtClaims) {
    const id = Number(sub);
    if (!Number.isInteger(id) || id <= 0) {
      return null;
    }
    const [user] = await this.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, id))
      .limit(1);
    return user ? toAuthUser(user) : null;
  }
}
