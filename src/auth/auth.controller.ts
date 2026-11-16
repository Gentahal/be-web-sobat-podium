import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  loginSchema,
  signupSchema,
  type LoginDto,
  type SignupDto,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * US-01 & FR-1: Sign Up pengguna baru (/signup)
   */
  @Post('signup')
  async signup(@Body({ schema: signupSchema }) dto: SignupDto) {
    return this.authService.signup(dto);
  }

  /**
   * US-01 & FR-1: Login pengguna (/login)
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body({ schema: loginSchema }) dto: LoginDto) {
    return this.authService.login(dto);
  }

  /**
   * US-01: Logout pengguna
   */
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout() {
    return {
      message: 'Logout berhasil',
    };
  }

  /**
   * US-01: Mendapatkan sesi profil pengguna yang sedang login dari header Authorization Bearer
   */
  @Get('me')
  async getMe(@Headers('authorization') authorization?: string) {
    return this.authService.getMeFromToken(authorization);
  }
}
