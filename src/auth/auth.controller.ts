import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../common/user.serializer.js';
import {
  loginSchema,
  refreshTokenSchema,
  signupSchema,
  type LoginDto,
  type RefreshTokenDto,
  type SignupDto,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';

/** Batas percobaan untuk endpoint kredensial: 10 request / menit / IP */
const CREDENTIAL_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** US-01 & FR-1: Sign Up pengguna baru (/signup) */
  @Public()
  @Throttle(CREDENTIAL_THROTTLE)
  @Post('signup')
  signup(@Body({ schema: signupSchema }) dto: SignupDto) {
    return this.authService.signup(dto);
  }

  /** US-01 & FR-1: Login pengguna (/login) */
  @Public()
  @Throttle(CREDENTIAL_THROTTLE)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body({ schema: loginSchema }) dto: LoginDto) {
    return this.authService.login(dto);
  }

  /** Perpanjang sesi: tukar refresh token dengan access token baru */
  @Public()
  @Throttle(CREDENTIAL_THROTTLE)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body({ schema: refreshTokenSchema }) dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  /** US-01: Logout (mencabut refresh token perangkat ini) */
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Body({ schema: refreshTokenSchema }) dto: RefreshTokenDto) {
    return this.authService.logout(dto.refreshToken);
  }

  /** Logout dari semua perangkat */
  @Can.Anyone()
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  logoutAll(@CurrentUser() user: AuthUser) {
    return this.authService.logoutAll(user.id);
  }

  /** US-01: Profil pengguna yang sedang login */
  @Can.Anyone()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }
}
