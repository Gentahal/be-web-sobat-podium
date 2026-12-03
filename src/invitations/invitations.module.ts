import { Module } from '@nestjs/common';
import { InvitationsController } from './invitations.controller.js';
import { InvitationsService } from './invitations.service.js';
import { InvitationPolicy } from './invitation.policy.js';

@Module({
  controllers: [InvitationsController],
  providers: [InvitationsService, InvitationPolicy],
  exports: [InvitationsService],
})
export class InvitationsModule {}
