import { BadGatewayException } from '@nestjs/common';
import type { AiProvider } from './ai-provider.interface';
import { AiQuizService } from './ai-quiz.service';
import { GenerateAiQuizDto } from './dto/generate-ai-quiz.dto';
import { QuestionType } from '../common/types/question-content.type';

const request: GenerateAiQuizDto = {
  prompt: 'Create a question about React.',
  questionCount: 1,
  difficulty: 'easy',
  language: 'en',
  questionTypes: [QuestionType.MULTIPLE_CHOICE],
};

const validQuiz = {
  title: 'React quiz',
  description: 'A quiz about React.',
  estimatedTime: 5,
  questions: [
    {
      type: QuestionType.MULTIPLE_CHOICE,
      title: 'What is a React hook?',
      content: { html: '', text: '<script>alert(1)</script>' },
      points: 1,
      difficulty: 'easy',
      tags: ['React'],
      options: [
        { text: 'A function for using React features', isCorrect: true },
        { text: 'A browser plugin', isCorrect: false },
      ],
      explanation: { html: '', text: 'Hooks let function components use React features.' },
    },
  ],
};

describe('AiQuizService', () => {
  it('retries invalid model output and returns safe form values', async () => {
    const prompts: string[] = [];
    const outputs = [
      JSON.stringify({ ...validQuiz, questions: [] }),
      JSON.stringify(validQuiz),
    ];
    const provider: AiProvider = {
      generateJson: async (_systemPrompt, userPrompt) => {
        prompts.push(userPrompt);
        return outputs.shift() ?? '';
      },
    };
    const service = new AiQuizService(provider);

    const result = await service.generate(request);

    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain('Expected exactly 1 questions.');
    expect(result.questions[0].content.html).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(result.questions[0].options[0].id).toBeTruthy();
  });

  it('returns a clear 502 when output remains invalid after one retry', async () => {
    const provider: AiProvider = {
      generateJson: async () => JSON.stringify({ ...validQuiz, questions: [] }),
    };
    const service = new AiQuizService(provider);

    await expect(service.generate(request)).rejects.toBeInstanceOf(BadGatewayException);
  });
});
