import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../common/user.serializer.js';
import { CollaborationsService } from './collaborations.service.js';
import {
  createTeamSchema,
  updateTeamSchema,
  type CreateTeamDto,
  type UpdateTeamDto,
} from './teams.schemas.js';

@Can.Anyone()
@Controller('teams')
export class TeamsController {
  constructor(private readonly collaborationsService: CollaborationsService) {}

  /** POST /api/teams — simpan ruang rekrutmen tim baru */
  @Post()
  create(
    @Body({ schema: createTeamSchema }) dto: CreateTeamDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.collaborationsService.createTeam(user, dto);
  }

  /** GET /api/teams/my — daftar tim yang dipimpin atau diikuti user beserta status anggota */
  @Get('my')
  findMy(@CurrentUser() user: AuthUser) {
    return this.collaborationsService.findMyTeams(user);
  }

  /** PATCH /api/teams/:id — ubah nama tim, peran terbuka, atau kunci formasi tim */
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: updateTeamSchema }) dto: UpdateTeamDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.collaborationsService.updateTeam(user, id, dto);
  }
}
