import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuth } from './jwt.provider.js';
import { DrizzleRefreshTokenStore } from './refresh-token.store.js';

@Module({
  controllers: [AuthController],
  providers: [AuthService, JwtAuth, DrizzleRefreshTokenStore],
})
export class AuthModule {}
