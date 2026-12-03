import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import { toAuthUser, type UserRow } from '../common/user.serializer.js';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import type { LoginDto, SignupDto } from './auth.schemas.js';

@Injectable()
export class AuthService {
  constructor(
    @InjectDrizzle() private readonly db: DrizzleDb,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  private async issueSession(user: UserRow, message: string) {
    const { accessToken, refreshToken, expiresIn } = await this.tokens.issue(
      String(user.id),
      { method: 'password', claims: { amr: ['pwd'] } },
    );
    return {
      message,
      /** Alias `accessToken` agar kompatibel dengan frontend lama */
      token: accessToken,
      accessToken,
      refreshToken,
      tokenType: 'Bearer' as const,
      expiresIn,
      user: toAuthUser(user),
    };
  }

  /** US-01: Sign Up */
  async signup(dto: SignupDto) {
    const email = dto.email.toLowerCase();
    const [existing] = await this.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);

    if (existing) {
      throw new ConflictException('Email sudah terdaftar');
    }

    const [created] = await this.db
      .insert(schema.users)
      .values({
        name: dto.name,
        email,
        passwordHash: await this.passwordHasher.hash(dto.password),
        faculty: dto.faculty,
        major: dto.major ?? null,
        nim: dto.nim ?? null,
        roleTitle: dto.roleTitle ?? 'Mahasiswa',
        skills: [...new Set(dto.skills ?? [])],
        avatarUrl: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(dto.name)}`,
      })
      .onConflictDoNothing({ target: schema.users.email })
      .returning();

    if (!created) {
      throw new ConflictException('Email sudah terdaftar');
    }

    return this.issueSession(created, 'Registrasi berhasil');
  }

  /** US-01: Login */
  async login(dto: LoginDto) {
    const [user] = await this.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, dto.email.toLowerCase()))
      .limit(1);

    // verify() tetap dijalankan walau email tidak ada (anti timing attack)
    const valid = await this.passwordHasher.verify(
      dto.password,
      user?.passwordHash,
    );
    if (!user || !valid) {
      throw new UnauthorizedException('Email atau password salah');
    }

    return this.issueSession(user, 'Login berhasil');
  }

  /** Menukar refresh token dengan pasangan token baru (rotasi). */
  async refresh(refreshToken: string) {
    const pair = await this.tokens.refresh(refreshToken);
    return {
      token: pair.accessToken,
      accessToken: pair.accessToken,
      refreshToken: pair.refreshToken,
      tokenType: 'Bearer' as const,
      expiresIn: pair.expiresIn,
    };
  }

  /** US-01: Logout — mencabut refresh token perangkat ini. */
  async logout(refreshToken: string) {
    await this.tokens.revoke(refreshToken);
    return { message: 'Logout berhasil' };
  }

  /** Logout dari semua perangkat. */
  async logoutAll(userId: number) {
    await this.tokens.revokeAll(String(userId));
    return { message: 'Berhasil logout dari semua perangkat' };
  }
}
