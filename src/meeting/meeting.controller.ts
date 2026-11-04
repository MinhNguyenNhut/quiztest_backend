// src/meeting/meeting.controller.ts
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AuthUser } from '../auth/jwt.strategy';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { MeetingResponseDto } from './dto/meeting-response.dto';
import { MeetingGateway } from './meeting.gateway';
import { MeetingService } from './meeting.service';

interface AuthenticatedRequest extends Request {
  user: AuthUser;
}

@ApiTags('meetings')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('meetings')
export class MeetingController {
  constructor(
    private readonly meetingService: MeetingService,
    private readonly meetingGateway: MeetingGateway,
  ) {}

  @Post()
  @ApiCreatedResponse({ type: MeetingResponseDto })
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateMeetingDto) {
    return this.meetingService.create(req.user.id, dto);
  }

  @Get('mine')
  @ApiOkResponse({ type: MeetingResponseDto, isArray: true })
  findMine(@Req() req: AuthenticatedRequest) {
    return this.meetingService.findMine(req.user.id);
  }

  @Get(':roomId')
  @ApiOkResponse({ type: MeetingResponseDto })
  findOne(@Param('roomId') roomId: string) {
    return this.meetingService.findByRoomId(roomId);
  }

  @Post(':roomId/end')
  @ApiCreatedResponse({ type: MeetingResponseDto })
  async end(@Req() req: AuthenticatedRequest, @Param('roomId') roomId: string) {
    const meeting = await this.meetingService.end(roomId, req.user.id);
    await this.meetingGateway.endMeeting(roomId);
    return meeting;
  }

  @Delete(':roomId')
  @ApiOkResponse({ type: MeetingResponseDto })
  async remove(@Req() req: AuthenticatedRequest, @Param('roomId') roomId: string) {
    const meeting = await this.meetingService.remove(roomId, req.user.id);
    await this.meetingGateway.endMeeting(roomId);
    return meeting;
  }
}