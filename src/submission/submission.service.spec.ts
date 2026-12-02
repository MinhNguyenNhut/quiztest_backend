import type { Model } from 'mongoose';
import type { GradingService } from './grading/grading.service';
import type { QuestionDocument } from '../question/schemas/question.schema';
import type { QuizDocument } from '../quiz/schemas/quiz.schema';
import type { SubmissionDocument } from './schemas/submission.schema';
import { SubmissionService } from './submission.service';

const NOW = new Date('2026-12-02T00:00:00.000Z').getTime();

function createService(elapsedSeconds: number) {
  const submissionId = 'submission-id';
  const quizId = 'quiz-id';
  const submission = {
    _id: { toString: () => submissionId },
    quizId: { toString: () => quizId },
    status: 'in_progress',
    startedAt: new Date(NOW - elapsedSeconds * 1000),
    answers: {},
  };
  const updatedSubmission = {
    ...submission,
    status: elapsedSeconds > 60 ? 'expired' : 'submitted',
  };

  const submissionModel = {
    findById: jest
      .fn()
      .mockReturnValueOnce({ lean: jest.fn().mockResolvedValue(submission) })
      .mockReturnValueOnce({ lean: jest.fn().mockResolvedValue(updatedSubmission) }),
    updateOne: jest.fn().mockResolvedValue(undefined),
  };
  const quizModel = {
    findById: jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: quizId, estimatedTime: 1 }),
    }),
  };
  const questionModel = {
    find: jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue([]),
    }),
  };
  const gradingService = { gradeQuestion: jest.fn() };

  const service = new SubmissionService(
    submissionModel as unknown as Model<SubmissionDocument>,
    quizModel as unknown as Model<QuizDocument>,
    questionModel as unknown as Model<QuestionDocument>,
    gradingService as unknown as GradingService,
  );

  return { service, submissionModel, submissionId };
}

describe('SubmissionService.submit expiration handling', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('does not expire a one-minute quiz before 60 seconds have elapsed', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    const { service, submissionModel, submissionId } = createService(59);

    const result = await service.submit(submissionId);

    expect(submissionModel.updateOne.mock.calls[0][1].$set.status).toBe('submitted');
    expect(result.status).toBe('submitted');
  });

  it('expires a one-minute quiz after 60 seconds have elapsed', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    const { service, submissionModel, submissionId } = createService(61);

    const result = await service.submit(submissionId);

    expect(submissionModel.updateOne.mock.calls[0][1].$set.status).toBe('expired');
    expect(result.status).toBe('expired');
  });
});
