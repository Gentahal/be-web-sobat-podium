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
import type { InvitationStatus } from '../database/schema.js';
import {
  createInvitationSchema,
  respondInvitationSchema,
  type CreateInvitationDto,
  type RespondInvitationDto,
} from './invitations.schemas.js';
import { InvitationsService } from './invitations.service.js';

@Controller()
export class InvitationsController {
  constructor(private readonly invitationsService: InvitationsService) {}

  /**
   * US-06: Opsi untuk Modal Form "Undang" (Daftar Lomba Aktif, Saran Peran, & Template Formal)
   */
  @Get(['invitations/form-options', 'inbox/form-options'])
  async getFormOptions() {
    return this.invitationsService.getFormOptions();
  }

  /**
   * US-06: Halaman Inbox (/api/inbox?userId=1&status=pending)
   */
  @Get(['inbox', 'invitations'])
  async getInboxByQuery(
    @Query('userId', new ParseIntPipe({ optional: true })) userId?: number,
    @Query('status') status?: InvitationStatus,
  ) {
    return this.invitationsService.getInboxForUser(userId ?? 1, status);
  }

  /**
   * US-06: Halaman Inbox (/api/inbox/:userId)
   */
  @Get(['inbox/:userId', 'invitations/user/:userId'])
  async getInboxByParam(
    @Param('userId', ParseIntPipe) userId: number,
    @Query('status') status?: InvitationStatus,
  ) {
    return this.invitationsService.getInboxForUser(userId, status);
  }

  /**
   * US-06: Mengirim Undangan Formal (Pilih Lomba & Peran)
   */
  @Post(['invitations', 'inbox'])
  async create(
    @Body({ schema: createInvitationSchema }) dto: CreateInvitationDto,
  ) {
    return this.invitationsService.create(dto);
  }

  /**
   * US-06 & FR-4: Terima / Tolak Undangan
   */
  @Patch(['invitations/:id/respond', 'inbox/:id/respond'])
  async respond(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: respondInvitationSchema }) dto: RespondInvitationDto,
  ) {
    return this.invitationsService.respond(id, dto.status);
  }

  /**
   * US-06: Membatalkan undangan pending
   */
  @Delete(['invitations/:id', 'inbox/:id'])
  async cancel(@Param('id', ParseIntPipe) id: number) {
    return this.invitationsService.cancel(id);
  }
}
