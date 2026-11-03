// src/meeting/meeting.controller.ts
import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { MeetingService } from './meeting.service';

@ApiTags('meetings')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('meetings')
export class MeetingController {
  constructor(private readonly meetingService: MeetingService) {}

  @Post()
  create(@Req() req: any, @Body() dto: CreateMeetingDto) {
    // Adjust to whatever your JwtStrategy.validate() returns
    return this.meetingService.create(req.user.userId ?? req.user.sub, dto);
  }

  @Get(':roomId')
  findOne(@Param('roomId') roomId: string) {
    return this.meetingService.findByRoomId(roomId);
  }

  @Post(':roomId/end')
  end(@Req() req: any, @Param('roomId') roomId: string) {
    return this.meetingService.end(roomId, req.user.userId ?? req.user.sub);
  }
}