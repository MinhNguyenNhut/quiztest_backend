import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { CreateSubmissionDto } from './dto/create-submission.dto';
import { Submission, SubmissionDocument } from './schemas/submission.schema';
import { Quiz, QuizDocument } from '../quiz/schemas/quiz.schema';
import { Question, QuestionDocument } from '../question/schemas/question.schema';
import { SaveAnswerDto } from './dto/save-answer.dto';
import { GradingService } from './grading/grading.service';
import { SubmitSubmissionDto } from './dto/submit-submission.dto';
import type { AuthUser } from '../auth/jwt.strategy';
import { GradeSubmissionDto } from './dto/grade-submission.dto';

const round2 = (value: number) => Math.round(value * 100) / 100;

@Injectable()
export class SubmissionService {
  constructor(
    @InjectModel(Submission.name)
    private submissionModel: Model<SubmissionDocument>,

    @InjectModel(Quiz.name)
    private quizModel: Model<QuizDocument>,

    @InjectModel(Question.name)
    private questionModel: Model<QuestionDocument>,

    private gradingService: GradingService,
  ) { }

  async create(dto: CreateSubmissionDto) {
    const quiz = await this.quizModel.findById(dto.quizId).lean();
    if (!quiz) throw new NotFoundException('Quiz not found');

    const email = String(dto.candidate?.email ?? '').trim().toLowerCase();
    const candidateKey = email || `device:${dto.deviceId}`;

    // Resume only on the same browser
    const unfinished = await this.submissionModel.findOne({
      quizId: dto.quizId,
      candidateKey,
      deviceId: dto.deviceId,
      status: 'in_progress',
    });

    if (unfinished) {
      if (!this.isTimeOver(quiz, unfinished.startedAt)) {
        return this.toResponse(unfinished.toObject());
      }
      // Time is up: close it, then check whether another attempt is allowed
      await this.submit(String(unfinished._id), {
        timeSpentSeconds: (quiz.estimatedTime ?? 0) * 60,
      } as SubmitSubmissionDto);
    }

    const allowRetry = quiz.settings?.allowRetry ?? false;
    const limit = allowRetry ? (quiz.settings?.maxAttempts ?? 1) : 1; // 0 = unlimited

    if (limit > 0) {
      const used = await this.submissionModel.countDocuments({
        quizId: dto.quizId,
        candidateKey,
      });
      if (used >= limit) {
        throw new ForbiddenException('You have no attempts left for this quiz.');
      }
    }

    const created = await this.submissionModel.create({
      quizId: new Types.ObjectId(dto.quizId),
      candidate: dto.candidate,
      deviceId: dto.deviceId,
      candidateKey,
      status: 'in_progress',
      startedAt: new Date(),
    });

    return this.toResponse(created.toObject());
  }

  async findOne(id: string) {
    return this.getResponse(id);
  }

  async saveAnswer(id: string, dto: SaveAnswerDto) {
    const submission = await this.findInProgress(id);

    const question = await this.questionModel.findById(dto.questionId).lean();
    if (!question) throw new NotFoundException('Question not found');
    if (question.quizId.toString() !== submission.quizId.toString()) {
      throw new BadRequestException('Question does not belong to quiz');
    }

    const quiz = await this.quizModel.findById(submission.quizId).lean();
    if (!quiz) throw new NotFoundException('Quiz not found');
    if (this.isTimeOver(quiz, submission.startedAt)) {
      throw new ForbiddenException('Time is over.');
    }

    await this.submissionModel.updateOne(
      { _id: submission._id },
      { $set: { [`answers.${dto.questionId}`]: dto.value } },
    );

    return this.getResponse(id);
  }

  async toggleFlag(id: string, questionId: string) {
    return this.toggle(id, 'flags', questionId);
  }

  async toggleBookmark(id: string, questionId: string) {
    return this.toggle(id, 'bookmarks', questionId);
  }

  async submit(id: string, dto?: SubmitSubmissionDto) {
    const submission = await this.submissionModel.findById(id).lean();
    if (!submission) throw new NotFoundException('Submission not found');
    if (submission.status !== 'in_progress') {
      throw new BadRequestException('Submission already submitted');
    }

    const quiz = await this.quizModel.findById(submission.quizId).lean();
    if (!quiz) throw new NotFoundException('Quiz not found');

    const questions = await this.questionModel.find({ quizId: quiz._id }).lean();

    let totalPossible = 0;
    let totalEarned = 0;
    let hasPendingManualGrade = false;

    for (const question of questions) {
      const answer = (submission.answers ?? {})[question._id.toString()];
      totalPossible += question.points ?? 1;

      if (this.isManualQuestion(question.type)) {
        // Essay / short answer: graded manually, 0 until then
        if (this.hasManualAnswer(answer)) hasPendingManualGrade = true;
        continue;
      }

      totalEarned += this.gradingService.gradeQuestion(question, answer).earned;
    }

    const status = this.isTimeOver(quiz, submission.startedAt)
      ? 'expired'
      : hasPendingManualGrade
        ? 'submitted'
        : 'graded';

    await this.submissionModel.updateOne(
      { _id: submission._id },
      {
        $set: {
          status,
          submittedAt: new Date(),
          score: round2(totalEarned),
          percentage: totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 100) : 0,
          timeSpentSeconds: dto?.timeSpentSeconds,
        },
      },
    );

    return this.getResponse(id);
  }

  async grade(submissionId: string, dto: GradeSubmissionDto, user: AuthUser) {
    const submission = await this.submissionModel.findById(submissionId);
    if (!submission) throw new NotFoundException('Submission not found');
    if (submission.status === 'in_progress') {
      throw new BadRequestException('Cannot grade a submission that is still in progress');
    }

    const quiz = await this.assertQuizOwner(String(submission.quizId), user.id);
    const questions = await this.questionModel.find({ quizId: quiz._id }).lean();

    const question = questions.find((item) => item._id.toString() === dto.questionId);
    if (!question) throw new NotFoundException('Question does not belong to this quiz');
    if (!this.isManualQuestion(question.type)) {
      throw new BadRequestException('Only essay and short-answer questions can be manually graded');
    }
    if (!this.hasManualAnswer(submission.answers?.[dto.questionId])) {
      throw new BadRequestException('Cannot grade a question without an answer');
    }

    const maxPoints = question.points ?? 1;
    if (!Number.isFinite(dto.score) || dto.score < 0 || dto.score > maxPoints) {
      throw new BadRequestException(`Score must be between 0 and ${maxPoints}`);
    }

    const manualGrades = { ...(submission.manualGrades ?? {}) };
    manualGrades[dto.questionId] = {
      score: dto.score,
      feedback: dto.feedback?.trim() ?? '',
      gradedAt: new Date(),
      gradedBy: user.id,
    };

    let totalEarned = 0;
    let totalPossible = 0;
    let hasPendingManualGrade = false;

    for (const q of questions) {
      const questionId = q._id.toString();
      const answer = submission.answers?.[questionId];
      totalPossible += q.points ?? 1;

      if (this.isManualQuestion(q.type)) {
        if (!this.hasManualAnswer(answer)) continue;
        const manualGrade = manualGrades[questionId];
        if (manualGrade) totalEarned += manualGrade.score;
        else hasPendingManualGrade = true;
        continue;
      }

      totalEarned += this.gradingService.gradeQuestion(q, answer).earned;
    }

    submission.manualGrades = manualGrades;
    submission.markModified('manualGrades');
    submission.score = round2(totalEarned);
    submission.percentage =
      totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 100) : 0;
    submission.status = hasPendingManualGrade
      ? submission.status === 'expired' ? 'expired' : 'submitted'
      : 'graded';

    await submission.save();

    return this.toResponse(submission.toObject());
  }

  async remove(id: string, userId: string) {
    const submission = await this.submissionModel.findById(id);
    if (!submission) throw new NotFoundException('Submission not found');
    await this.assertQuizOwner(String(submission.quizId), userId);
    await submission.deleteOne();
    return { success: true };
  }

  async findByQuiz(quizId: string, userId: string) {
    if (!Types.ObjectId.isValid(quizId)) {
      throw new BadRequestException('Invalid quizId');
    }

    await this.assertQuizOwner(quizId, userId);

    const submissions = await this.submissionModel
      .find({ quizId: new Types.ObjectId(quizId) })
      .sort({ createdAt: -1 })
      .lean();

    return submissions.map((submission) => this.toResponse(submission));
  }

  // ---------- helpers ----------

  private async assertQuizOwner(quizId: string, userId: string) {
    const quiz = await this.quizModel.findById(quizId).lean();
    if (!quiz) throw new NotFoundException('Quiz not found');
    if (String(quiz.createdBy) !== String(userId)) {
      throw new ForbiddenException('You do not have permission for this quiz');
    }
    return quiz;
  }

  private async findInProgress(id: string) {
    const submission = await this.submissionModel.findById(id);
    if (!submission) throw new NotFoundException('Submission not found');
    if (submission.status !== 'in_progress') {
      throw new ForbiddenException('Submission already submitted');
    }
    return submission;
  }

  private async toggle(id: string, field: 'flags' | 'bookmarks', questionId: string) {
    const submission = await this.findInProgress(id);
    const update = submission[field].includes(questionId)
      ? { $pull: { [field]: questionId } }
      : { $addToSet: { [field]: questionId } };

    await this.submissionModel.updateOne({ _id: submission._id }, update);
    return this.getResponse(id);
  }

  private async getResponse(id: string) {
    const submission = await this.submissionModel.findById(id).lean();
    if (!submission) throw new NotFoundException('Submission not found');
    return this.toResponse(submission);
  }

  /** Adds `id` and hides internal fields. */
  private toResponse(submission: any) {
    const { deviceId, candidateKey, ...rest } = submission;
    return { ...rest, id: String(submission._id) };
  }

  private isTimeOver(
    quiz: { estimatedTime?: number; settings?: { unlimitedTime?: boolean } },
    startedAt?: Date | string,
  ): boolean {
    const minutes = quiz.estimatedTime ?? 0;
    if (!startedAt || minutes <= 0 || quiz.settings?.unlimitedTime === true) return false;
    const deadline = new Date(startedAt).getTime() + minutes * 60_000 + 30_000; // 30s grace
    return Date.now() > deadline;
  }

  private isManualQuestion(type: string): boolean {
    return type === 'essay' || type === 'short_answer';
  }

  private hasManualAnswer(answer: any): boolean {
    const text = answer?.content?.text;
    if (typeof text === 'string' && text.trim()) return true;

    const html = answer?.content?.html;
    if (typeof html !== 'string') return false;
    return Boolean(
      html.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/gi, ' ').trim(),
    );
  }
}
