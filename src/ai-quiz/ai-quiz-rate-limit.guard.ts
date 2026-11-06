import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthUser } from '../auth/jwt.strategy';

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

const WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS = 10;

@Injectable()
export class AiQuizRateLimitGuard implements CanActivate {
  private readonly requestsByUser = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.user?.id;
    if (!userId) return false;

    const now = Date.now();
    const recent = (this.requestsByUser.get(userId) ?? []).filter(
      (timestamp) => now - timestamp < WINDOW_MS,
    );
    if (recent.length >= MAX_REQUESTS) {
      this.requestsByUser.set(userId, recent);
      throw new HttpException(
        'AI quiz generation limit reached. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    recent.push(now);
    this.requestsByUser.set(userId, recent);
    for (const [id, timestamps] of this.requestsByUser) {
      if (timestamps.every((timestamp) => now - timestamp >= WINDOW_MS)) {
        this.requestsByUser.delete(id);
      }
    }
    return true;
  }
}
