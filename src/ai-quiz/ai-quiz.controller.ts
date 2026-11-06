import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AiQuizRateLimitGuard } from './ai-quiz-rate-limit.guard';
import { AiQuizService } from './ai-quiz.service';
import { GenerateAiQuizDto } from './dto/generate-ai-quiz.dto';
import { AiQuizResponseDto } from './dto/ai-quiz-response.dto';

@Controller('ai/quiz')
@UseGuards(JwtAuthGuard, AiQuizRateLimitGuard)
export class AiQuizController {
  constructor(private readonly aiQuizService: AiQuizService) {}

  @Post('generate')
  generate(
    @Body() request: GenerateAiQuizDto,
  ): Promise<AiQuizResponseDto> {
    return this.aiQuizService.generate(request);
  }
}
