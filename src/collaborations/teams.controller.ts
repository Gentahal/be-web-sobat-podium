import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../common/user.serializer.js';
import { CollaborationsService } from './collaborations.service.js';
import {
  createJoinRequestSchema,
  createTeamSchema,
  listTeamsQuerySchema,
  respondJoinRequestSchema,
  updateTeamSchema,
  type CreateJoinRequestDto,
  type CreateTeamDto,
  type ListTeamsQuery,
  type RespondJoinRequestDto,
  type UpdateTeamDto,
} from './teams.schemas.js';

@Can.Anyone()
@Controller('teams')
export class TeamsController {
  constructor(private readonly collaborationsService: CollaborationsService) {}

  /** GET /api/teams?competitionId=... — daftar tim yang sedang mencari anggota */
  @Authenticate({ optional: true })
  @Get()
  findAll(
    @Query({ schema: listTeamsQuerySchema }) query: ListTeamsQuery,
    @CurrentUser() user: AuthUser | null,
  ) {
    return this.collaborationsService.listRecruitingTeams(query, user);
  }

  /** POST /api/teams — simpan ruang rekrutmen tim baru */
  @Post()
  create(
    @Body({ schema: createTeamSchema }) dto: CreateTeamDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.collaborationsService.createTeam(user, dto);
  }

  /** GET /api/teams/my — daftar tim yang dipimpin atau diikuti user beserta status anggota & lamaran */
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

  /** POST /api/teams/:id/join-requests — mahasiswa melamar bergabung ke tim */
  @Post(':id/join-requests')
  createJoinRequest(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: createJoinRequestSchema }) dto: CreateJoinRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.collaborationsService.createJoinRequest(user, id, dto);
  }

  /** PATCH /api/teams/:id/join-requests/:requestId/respond — ketua menerima/menolak lamaran */
  @Patch(':id/join-requests/:requestId/respond')
  respondJoinRequest(
    @Param('id', ParseIntPipe) id: number,
    @Param('requestId', ParseIntPipe) requestId: number,
    @Body({ schema: respondJoinRequestSchema }) dto: RespondJoinRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.collaborationsService.respondJoinRequest(
      user,
      id,
      requestId,
      dto.status,
    );
  }
}
