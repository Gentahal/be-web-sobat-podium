import { Module } from '@nestjs/common';
import { CompetitionsController } from './competitions.controller.js';
import { CompetitionsService } from './competitions.service.js';
import { CompetitionPolicy } from './competition.policy.js';

@Module({
  controllers: [CompetitionsController],
  providers: [CompetitionsService, CompetitionPolicy],
  exports: [CompetitionsService],
})
export class CompetitionsModule {}
