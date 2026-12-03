import { Global, Module } from '@nestjs/common';
import { CollaborationsService } from './collaborations.service.js';

@Global()
@Module({
  providers: [CollaborationsService],
  exports: [CollaborationsService],
})
export class CollaborationsModule {}
