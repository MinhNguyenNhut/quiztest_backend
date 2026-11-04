// src/meeting/meeting.module.ts
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { JWT_SECRET } from '../auth/jwt.strategy';
import { MeetingController } from './meeting.controller';
import { MeetingGateway } from './meeting.gateway';
import {
  MeetingChatMessage,
  MeetingChatMessageSchema,
} from './meeting-chat-message.schema';
import { Meeting, MeetingSchema } from './meeting.schema';
import { MeetingService } from './meeting.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Meeting.name, schema: MeetingSchema },
      { name: MeetingChatMessage.name, schema: MeetingChatMessageSchema },
    ]),
    JwtModule.register({
      secret: JWT_SECRET,
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers: [MeetingController],
  providers: [MeetingGateway, MeetingService],
})
export class MeetingModule {}