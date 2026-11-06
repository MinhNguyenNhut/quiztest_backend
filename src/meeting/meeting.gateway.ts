// src/meeting/meeting.gateway.ts
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { DefaultEventsMap, Namespace, Socket } from 'socket.io';
import { MeetingService, type MeetingChatMessageResponse } from './meeting.service';

// Peer events include participant names and microphone availability/state.
interface MeetingUser {
  userId: string;
  name: string;
}

interface MeetingSocketData {
  ready?: Promise<void>;
  user?: MeetingUser;
  roomId?: string;
  micAvailable?: boolean;
  micOn?: boolean;
  chatTimestamps?: number[];
}

type MeetingSocket = Socket<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  MeetingSocketData
>;
type MeetingNamespace = Namespace<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  MeetingSocketData
>;

interface TokenPayload {
  sub: string;
  email: string;
  role: string;
  name?: string;
}

interface SignalPayload {
  to: string;
  data: Record<string, unknown>;
}

@WebSocketGateway({
  namespace: '/meeting',
})
export class MeetingGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(MeetingGateway.name);

  @WebSocketServer() server!: MeetingNamespace;

  constructor(
    private readonly jwtService: JwtService,
    private readonly meetingService: MeetingService,
  ) {}

  // ---------- Auth on connect ----------
  async handleConnection(client: MeetingSocket) {
    client.data.ready = (async () => {
      try {
        const token: unknown = client.handshake.auth?.token;
        if (typeof token !== 'string' || !token) throw new Error('Missing token');
        const payload = await this.jwtService.verifyAsync<TokenPayload>(token);
        if (
          typeof payload.sub !== 'string' ||
          typeof payload.email !== 'string' ||
          typeof payload.role !== 'string'
        ) {
          throw new Error('Invalid token payload');
        }
        client.data.user = {
          userId: payload.sub,
          name:
            typeof payload.name === 'string' && payload.name.trim()
              ? payload.name.trim()
              : payload.email.split('@', 1)[0],
        };
      } catch {
        client.emit('error-message', 'Unauthorized');
        client.disconnect(true);
      }
    })();
    await client.data.ready;
  }

  // ---------- Join ----------
  @SubscribeMessage('join')
  async handleJoin(
    @ConnectedSocket() client: MeetingSocket,
    @MessageBody() payload: unknown,
  ) {
    await client.data.ready;
    if (!client.data.user) return;
    if (
      typeof payload !== 'object' ||
      payload === null ||
      !('roomId' in payload) ||
      typeof payload.roomId !== 'string' ||
      !payload.roomId
    ) {
      client.emit('error-message', 'Invalid room');
      return;
    }
    const { roomId } = payload;
    const joinDetails = payload as {
      roomId: string;
      micAvailable?: unknown;
      micOn?: unknown;
    };
    const micAvailable =
      typeof joinDetails.micAvailable === 'boolean' ? joinDetails.micAvailable : true;
    client.data.micAvailable = micAvailable;
    client.data.micOn =
      micAvailable && typeof joinDetails.micOn === 'boolean'
        ? joinDetails.micOn
        : micAvailable;

    const meeting = await this.meetingService.findActive(roomId);
    if (!meeting) {
      client.emit('error-message', 'Meeting not found or has ended');
      return;
    }

    // This in-memory room lookup needs a Redis adapter for horizontal scaling.
    const members = [...(this.server.adapter.rooms.get(roomId) ?? [])];
    if (members.includes(client.id)) return; // already joined

    if (members.length >= meeting.maxParticipants) {
      client.emit('room-full');
      return;
    }

    if (
      members.some(
        (id) => this.server.sockets.get(id)?.data.user?.userId === client.data.user?.userId,
      )
    ) {
      this.logger.warn(`${client.data.user.userId} joined ${roomId} from another tab`);
    }

    const peers = members.map((id) => ({
      id,
      name: this.server.sockets.get(id)?.data.user?.name,
      micAvailable: this.server.sockets.get(id)?.data.micAvailable ?? true,
      micOn: this.server.sockets.get(id)?.data.micOn ?? true,
    }));
    await client.join(roomId);
    client.data.roomId = roomId;

    client.emit('peers', peers); // newcomer will send offers to these
    client.to(roomId).emit('peer-joined', {
      id: client.id,
      name: client.data.user.name,
      micAvailable: client.data.micAvailable,
      micOn: client.data.micOn,
    });
    try {
      const history = await this.meetingService.findChatHistory(roomId);
      client.emit('chat-history', history);
    } catch (error: unknown) {
      this.logger.error(
        `Failed to load chat history for meeting ${roomId}`,
        error instanceof Error ? error.stack : undefined,
      );
      client.emit('chat-error');
    }
    this.logger.log(`${client.data.user.userId} joined ${roomId} (${members.length + 1})`);
  }

  @SubscribeMessage('mic-state')
  handleMicState(
    @ConnectedSocket() client: MeetingSocket,
    @MessageBody() payload: unknown,
  ) {
    const roomId = client.data.roomId;
    if (
      !roomId ||
      typeof payload !== 'object' ||
      payload === null ||
      !('available' in payload) ||
      typeof payload.available !== 'boolean' ||
      !('enabled' in payload) ||
      typeof payload.enabled !== 'boolean'
    ) {
      return;
    }

    client.data.micAvailable = payload.available;
    client.data.micOn = payload.available && payload.enabled;
    client.to(roomId).emit('mic-state', {
      id: client.id,
      available: client.data.micAvailable,
      enabled: client.data.micOn,
    });
  }

  // ---------- Relay offer / answer / ICE ----------
  @SubscribeMessage('signal')
  handleSignal(
    @ConnectedSocket() client: MeetingSocket,
    @MessageBody() payload: unknown,
  ) {
    const roomId = client.data.roomId;
    if (!roomId) return;
    if (
      typeof payload !== 'object' ||
      payload === null ||
      !('to' in payload) ||
      typeof payload.to !== 'string' ||
      !('data' in payload) ||
      typeof payload.data !== 'object' ||
      payload.data === null ||
      Array.isArray(payload.data)
    ) {
      client.emit('error-message', 'Invalid signal payload');
      return;
    }
    const { to, data } = payload as SignalPayload;
    let serializedData: string | undefined;
    try {
      serializedData = JSON.stringify(data);
    } catch {
      client.emit('error-message', 'Invalid signal payload');
      return;
    }
    if (!serializedData || Buffer.byteLength(serializedData, 'utf8') > 64 * 1024) {
      client.emit('error-message', 'Signal payload too large');
      return;
    }

    // Only relay to someone in the same room
    const members = this.server.adapter.rooms.get(roomId);
    if (!members?.has(to)) return;

    this.server.to(to).emit('signal', { from: client.id, data });
  }

  // ---------- In-room chat ----------
  @SubscribeMessage('chat')
  async handleChat(
    @ConnectedSocket() client: MeetingSocket,
    @MessageBody() payload: unknown,
  ): Promise<void> {
    const roomId = client.data.roomId;
    const user = client.data.user;
    if (
      !roomId ||
      !user ||
      typeof payload !== 'object' ||
      payload === null ||
      !('message' in payload) ||
      typeof payload.message !== 'string' ||
      !payload.message.trim()
    ) {
      return;
    }

    const now = Date.now();
    const recentMessages = (client.data.chatTimestamps ?? []).filter(
      (timestamp) => now - timestamp < 3000,
    );
    if (recentMessages.length >= 5) {
      client.data.chatTimestamps = recentMessages;
      return;
    }
    recentMessages.push(now);
    client.data.chatTimestamps = recentMessages;

    const message = payload.message.trim().slice(0, 1000);
    try {
      const saved: MeetingChatMessageResponse = await this.meetingService.saveChatMessage(
        roomId,
        user.userId,
        user.name,
        message,
        now,
      );
      this.server.to(roomId).emit('chat', saved);
    } catch (error: unknown) {
      this.logger.error(
        `Failed to save chat message for meeting ${roomId}`,
        error instanceof Error ? error.stack : undefined,
      );
      client.emit('chat-error');
    }
  }

  // ---------- Leave ----------
  @SubscribeMessage('leave')
  handleLeave(@ConnectedSocket() client: MeetingSocket) {
    this.removeFromRoom(client);
  }

  handleDisconnect(client: MeetingSocket) {
    this.removeFromRoom(client);
  }

  async endMeeting(roomId: string) {
    this.server.to(roomId).emit('meeting-ended');
    const sockets = await this.server.in(roomId).fetchSockets();
    for (const socket of sockets) {
      socket.data.roomId = undefined;
    }
    this.server.in(roomId).socketsLeave(roomId);
  }

  private removeFromRoom(client: MeetingSocket) {
    const roomId = client.data.roomId;
    if (!roomId) return;
    client.data.roomId = undefined;
    client.to(roomId).emit('peer-left', client.id);
    client.leave(roomId);
  }
}