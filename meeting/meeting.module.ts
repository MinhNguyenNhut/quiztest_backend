// src/meeting/meeting.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { MeetingController } from './meeting.controller';
import { MeetingGateway } from './meeting.gateway';
import { Meeting, MeetingSchema } from './meeting.schema';
import { MeetingService } from './meeting.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Meeting.name, schema: MeetingSchema }]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'), // must match the secret your AuthModule signs with
      }),
    }),
  ],
  controllers: [MeetingController],
  providers: [MeetingGateway, MeetingService],
})
export class MeetingModule {}