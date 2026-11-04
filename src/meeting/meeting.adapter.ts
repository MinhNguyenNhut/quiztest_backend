import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Server, ServerOptions } from 'socket.io';

export class MeetingIoAdapter extends IoAdapter {
  constructor(
    app: INestApplication,
    private readonly configService: ConfigService,
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const origin = this.configService.get<string>('FRONTEND_URL', 'http://localhost:5173');
    return super.createIOServer(port, {
      ...options,
      cors: { origin, credentials: true },
    }) as Server;
  }
}
