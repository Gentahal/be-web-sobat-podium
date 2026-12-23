import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../common/user.serializer.js';
import {
  createInvitationSchema,
  inboxQuerySchema,
  respondInvitationSchema,
  type CreateInvitationDto,
  type InboxQuery,
  type RespondInvitationDto,
} from './invitations.schemas.js';
import { InvitationsService } from './invitations.service.js';

@Can.Anyone()
@Controller()
export class InvitationsController {
  constructor(private readonly invitationsService: InvitationsService) {}

  /** US-06: Opsi Modal Form "Undang" */
  @Get(['invitations/form-options', 'inbox/form-options'])
  getFormOptions() {
    return this.invitationsService.getFormOptions();
  }

  /** US-06: Halaman Inbox & cek undangan terkirim (?status=pending&type=sent&competitionId=1) */
  @Get(['inbox', 'invitations'])
  getInbox(
    @Query({ schema: inboxQuerySchema }) query: InboxQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.invitationsService.getInbox(user.id, query);
  }

  /** US-06: Kirim undangan formal */
  @Post(['invitations', 'inbox'])
  create(
    @Body({ schema: createInvitationSchema }) dto: CreateInvitationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.invitationsService.create(user, dto);
  }

  /** US-06 & FR-4: Terima / Tolak undangan */
  @Patch(['invitations/:id/respond', 'inbox/:id/respond'])
  respond(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: respondInvitationSchema }) dto: RespondInvitationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.invitationsService.respond(user, id, dto.status);
  }

  /** US-06: Batalkan undangan pending */
  @Delete(['invitations/:id', 'inbox/:id'])
  cancel(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.invitationsService.cancel(user, id);
  }
}
