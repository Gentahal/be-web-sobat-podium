import { Global, Module } from '@nestjs/common';
import { CollaborationsService } from './collaborations.service.js';
import { TeamsController } from './teams.controller.js';

@Global()
@Module({
  controllers: [TeamsController],
  providers: [CollaborationsService],
  exports: [CollaborationsService],
})
export class CollaborationsModule {}
