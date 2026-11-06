import { JwtService } from '@nestjs/jwt';
import { MeetingGateway } from './meeting.gateway';
import { MeetingService } from './meeting.service';

describe('MeetingGateway', () => {
  let gateway: MeetingGateway;
  let meetingService: {
    findActive: jest.Mock;
    findChatHistory: jest.Mock;
    saveChatMessage: jest.Mock;
  };

  const createClient = () =>
    ({
      id: 'joining-socket',
      data: {
        ready: Promise.resolve(),
        user: { userId: 'user-1', name: 'user' },
      },
      emit: jest.fn(),
      join: jest.fn(),
      to: jest.fn().mockReturnValue({ emit: jest.fn() }),
    }) as unknown as Parameters<MeetingGateway['handleJoin']>[0];

  beforeEach(() => {
    meetingService = {
      findActive: jest.fn(),
      findChatHistory: jest.fn().mockResolvedValue([]),
      saveChatMessage: jest.fn(),
    };
    gateway = new MeetingGateway(
      {} as JwtService,
      meetingService as unknown as MeetingService,
    );
  });

  it('emits room-full when the room has reached its participant limit', async () => {
    const members = new Set(['peer-1', 'peer-2']);
    gateway.server = {
      adapter: { rooms: new Map([['room-123', members]]) },
      sockets: new Map(),
    } as unknown as typeof gateway.server;
    meetingService.findActive.mockResolvedValue({ maxParticipants: 2 });
    const client = createClient();

    await gateway.handleJoin(client, { roomId: 'room-123' });

    expect(client.emit).toHaveBeenCalledWith('room-full');
    expect(client.join).not.toHaveBeenCalled();
  });

  it('emits meeting-not-found when the room does not exist or is inactive', async () => {
    gateway.server = {
      adapter: { rooms: new Map() },
      sockets: new Map(),
    } as unknown as typeof gateway.server;
    meetingService.findActive.mockResolvedValue(null);
    const client = createClient();

    await gateway.handleJoin(client, { roomId: 'missing-room' });

    expect(client.emit).toHaveBeenCalledWith(
      'error-message',
      'Meeting not found or has ended',
    );
    expect(client.join).not.toHaveBeenCalled();
  });

  it('sends saved chat history to a participant joining the room', async () => {
    gateway.server = {
      adapter: { rooms: new Map() },
      sockets: new Map(),
    } as unknown as typeof gateway.server;
    meetingService.findActive.mockResolvedValue({ maxParticipants: 2 });
    const client = createClient();

    await gateway.handleJoin(client, { roomId: 'room-123' });

    expect(meetingService.findChatHistory).toHaveBeenCalledWith('room-123');
    expect(client.emit).toHaveBeenCalledWith('chat-history', []);
  });

  it('persists chat before broadcasting it to the room', async () => {
    const savedMessage = {
      id: 'message-1',
      from: 'user-1',
      name: 'user',
      message: 'Hello',
      at: 123,
    };
    meetingService.saveChatMessage.mockResolvedValue(savedMessage);
    const emit = jest.fn();
    gateway.server = {
      to: jest.fn().mockReturnValue({ emit }),
    } as unknown as typeof gateway.server;
    const client = createClient() as Parameters<MeetingGateway['handleChat']>[0] & {
      data: { roomId: string; user: { userId: string; name: string } };
    };
    client.data.roomId = 'room-123';

    await gateway.handleChat(client, { message: ' Hello ' });

    expect(meetingService.saveChatMessage).toHaveBeenCalledWith(
      'room-123',
      'user-1',
      'user',
      'Hello',
      expect.any(Number),
    );
    expect(emit).toHaveBeenCalledWith('chat', savedMessage);
  });

  it('relays microphone mute state only for a joined participant', () => {
    const emit = jest.fn();
    const client = createClient() as Parameters<MeetingGateway['handleMicState']>[0] & {
      data: { roomId: string; micAvailable?: boolean; micOn?: boolean };
      to: jest.Mock;
    };
    client.data.roomId = 'room-123';
    client.to.mockReturnValue({ emit });

    gateway.handleMicState(client, { available: true, enabled: false });

    expect(client.data.micOn).toBe(false);
    expect(emit).toHaveBeenCalledWith('mic-state', {
      id: 'joining-socket',
      available: true,
      enabled: false,
    });
  });

  it('does not report an enabled microphone when no microphone is available', () => {
    const emit = jest.fn();
    const client = createClient() as Parameters<MeetingGateway['handleMicState']>[0] & {
      data: { roomId: string; micAvailable?: boolean; micOn?: boolean };
      to: jest.Mock;
    };
    client.data.roomId = 'room-123';
    client.to.mockReturnValue({ emit });

    gateway.handleMicState(client, { available: false, enabled: true });

    expect(client.data.micAvailable).toBe(false);
    expect(client.data.micOn).toBe(false);
    expect(emit).toHaveBeenCalledWith('mic-state', {
      id: 'joining-socket',
      available: false,
      enabled: false,
    });
  });
});
