import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { QueryFilter, Model, Types } from 'mongoose';
import { CreateQuizDto } from './dto/create-quiz.dto';
import { UpdateQuizDto } from './dto/update-quiz.dto';
import { Quiz, QuizDocument } from './schemas/quiz.schema';
import { Question, QuestionDocument } from '../question/schemas/question.schema';
import { ReorderQuestionsDto } from './dto/reorder-questions.dto';
import { UserService } from 'src/user/user.service';

@Injectable()
export class QuizService {
  constructor(
    @InjectModel(Quiz.name) private quizModel: Model<QuizDocument>,
    @InjectModel(Question.name) private questionModel: Model<QuestionDocument>,
    private userService: UserService,
  ) { }

  async create(dto: CreateQuizDto) {
    const created = await this.quizModel.create(dto as any);
    return created.toJSON();
  }

  async findAll(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.quizModel.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      this.quizModel.countDocuments(),
    ]);
    return {
      data: items.map((i) => ({
        ...i,
        id: i._id?.toString(),
        questionCount: i.questionIds?.length ?? 0,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findPublic(search: string, page: number, limit: number) {
    const safePage = Math.max(Number.isFinite(page) ? page : 1, 1);
    const safeLimit = Math.min(Math.max(Number.isFinite(limit) ? limit : 9, 1), 50);
    const term = search.trim();

    const filter: QueryFilter<QuizDocument> = {};
    if (term) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { title: { $regex: escaped, $options: 'i' } },
        { description: { $regex: escaped, $options: 'i' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.quizModel
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      this.quizModel.countDocuments(filter),
    ]);

    return {
      data: items.map((i) => ({
        ...i,
        id: i._id?.toString(),
        questionCount: i.questionIds?.length ?? 0,
      })),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async findOne(id: string) {
    const quiz = await this.quizModel.findById(id).lean();
    if (!quiz) throw new NotFoundException('Quiz not found');

    const [questions, userCreated] = await Promise.all([
      this.questionModel.find({ quizId: quiz._id }).sort({ order: 1 }).lean(),
      this.userService.getNameById(quiz.createdBy),
    ]);

    return {
      ...quiz,
      id: quiz._id.toString(),
      userCreated,
      questions: questions.map((q) => ({ ...q, id: q._id?.toString() })),
      questionCount: questions.length,
    };
  }

  async update(id: string, dto: UpdateQuizDto) {
    const updated = await this.quizModel.findByIdAndUpdate(id, dto as any, { new: true }).lean();
    if (!updated) throw new NotFoundException('Quiz not found');
    return { ...updated, id: updated._id?.toString() };
  }

  async remove(id: string) {
    const quiz = await this.quizModel.findById(id);
    if (!quiz) throw new NotFoundException('Quiz not found');
    // delete associated questions
    await this.questionModel.deleteMany({ quizId: quiz._id });
    await quiz.deleteOne();
    return { success: true };
  }

  async patchCandidateFields(id: string, candidateFieldsConfig: any) {
    const updated = await this.quizModel.findByIdAndUpdate(id, { candidateFieldsConfig }, { new: true }).lean();
    if (!updated) throw new NotFoundException('Quiz not found');
    return { ...updated, id: updated._id?.toString() };
  }

  async reorderQuestions(id: string, dto: ReorderQuestionsDto) {
    const quiz = await this.quizModel.findById(id);
    if (!quiz) throw new NotFoundException('Quiz not found');
    quiz.questionIds = dto.questionIds.map((s) => new Types.ObjectId(s));
    await quiz.save();
    return { id: quiz._id.toString(), questionIds: quiz.questionIds.map((q) => q.toString()) };
  }

  async getQuestions(id: string) {
    const quiz = await this.quizModel.findById(id);
    if (!quiz) throw new NotFoundException('Quiz not found');
    const questions = await this.questionModel.find({ quizId: quiz._id }).sort({ order: 1 }).lean();
    return questions.map((q) => ({ ...q, id: q._id?.toString() }));
  }

  async findByUser(userId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const filter = { createdBy: userId };
    const [items, total] = await Promise.all([
      this.quizModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      this.quizModel.countDocuments(filter),
    ]);
    return {
      data: items.map((i) => ({
        ...i,
        id: i._id?.toString(),
        questionCount: i.questionIds?.length ?? 0,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async assertOwner(quizId: string, userId: string) {
    const quiz = await this.quizModel.findById(quizId).lean();
    if (!quiz) throw new NotFoundException('Quiz not found');
    if (quiz.createdBy !== userId) {
      throw new ForbiddenException('You do not have permission for this quiz');
    }
  }

  async assertQuestionOwner(questionId: string, userId: string) {
    const question = await this.questionModel.findById(questionId).lean();
    if (!question) throw new NotFoundException('Question not found');
    await this.assertOwner(String(question.quizId), userId);
  }
}
