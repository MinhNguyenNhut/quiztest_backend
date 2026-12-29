import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { QuizService } from './quiz.service';
import { CreateQuizDto } from './dto/create-quiz.dto';
import { UpdateQuizDto } from './dto/update-quiz.dto';
import { ReorderQuestionsDto } from './dto/reorder-questions.dto';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';

interface AuthenticatedRequest {
  user: { id: string };
}

@Controller('api/quizzes')
export class QuizController {
  constructor(private readonly quizService: QuizService) { }

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@Body() dto: CreateQuizDto, @Req() req: AuthenticatedRequest) {
    return this.quizService.create({ ...dto, createdBy: req.user.id });
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(@Query('page') page = '1', @Query('limit') limit = '20') {
    return this.quizService.findAll(Number(page), Number(limit));
  }

  @Get('public')
  findPublic(@Query('search') search = '', @Query('page') page = '1', @Query('limit') limit = '9') {
    return this.quizService.findPublic(search, Number(page), Number(limit));
  }

  @UseGuards(JwtAuthGuard)
  @Get('user/:userId')
  findByUser(
    @Param('userId') userId: string,
    @Req() req: AuthenticatedRequest,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    if (userId !== req.user.id) throw new ForbiddenException();
    return this.quizService.findByUser(userId, Number(page), Number(limit));
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.quizService.findOne(id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateQuizDto, @Req() req: AuthenticatedRequest) {
    await this.quizService.assertOwner(id, req.user.id);
    const patch = { ...dto };
    delete patch.createdBy; // the owner can't be changed
    return this.quizService.update(id, patch);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    await this.quizService.assertOwner(id, req.user.id);
    return this.quizService.remove(id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/candidate-fields')
  async patchCandidateFields(@Param('id') id: string, @Body() body: any, @Req() req: AuthenticatedRequest) {
    await this.quizService.assertOwner(id, req.user.id);
    return this.quizService.patchCandidateFields(id, body);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/questions/reorder')
  async reorderQuestions(@Param('id') id: string, @Body() dto: ReorderQuestionsDto, @Req() req: AuthenticatedRequest) {
    await this.quizService.assertOwner(id, req.user.id);
    return this.quizService.reorderQuestions(id, dto);
  }

  @Get(':id/questions')
  getQuestions(@Param('id') id: string) {
    return this.quizService.getQuestions(id);
  }
}
