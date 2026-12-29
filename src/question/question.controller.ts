import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Req } from '@nestjs/common';
import { QuestionService } from './question.service';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { QuizService } from '../quiz/quiz.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';

interface AuthenticatedRequest {
  user: { id: string };
}

@Controller('api')
export class QuestionController {
  constructor(
    private readonly questionService: QuestionService,
    private readonly quizService: QuizService,
  ) { }

  @UseGuards(JwtAuthGuard)
  @Post('quizzes/:quizId/questions')
  async create(@Param('quizId') quizId: string, @Body() dto: CreateQuestionDto, @Req() req: AuthenticatedRequest) {
    await this.quizService.assertOwner(quizId, req.user.id);
    return this.questionService.create(quizId, dto);
  }

  @Get('quizzes/:quizId/questions')
  findAllForQuiz(@Param('quizId') quizId: string) {
    return this.questionService.findAllForQuiz(quizId);
  }

  @Get('questions/:id')
  findOne(@Param('id') id: string) {
    return this.questionService.findOne(id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('questions/:id')
  async update(@Param('id') id: string, @Body() dto: UpdateQuestionDto, @Req() req: AuthenticatedRequest) {
    await this.quizService.assertQuestionOwner(id, req.user.id);
    return this.questionService.update(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('questions/:id')
  async remove(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    await this.quizService.assertQuestionOwner(id, req.user.id);
    return this.questionService.remove(id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('quizzes/:quizId/questions/reorder')
  async reorder(@Param('quizId') quizId: string, @Body() body: { questionIds: string[] }, @Req() req: AuthenticatedRequest) {
    await this.quizService.assertOwner(quizId, req.user.id);
    return this.questionService.reorder(quizId, body.questionIds);
  }
}
