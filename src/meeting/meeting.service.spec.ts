import { NotFoundException } from '@nestjs/common';
import { Model } from 'mongoose';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { MeetingChatMessageDocument } from './meeting-chat-message.schema';
import { Meeting, MeetingDocument } from './meeting.schema';
import { MeetingService } from './meeting.service';

describe('MeetingService', () => {
  let service: MeetingService;
  let chatMessageModel: {
    create: jest.Mock;
    deleteMany: jest.Mock;
    find: jest.Mock;
  };
  let meetingModel: {
    create: jest.Mock;
    findOneAndUpdate: jest.Mock;
    findOneAndDelete: jest.Mock;
  };

  beforeEach(() => {
    meetingModel = {
      create: jest.fn((meeting: Record<string, unknown>) =>
        Promise.resolve(meeting),
      ),
      findOneAndUpdate: jest.fn().mockResolvedValue(null),
      findOneAndDelete: jest.fn().mockResolvedValue(null),
    };
    chatMessageModel = {
      create: jest.fn((message: Record<string, unknown>) =>
        Promise.resolve({
          _id: { toString: () => 'message-1' },
          ...message,
        }),
      ),
      deleteMany: jest.fn().mockResolvedValue({ deletedCount: 0 }),
      find: jest.fn(),
    };
    service = new MeetingService(
      meetingModel as unknown as Model<MeetingDocument>,
      chatMessageModel as unknown as Model<MeetingChatMessageDocument>,
    );
  });

  it('creates meetings with unique 10-character hexadecimal room IDs', async () => {
    const first = await service.create('host-1', {} as CreateMeetingDto);
    const second = await service.create('host-1', {} as CreateMeetingDto);

    expect(first.roomId).toMatch(/^[a-f0-9]{10}$/);
    expect(second.roomId).toMatch(/^[a-f0-9]{10}$/);
    expect(second.roomId).not.toBe(first.roomId);
  });

  it('rejects ending a meeting when the caller is not its host', async () => {
    await expect(service.end('room123456', 'not-the-host')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(meetingModel.findOneAndUpdate).toHaveBeenCalledWith(
      { roomId: 'room123456', hostId: 'not-the-host' },
      { isActive: false },
      { new: true },
    );
  });

  it('deletes a meeting owned by the caller', async () => {
    const deletedMeeting = { roomId: 'room123456', hostId: 'host-1' };
    meetingModel.findOneAndDelete.mockResolvedValue(deletedMeeting);

    await expect(service.remove('room123456', 'host-1')).resolves.toBe(
      deletedMeeting,
    );
    expect(chatMessageModel.deleteMany).toHaveBeenCalledWith({
      roomId: 'room123456',
    });
    expect(meetingModel.findOneAndDelete).toHaveBeenCalledWith({
      roomId: 'room123456',
      hostId: 'host-1',
    });
  });

  it('rejects deleting a meeting when the caller is not its host', async () => {
    await expect(
      service.remove('room123456', 'not-the-host'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(meetingModel.findOneAndDelete).toHaveBeenCalledWith({
      roomId: 'room123456',
      hostId: 'not-the-host',
    });
    expect(chatMessageModel.deleteMany).not.toHaveBeenCalled();
  });

  it('persists chat messages with sender identity and returns the saved message', async () => {
    await expect(
      service.saveChatMessage('room-1', 'user-1', 'A User', 'Hello', 123),
    ).resolves.toEqual({
      id: 'message-1',
      from: 'user-1',
      name: 'A User',
      message: 'Hello',
      at: 123,
    });
    expect(chatMessageModel.create).toHaveBeenCalledWith({
      roomId: 'room-1',
      senderId: 'user-1',
      senderName: 'A User',
      message: 'Hello',
      at: 123,
    });
  });

  it('returns the latest chat history in chronological order', async () => {
    const stored = [
      {
        _id: { toString: () => 'message-2' },
        senderId: 'user-2',
        senderName: 'B',
        message: 'Second',
        at: 2,
      },
      {
        _id: { toString: () => 'message-1' },
        senderId: 'user-1',
        senderName: 'A',
        message: 'First',
        at: 1,
      },
    ];
    const query = {
      sort: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue(stored),
    };
    chatMessageModel.find.mockReturnValue(query);

    await expect(service.findChatHistory('room-1')).resolves.toEqual([
      { id: 'message-1', from: 'user-1', name: 'A', message: 'First', at: 1 },
      { id: 'message-2', from: 'user-2', name: 'B', message: 'Second', at: 2 },
    ]);
    expect(chatMessageModel.find).toHaveBeenCalledWith({ roomId: 'room-1' });
    expect(query.sort).toHaveBeenCalledWith({ at: -1, _id: -1 });
    expect(query.limit).toHaveBeenCalledWith(500);
  });
});
