import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import {
  createSimpleToken,
  hashPassword,
  parseSimpleToken,
  verifyPassword,
} from '../common/password.util.js';
import * as schema from '../database/schema.js';
import type { DrizzleDb } from '../database/types.js';
import type { LoginDto, SignupDto } from './auth.schemas.js';

@Injectable()
export class AuthService {
  constructor(@InjectDrizzle() private readonly db: DrizzleDb) {}

  private sanitizeUser(user: typeof schema.users.$inferSelect) {
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return {
      ...safeUser,
      reputationScore: Number(user.reputationScore),
    };
  }

  async signup(dto: SignupDto) {
    const existing = await this.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, dto.email.toLowerCase()))
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException('Email sudah terdaftar');
    }

    const [created] = await this.db
      .insert(schema.users)
      .values({
        name: dto.name,
        email: dto.email.toLowerCase(),
        passwordHash: hashPassword(dto.password),
        faculty: dto.faculty,
        major: dto.major ?? null,
        nim: dto.nim ?? null,
        roleTitle: dto.roleTitle ?? 'Mahasiswa',
        skills: dto.skills ?? [],
        avatarUrl: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(dto.name)}`,
      })
      .returning();

    const token = createSimpleToken(created.id, created.email);
    return {
      message: 'Registrasi berhasil',
      token,
      user: this.sanitizeUser(created),
    };
  }

  async login(dto: LoginDto) {
    const [user] = await this.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, dto.email.toLowerCase()))
      .limit(1);

    if (!user || !verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Email atau password salah');
    }

    const token = createSimpleToken(user.id, user.email);
    return {
      message: 'Login berhasil',
      token,
      user: this.sanitizeUser(user),
    };
  }

  async getMeFromToken(authHeader?: string) {
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token autentikasi tidak ditemukan');
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const payload = parseSimpleToken(token);
    if (!payload) {
      throw new UnauthorizedException('Token autentikasi tidak valid');
    }

    const [user] = await this.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, payload.sub))
      .limit(1);

    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan');
    }

    return this.sanitizeUser(user);
  }
}

