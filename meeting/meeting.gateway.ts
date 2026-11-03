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
import { Namespace, Socket } from 'socket.io';
import { MeetingService } from './meeting.service';

interface SocketUser {
  userId: string;
  name?: string;
}

@WebSocketGateway({
  namespace: '/meeting',
  cors: { origin: true, credentials: true }, // restrict to your frontend URL in production
})
export class MeetingGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(MeetingGateway.name);

  @WebSocketServer() server: Namespace;

  constructor(
    private readonly jwtService: JwtService,
    private readonly meetingService: MeetingService,
  ) { }

  // ---------- Auth on connect ----------
  async handleConnection(client: Socket) {
    client.data.ready = (async () => {
      try {
        const token =
          (client.handshake.auth?.token as string | undefined) ??
          client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');
        if (!token) throw new Error('Missing token');
        const payload = await this.jwtService.verifyAsync(token);
        client.data.user = {
          userId: payload.sub ?? payload.userId ?? payload.id,
          name: payload.name ?? payload.username ?? payload.email,
        } as SocketUser;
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
    @ConnectedSocket() client: Socket,
    @MessageBody() { roomId }: { roomId: string },
  ) {
    await client.data.ready; 
    if (!client.data.user) return;

    const meeting = await this.meetingService.findActive(roomId);
    if (!meeting) {
      client.emit('error-message', 'Meeting not found or has ended');
      return;
    }

    const members = [...(this.server.adapter.rooms.get(roomId) ?? [])];
    if (members.includes(client.id)) return; // already joined

    if (members.length >= meeting.maxParticipants) {
      client.emit('room-full');
      return;
    }

    client.join(roomId);
    client.data.roomId = roomId;

    client.emit('peers', members);               // newcomer will send offers to these
    client.to(roomId).emit('peer-joined', client.id);
    this.logger.log(`${client.data.user.userId} joined ${roomId} (${members.length + 1})`);
  }

  // ---------- Relay offer / answer / ICE ----------
  @SubscribeMessage('signal')
  handleSignal(
    @ConnectedSocket() client: Socket,
    @MessageBody() { to, data }: { to: string; data: unknown },
  ) {
    const roomId = client.data.roomId;
    if (!roomId) return;

    // Only relay to someone in the same room
    const members = this.server.adapter.rooms.get(roomId);
    if (!members?.has(to)) return;

    this.server.to(to).emit('signal', { from: client.id, data });
  }

  // ---------- Optional: in-room chat ----------
  @SubscribeMessage('chat')
  handleChat(
    @ConnectedSocket() client: Socket,
    @MessageBody() { message }: { message: string },
  ) {
    const roomId = client.data.roomId;
    if (!roomId || !message?.trim()) return;

    this.server.to(roomId).emit('chat', {
      from: client.id,
      name: client.data.user?.name,
      message: message.slice(0, 1000),
      at: Date.now(),
    });
  }

  // ---------- Leave ----------
  @SubscribeMessage('leave')
  handleLeave(@ConnectedSocket() client: Socket) {
    this.removeFromRoom(client);
  }

  handleDisconnect(client: Socket) {
    this.removeFromRoom(client);
  }

  private removeFromRoom(client: Socket) {
    const roomId = client.data.roomId;
    if (!roomId) return;
    client.to(roomId).emit('peer-left', client.id);
    client.leave(roomId);
    client.data.roomId = undefined;
  }
}