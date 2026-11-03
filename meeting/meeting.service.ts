// src/meeting/meeting.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes } from 'crypto';
import { Model } from 'mongoose';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { Meeting, MeetingDocument } from './meeting.schema';

@Injectable()
export class MeetingService {
  constructor(
    @InjectModel(Meeting.name) private readonly meetingModel: Model<MeetingDocument>,
  ) {}

  async create(hostId: string, dto: CreateMeetingDto) {
    const roomId = randomBytes(5).toString('hex'); // e.g. "a3f9c21b7e"
    return this.meetingModel.create({ ...dto, hostId, roomId });
  }

  async findByRoomId(roomId: string) {
    const meeting = await this.meetingModel.findOne({ roomId }).lean();
    if (!meeting) throw new NotFoundException('Meeting not found');
    return meeting;
  }

  async end(roomId: string, userId: string) {
    const meeting = await this.meetingModel.findOneAndUpdate(
      { roomId, hostId: userId },
      { isActive: false },
      { new: true },
    );
    if (!meeting) throw new NotFoundException('Meeting not found or not the host');
    return meeting;
  }

  /** Used by the gateway; returns null instead of throwing. */
  findActive(roomId: string) {
    return this.meetingModel.findOne({ roomId, isActive: true }).lean();
  }
}