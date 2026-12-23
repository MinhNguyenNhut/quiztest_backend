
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
    const quiz = await this.quizModel.findById(dto.quizId);

    if (!quiz) {
      throw new NotFoundException('Quiz not found');
    }

    const now = new Date();

    const created = await this.submissionModel.create({
      quizId: quiz._id,
      candidate: dto.candidate,
      answers: {},
      flags: [],
      bookmarks: [],
      manualGrades: {},
      startedAt: now,
      status: 'in_progress',
    } as any);

    return created.toJSON();
  }

  async findOne(id: string) {
    const submission = await this.submissionModel.findById(id).lean();

    if (!submission) {
      throw new NotFoundException('Submission not found');
    }

    return {
      ...submission,
      id: submission._id?.toString(),
    };
  }

  async saveAnswer(id: string, dto: SaveAnswerDto) {
    const submission = await this.submissionModel.findById(id);

    if (!submission) {
      throw new NotFoundException('Submission not found');
    }

    if (submission.status !== 'in_progress') {
      throw new ForbiddenException('Submission already submitted');
    }

    const question = await this.questionModel
      .findById(dto.questionId)
      .lean();

    if (!question) {
      throw new NotFoundException('Question not found');
    }

    if (question.quizId.toString() !== submission.quizId.toString()) {
      throw new BadRequestException('Question does not belong to quiz');
    }

    const key = `answers.${dto.questionId}`;

    await this.submissionModel.updateOne(
      { _id: submission._id },
      { $set: { [key]: dto.value } },
    );

    const updated = await this.submissionModel.findById(id).lean();

    if (!updated) {
      throw new NotFoundException('Submission not found after update');
    }

    return {
      ...updated,
      id: updated._id?.toString(),
    };
  }

  async toggleFlag(id: string, questionId: string) {
    const submission = await this.submissionModel.findById(id);

    if (!submission) {
      throw new NotFoundException('Submission not found');
    }

    const exists = submission.flags.includes(questionId);

    if (exists) {
      await this.submissionModel.updateOne(
        { _id: submission._id },
        { $pull: { flags: questionId } },
      );
    } else {
      await this.submissionModel.updateOne(
        { _id: submission._id },
        { $addToSet: { flags: questionId } },
      );
    }

    const updated = await this.submissionModel.findById(id).lean();

    if (!updated) {
      throw new NotFoundException('Submission not found after flag update');
    }

    return {
      ...updated,
      id: updated._id?.toString(),
    };
  }

  async toggleBookmark(id: string, questionId: string) {
    const submission = await this.submissionModel.findById(id);

    if (!submission) {
      throw new NotFoundException('Submission not found');
    }

    const exists = submission.bookmarks.includes(questionId);

    if (exists) {
      await this.submissionModel.updateOne(
        { _id: submission._id },
        { $pull: { bookmarks: questionId } },
      );
    } else {
      await this.submissionModel.updateOne(
        { _id: submission._id },
        { $addToSet: { bookmarks: questionId } },
      );
    }

    const updated = await this.submissionModel.findById(id).lean();

    if (!updated) {
      throw new NotFoundException('Submission not found after bookmark update');
    }

    return {
      ...updated,
      id: updated._id?.toString(),
    };
  }

  async submit(id: string, dto?: SubmitSubmissionDto) {
    const submission = await this.submissionModel.findById(id).lean();

    if (!submission) {
      throw new NotFoundException('Submission not found');
    }

    if (submission.status !== 'in_progress') {
      throw new BadRequestException('Submission already submitted');
    }

    const quiz = await this.quizModel.findById(submission.quizId).lean();

    if (!quiz) {
      throw new NotFoundException('Quiz not found');
    }

    const questions = await this.questionModel
      .find({ quizId: quiz._id })
      .lean();

    let totalPossible = 0;
    let totalEarned = 0;
    let hasPendingManualGrade = false;

    for (const question of questions) {
      const questionId = question._id.toString();
      const answer = (submission.answers ?? {})[questionId];
      const maxPoints = question.points ?? 1;

      totalPossible += maxPoints;

      if (this.isManualQuestion(question.type)) {
        if (this.hasManualAnswer(answer)) {
          hasPendingManualGrade = true;
        }

        // Câu Essay / Short Answer được chấm thủ công.
        // Chưa có điểm thì tạm tính 0.
        continue;
      }

      const result = this.gradingService.gradeQuestion(
        question,
        answer,
      );

      totalEarned += result.earned;
    }

    const percentage =
      totalPossible > 0
        ? Math.round((totalEarned / totalPossible) * 100)
        : 0;

    // Kiểm tra thời gian làm bài.
    let isExpired = false;

    if (quiz.estimatedTime && submission.startedAt) {
      const started = new Date(submission.startedAt);
      const elapsed = (Date.now() - started.getTime()) / 1000;
      const timeLimitSeconds = quiz.estimatedTime * 60;

      isExpired =
        quiz.estimatedTime > 0 &&
        elapsed > timeLimitSeconds;
    }

    const status = isExpired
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
          score: totalEarned,
          percentage,
          timeSpentSeconds: dto?.timeSpentSeconds,
        },
      },
    );

    const updated = await this.submissionModel.findById(id).lean();

    if (!updated) {
      throw new NotFoundException('Submission not found after submit');
    }

    return {
      ...updated,
      id: updated._id?.toString(),
    };
  }

  async grade(
    submissionId: string,
    dto: GradeSubmissionDto,
    user: AuthUser,
  ) {
    const submission =
      await this.submissionModel.findById(submissionId);

    if (!submission) {
      throw new NotFoundException('Submission not found');
    }

    if (submission.status === 'in_progress') {
      throw new BadRequestException(
        'Cannot grade a submission that is still in progress',
      );
    }

    const quiz = await this.quizModel.findById(submission.quizId);

    if (!quiz) {
      throw new NotFoundException('Quiz not found');
    }

    // Kiểm tra quyền sở hữu quiz.
    if (quiz.createdBy !== user.id) {
      throw new ForbiddenException(
        'You do not have permission to grade this submission',
      );
    }

    // Lấy tất cả câu hỏi của quiz.
    const questions = await this.questionModel
      .find({ quizId: quiz._id })
      .lean();

    const question = questions.find(
      (item) => item._id.toString() === dto.questionId,
    );

    if (!question) {
      throw new NotFoundException(
        'Question does not belong to this quiz',
      );
    }

    if (!this.isManualQuestion(question.type)) {
      throw new BadRequestException(
        'Only essay and short-answer questions can be manually graded',
      );
    }

    const answer = submission.answers?.[dto.questionId];

    if (!this.hasManualAnswer(answer)) {
      throw new BadRequestException(
        'Cannot grade a question without an answer',
      );
    }

    const maxPoints = question.points ?? 1;

    if (
      !Number.isFinite(dto.score) ||
      dto.score < 0 ||
      dto.score > maxPoints
    ) {
      throw new BadRequestException(
        `Score must be between 0 and ${maxPoints}`,
      );
    }

    // Sao chép dữ liệu điểm đã chấm.
    const manualGrades = {
      ...(submission.manualGrades ?? {}),
    };

    manualGrades[dto.questionId] = {
      score: dto.score,
      feedback: dto.feedback?.trim() ?? '',
      gradedAt: new Date(),
      gradedBy: user.id,
    };

    // Tính lại toàn bộ điểm.
    let totalEarned = 0;
    let totalPossible = 0;
    let hasPendingManualGrade = false;

    for (const q of questions) {
      const questionId = q._id.toString();
      const questionMaxPoints = q.points ?? 1;
      const questionAnswer = submission.answers?.[questionId];

      totalPossible += questionMaxPoints;

      if (this.isManualQuestion(q.type)) {
        if (!this.hasManualAnswer(questionAnswer)) {
          // Câu bỏ trống được tính 0, không chờ chấm.
          continue;
        }

        const manualGrade = manualGrades[questionId];

        if (!manualGrade) {
          hasPendingManualGrade = true;
          continue;
        }

        totalEarned += manualGrade.score;
        continue;
      }

      const result = this.gradingService.gradeQuestion(
        q,
        questionAnswer,
      );

      // Giữ nguyên quy ước điểm của GradingService hiện tại.
      totalEarned += result.earned;
    }

    const percentage =
      totalPossible > 0
        ? Math.round((totalEarned / totalPossible) * 100)
        : 0;

    // Nếu bài đã hết giờ, giữ trạng thái expired trong lúc chờ chấm.
    // Khi tất cả câu đã chấm, chuyển sang graded.
    const nextStatus = hasPendingManualGrade
      ? submission.status === 'expired'
        ? 'expired'
        : 'submitted'
      : 'graded';

    submission.manualGrades = manualGrades;
    submission.markModified('manualGrades');
    submission.score = totalEarned;
    submission.percentage = percentage;
    submission.status = nextStatus as any;

    // Mixed field cần markModified để Mongoose nhận thay đổi.
    submission.markModified('manualGrades');

    await submission.save();

    return submission.toJSON();
  }

  async remove(id: string) {
    const submission = await this.submissionModel.findById(id);

    if (!submission) {
      throw new NotFoundException('Submission not found');
    }

    await submission.deleteOne();

    return { success: true };
  }

  async findByQuiz(quizId: string) {
    if (!Types.ObjectId.isValid(quizId)) {
      throw new BadRequestException('Invalid quizId');
    }

    const submissions = await this.submissionModel
      .find({ quizId: new Types.ObjectId(quizId) })
      .sort({ createdAt: -1 })
      .lean();

    return submissions.map((submission) => ({
      ...submission,
      id: submission._id?.toString(),
    }));
  }

  private isManualQuestion(type: string): boolean {
    return type === 'essay' || type === 'short_answer';
  }

  private hasManualAnswer(answer: any): boolean {
    if (!answer) {
      return false;
    }

    const text = answer?.content?.text;

    if (typeof text === 'string' && text.trim()) {
      return true;
    }

    const html = answer?.content?.html;

    if (typeof html === 'string') {
      const plainText = html
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&#160;/gi, ' ')
        .trim();

      return Boolean(plainText);
    }

    return false;
  }
}
