import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthenticationModule, type Duration } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { DrizzleModule } from '@nestjs/drizzle';
import { createObserveModule } from '@nestjs/observe';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { drizzle } from 'drizzle-orm/node-postgres';
import { AppController } from './app.controller.js';
import { AuthModule } from './auth/auth.module.js';
import { CollaborationsModule } from './collaborations/collaborations.module.js';
import { CompetitionsModule } from './competitions/competitions.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import * as schema from './database/schema.js';
import { InvitationsModule } from './invitations/invitations.module.js';
import { MatchmakingModule } from './matchmaking/matchmaking.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { UsersModule } from './users/users.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        drizzle,
        connection:
          configService.get<string>('DATABASE_URL') ??
          'postgresql://localhost:5432/sobatpodium',
        schema,
      }),
    }),
    // Global guard: semua route wajib login kecuali yang diberi @Public()
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const key = config.get<string>('JWT_SECRET');
        if (!key) {
          throw new Error(
            'JWT_SECRET belum diset di .env (buat dengan: openssl rand -base64 32)',
          );
        }
        return {
          accessToken: {
            key,
            issuer: config.get<string>('JWT_ISSUER') ?? 'sobatpodium-api',
            audience: config.get<string>('JWT_AUDIENCE') ?? 'sobatpodium-web',
            ttl: config.get<Duration>('JWT_ACCESS_TTL') ?? '1h',
          },
          refreshToken: {
            ttl: config.get<Duration>('JWT_REFRESH_TTL') ?? '30d',
            absoluteTtl: '90d',
          },
        };
      },
    }),
    // Global guard: setiap route wajib mendeklarasikan @Can(...) / @Can.Anyone() / @Public()
    AuthorizationModule.forRoot(),
    // Rate limiting global (100 request/menit/IP); endpoint auth lebih ketat
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 100 }],
    }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'be-web-sobat-podium',
    }),
    CollaborationsModule,
    AuthModule,
    MatchmakingModule, // sebelum UsersModule: /users/filters harus dicek lebih dulu dari /users/:id
    UsersModule,
    CompetitionsModule,
    InvitationsModule,
    ReviewsModule,
    DashboardModule,
  ],
  controllers: [AppController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
