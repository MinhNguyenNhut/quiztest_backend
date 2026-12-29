import { Controller, Get, Post, Body, Patch, Delete, Param, UseGuards, Req } from '@nestjs/common';
import { SubmissionService } from './submission.service';
import { CreateSubmissionDto } from './dto/create-submission.dto';
import { SaveAnswerDto } from './dto/save-answer.dto';
import { SubmitSubmissionDto } from './dto/submit-submission.dto';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { GradeSubmissionDto } from './dto/grade-submission.dto';

interface AuthenticatedRequest {
  user: { id: string; email: string; role: string };
}

@Controller('api/submissions')
export class SubmissionController {
  constructor(private readonly submissionService: SubmissionService) { }

  @Post()
  create(@Body() dto: CreateSubmissionDto) {
    return this.submissionService.create(dto);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.submissionService.findOne(id);
  }

  @Patch(':id/answer')
  saveAnswer(@Param('id') id: string, @Body() dto: SaveAnswerDto) {
    return this.submissionService.saveAnswer(id, dto);
  }

  @Patch(':id/flag')
  flag(@Param('id') id: string, @Body() body: { questionId: string }) {
    return this.submissionService.toggleFlag(id, body.questionId);
  }

  @Patch(':id/bookmark')
  bookmark(@Param('id') id: string, @Body() body: { questionId: string }) {
    return this.submissionService.toggleBookmark(id, body.questionId);
  }

  @Post(':id/submit')
  submit(@Param('id') id: string, @Body() dto: SubmitSubmissionDto) {
    return this.submissionService.submit(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.submissionService.remove(id, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('quiz/:quizId')
  getByQuiz(@Param('quizId') quizId: string, @Req() req: AuthenticatedRequest) {
    return this.submissionService.findByQuiz(quizId, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/grade')
  grade(@Param('id') id: string, @Body() dto: GradeSubmissionDto, @Req() req: AuthenticatedRequest) {
    return this.submissionService.grade(id, dto, req.user);
  }
}
