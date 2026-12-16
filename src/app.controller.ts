import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { SkipThrottle } from '@nestjs/throttler';

@Controller()
export class AppController {
  /** Health check sederhana (tanpa login) */
  @Public()
  @SkipThrottle()
  @Get()
  health() {
    return {
      name: 'SobatPodium API',
      status: 'ok',
      docs: '/api/swagger',
    };
  }
}
