import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthModule } from '../auth/auth.module';
import { AI_PROVIDER } from './ai-provider.interface';
import { AiQuizController } from './ai-quiz.controller';
import { AiQuizRateLimitGuard } from './ai-quiz-rate-limit.guard';
import { AiQuizService } from './ai-quiz.service';
import { GeminiAiProvider } from './gemini-ai.provider';

@Module({
  imports: [ConfigModule, AuthModule],
  controllers: [AiQuizController],
  providers: [
    AiQuizService,
    AiQuizRateLimitGuard,
    JwtAuthGuard,
    GeminiAiProvider,
    { provide: AI_PROVIDER, useExisting: GeminiAiProvider },
  ],
})
export class AiQuizModule {}
