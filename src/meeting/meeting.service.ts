// src/meeting/meeting.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes } from 'crypto';
import { Model } from 'mongoose';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import {
  MeetingChatMessage,
  MeetingChatMessageDocument,
} from './meeting-chat-message.schema';
import { Meeting, MeetingDocument } from './meeting.schema';

export interface MeetingChatMessageResponse {
  id: string;
  from: string;
  name: string;
  message: string;
  at: number;
}

@Injectable()
export class MeetingService {
  constructor(
    @InjectModel(Meeting.name) private readonly meetingModel: Model<MeetingDocument>,
    @InjectModel(MeetingChatMessage.name)
    private readonly chatMessageModel: Model<MeetingChatMessageDocument>,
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

  findMine(hostId: string) {
    return this.meetingModel
      .find({ hostId })
      .sort({ isActive: -1, createdAt: -1 })
      .limit(20)
      .lean();
  }

  async end(roomId: string, userId: string) {
    const meeting = await this.meetingModel.findOneAndUpdate(
      { roomId, hostId: userId },
      { isActive: false },
      { returnDocument: 'after' },
    );
    if (!meeting) throw new NotFoundException('Meeting not found or not the host');
    return meeting;
  }

  async remove(roomId: string, userId: string) {
    const meeting = await this.meetingModel.findOneAndDelete({
      roomId,
      hostId: userId,
    });
    if (!meeting) throw new NotFoundException('Meeting not found or not the host');
    await this.chatMessageModel.deleteMany({ roomId });
    return meeting;
  }

  /** Used by the gateway; returns null instead of throwing. */
  findActive(roomId: string) {
    return this.meetingModel.findOne({ roomId, isActive: true }).lean();
  }

  async saveChatMessage(
    roomId: string,
    senderId: string,
    senderName: string,
    message: string,
    at: number,
  ): Promise<MeetingChatMessageResponse> {
    const saved = await this.chatMessageModel.create({
      roomId,
      senderId,
      senderName,
      message,
      at,
    });
    return {
      id: saved._id.toString(),
      from: saved.senderId,
      name: saved.senderName,
      message: saved.message,
      at: saved.at,
    };
  }

  async findChatHistory(roomId: string): Promise<MeetingChatMessageResponse[]> {
    const messages = await this.chatMessageModel
      .find({ roomId })
      .sort({ at: -1, _id: -1 })
      .limit(500)
      .lean();

    return messages.reverse().map((message) => ({
      id: message._id.toString(),
      from: message.senderId,
      name: message.senderName,
      message: message.message,
      at: message.at,
    }));
  }
}
