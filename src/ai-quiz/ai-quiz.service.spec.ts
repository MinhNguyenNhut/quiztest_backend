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
    expect(prompts[0]).toContain('multiple_choice: 1');
    expect(result.questions[0].content.html).toBe(
      '&lt;script&gt;alert(1)&lt;/script&gt;',
    );
    expect(result.questions[0].options[0].id).toBeTruthy();
  });

  it('uses the referenced PDF page image and embeds it in its generated question', async () => {
    const sourceImage = { pageNumber: 2, data: 'YWJj' };
    let receivedImages: typeof sourceImage[] | undefined;
    let receivedPrompt = '';
    const quizWithImage = {
      ...validQuiz,
      questions: [
        {
          ...validQuiz.questions[0],
          sourceImagePageNumber: 2,
          sourceImageRegion: { x: 0.2, y: 0.3, width: 0.3, height: 0.2 },
        },
      ],
    };
    const provider: AiProvider = {
      generateJson: async (_systemPrompt, userPrompt, _schema, images) => {
        receivedPrompt = userPrompt;
        receivedImages = images;
        return JSON.stringify(quizWithImage);
      },
    };
    const service = new AiQuizService(provider);

    const result = await service.generate({
      ...request,
      sourceImages: [sourceImage],
    });

    expect(receivedPrompt).toContain('pages 2');
    expect(receivedImages).toEqual([sourceImage]);
    expect(result.questions[0].content.html).toContain(
      'src="data:image/jpeg;base64,YWJj"',
    );
    expect(result.questions[0]).not.toHaveProperty('sourceImagePageNumber');
  });

  it('extracts every detected PDF question regardless of selected count and types', async () => {
    let receivedPrompt = '';
    let receivedSystemPrompt = '';
    const extractedQuiz = {
      ...validQuiz,
      questions: [
        {
          ...validQuiz.questions[0],
          title: 'Question 1',
          sourceImagePageNumber: 13,
          sourceImageRegion: { x: 0.2, y: 0.3, width: 0.3, height: 0.2 },
        },
        {
          ...validQuiz.questions[0],
          type: QuestionType.SHORT_ANSWER,
          title: 'Question 2',
          options: [],
          expectedAnswer: 'A variable stores a value.',
          content: {
            html: '',
            text: 'What does a variable store?',
          },
        },
      ],
    };
    const provider: AiProvider = {
      generateJson: async (systemPrompt, userPrompt) => {
        receivedSystemPrompt = systemPrompt;
        receivedPrompt = userPrompt;
        return JSON.stringify(extractedQuiz);
      },
    };
    const service = new AiQuizService(provider);

    const result = await service.generate({
      ...request,
      prompt: 'Extract questions from this PDF.',
      autoExtractQuestions: true,
      sourcePages: [
        { pageNumber: 13, text: 'Two questions are printed on this page.', imageData: 'YWJj' },
      ],
    });

    expect(receivedPrompt).toContain('Extract every distinct exam question');
    expect(receivedPrompt).toContain('Ignore the selected question count and question types');
    expect(receivedPrompt).not.toContain('Requested number of questions');
    expect(receivedSystemPrompt).toContain('Never use a whole-page crop');
    expect(receivedSystemPrompt).toContain('sourceImageRegion');
    expect(receivedSystemPrompt).toContain('Remove source exam numbering labels');
    expect(receivedSystemPrompt).toContain('sourceExamTitle');
    expect(receivedSystemPrompt).toContain(
      'Put each answer choice only in options',
    );
    expect(receivedSystemPrompt).toContain(
      'make its wording explicitly refer to that visual',
    );
    expect(receivedSystemPrompt).toContain(
      'Ensure its answer and explanation are supported by that exact visual',
    );
    expect(receivedSystemPrompt).toContain('Answer/solution/guide-only pages are reference material');
    expect(receivedSystemPrompt).toContain('question-generation guides');
    expect(receivedSystemPrompt).toContain('do not repeat a question');
    expect(receivedSystemPrompt).toContain('tight normalized bounding box');
    expect(receivedSystemPrompt).toContain('very small margin');
    expect(receivedSystemPrompt).toContain('nearby question or answer text');
    expect(receivedSystemPrompt).toContain('exclude surrounding question prose');
    expect(receivedPrompt).toContain('complete table border and headings');
    expect(result.questions).toHaveLength(2);
    expect(result.questions.map(({ type }) => type)).toEqual([
      QuestionType.MULTIPLE_CHOICE,
      QuestionType.SHORT_ANSWER,
    ]);
    expect(result.questions[0].content.html).not.toContain('<img');
    expect(result.questions[0].sourceImagePageNumber).toBe(13);
    expect(result.questions[0].sourceImageRegion).toEqual({
      x: 0.2,
      y: 0.3,
      width: 0.3,
      height: 0.2,
    });
  });

  it('removes source exam numbers from question titles and content', async () => {
    const questionText =
      'Đường cong trong hình bên là đồ thị của một hàm số.';
    const quizWithNumber = {
      ...validQuiz,
      questions: [
        {
          ...validQuiz.questions[0],
          title: 'Câu 22',
          content: {
            html: '',
            text: `Câu 22\n\n${questionText}`,
          },
        },
      ],
    };
    const provider: AiProvider = {
      generateJson: async () => JSON.stringify(quizWithNumber),
    };
    const service = new AiQuizService(provider);

    const result = await service.generate(request);

    expect(result.questions[0].content.text).toBe(questionText);
    expect(result.questions[0].title).toBe(questionText);
  });

  it('keeps duplicated answer choices out of question content', async () => {
    const stem =
      'Anh: "You should watch English movies without ___ to improve your English listening skills."\nNam: "Oh, thanks for your advice."';
    const choices = ['themes', 'subtitles', 'lyrics', 'details'];
    const duplicatedChoiceList = choices
      .map((choice, index) => `${String.fromCharCode(65 + index)}. ${choice}`)
      .join('\n');
    let receivedSystemPrompt = '';
    const quizWithChoicesInContent = {
      ...validQuiz,
      questions: [
        {
          ...validQuiz.questions[0],
          title: `${stem}\n${duplicatedChoiceList}`,
          content: {
            html: '',
            text: `${stem}\n${duplicatedChoiceList}`,
          },
          options: choices.map((text, index) => ({
            text,
            isCorrect: index === 1,
          })),
        },
      ],
    };
    const provider: AiProvider = {
      generateJson: async (systemPrompt) => {
        receivedSystemPrompt = systemPrompt;
        return JSON.stringify(quizWithChoicesInContent);
      },
    };
    const service = new AiQuizService(provider);

    const result = await service.generate(request);

    expect(receivedSystemPrompt).toContain(
      'Put each answer choice only in options',
    );
    expect(result.questions[0].content.text).toBe(stem);
    expect(result.questions[0].content.html).not.toContain('subtitles');
    expect(result.questions[0].options.map(({ text }) => text)).toEqual(choices);
    expect(result.questions[0].title).toBe(stem);
  });

  it('groups clearly labeled PDF exams into separate quiz drafts', async () => {
    const makeQuestion = (
      title: string,
      sourceExamTitle: string,
      contentText: string,
    ) => ({
      ...validQuiz.questions[0],
      title,
      sourceExamTitle,
      content: { html: '', text: contentText },
    });
    const provider: AiProvider = {
      generateJson: async () =>
        JSON.stringify({
          ...validQuiz,
          questions: [
            makeQuestion('Question 1', 'Midterm Exam - Part I', 'Find x when x + 1 = 3.'),
            makeQuestion('Question 2', 'Midterm Exam - Part II', 'Find y when y + 2 = 5.'),
            makeQuestion('Question 1', 'Final Exam', 'Find z when z + 4 = 9.'),
          ],
        }),
    };
    const service = new AiQuizService(provider);

    const result = await service.generate({
      ...request,
      autoExtractQuestions: true,
      sourcePages: [{ pageNumber: 1, text: 'Midterm Exam and Final Exam.' }],
    });

    expect(result.title).toBe('Midterm Exam');
    expect(result.questions).toHaveLength(2);
    expect(result.additionalQuizzes).toHaveLength(1);
    expect(result.additionalQuizzes?.[0].title).toBe('Final Exam');
    expect(result.additionalQuizzes?.[0].questions).toHaveLength(1);
    expect(result.questions[0]).not.toHaveProperty('sourceExamTitle');
  });

  it('removes repeated question text copied into answer pages across batches', async () => {
    let callNumber = 0;
    const repeatedQuestion = {
      ...validQuiz.questions[0],
      content: { html: '', text: 'What is the value of 2 + 2?' },
    };
    const provider: AiProvider = {
      generateJson: async () => {
        callNumber += 1;
        return JSON.stringify({
          ...validQuiz,
          questions: [
            {
              ...repeatedQuestion,
              title: callNumber === 1 ? 'Question 1' : 'Answer guide copy',
            },
          ],
        });
      },
    };
    const service = new AiQuizService(provider);

    const result = await service.generate({
      ...request,
      autoExtractQuestions: true,
      sourcePages: [
        { pageNumber: 1, text: 'Exam question page.' },
        { pageNumber: 2, text: 'Instructions.' },
        { pageNumber: 3, text: 'Answer key and solutions.' },
      ],
    });

    expect(callNumber).toBe(2);
    expect(result.questions).toHaveLength(1);
    expect(result.description).toContain(
      'Duplicate questions repeated in answer/solution sections were removed.',
    );
  });

  it('uses small PDF batches and preserves questions and image page numbers', async () => {
    const batchPageNumbers: number[][] = [];
    let callNumber = 0;
    const provider: AiProvider = {
      generateJson: async (_systemPrompt, _userPrompt, _schema, images) => {
        callNumber += 1;
        batchPageNumbers.push((images ?? []).map(({ pageNumber }) => pageNumber));
        return JSON.stringify({
          ...validQuiz,
          questions: [
            {
              ...validQuiz.questions[0],
              title: `Question ${callNumber}`,
              content: { html: '', text: `Question content ${callNumber}` },
              sourceImagePageNumber: images?.[0]?.pageNumber,
              ...(images?.[0]
                ? {
                    sourceImageRegion: {
                      x: 0.25,
                      y: 0.3,
                      width: 0.4,
                      height: 0.3,
                    },
                  }
                : {}),
            },
          ],
        });
      },
    };
    const service = new AiQuizService(provider);

    const result = await service.generate({
      ...request,
      autoExtractQuestions: true,
      sourcePages: Array.from({ length: 13 }, (_, index) => ({
        pageNumber: index + 1,
        text: `Page ${index + 1} has one question.`,
        imageData: 'YWJj',
      })),
    });

    expect(batchPageNumbers).toEqual([
      [1, 2],
      [3, 4],
      [5, 6],
      [7, 8],
      [9, 10],
      [11, 12],
      [13],
    ]);
    expect(result.questions).toHaveLength(7);
    expect(result.questions[6].content.html).not.toContain('<img');
    expect(result.questions[6].sourceImagePageNumber).toBe(13);
    expect(result.questions[6].sourceImageRegion).toEqual({
      x: 0.25,
      y: 0.3,
      width: 0.4,
      height: 0.3,
    });
  });

  it('repairs invalid extracted multiple-choice questions before failing the PDF', async () => {
    const prompts: string[] = [];
    const invalidQuiz = {
      ...validQuiz,
      questions: [
        {
          ...validQuiz.questions[0],
          title: 'Which answer is correct?',
          options: [{ text: 'Answer A', isCorrect: true }],
          sourceImagePageNumber: 1,
        },
      ],
    };
    const provider: AiProvider = {
      generateJson: async (_systemPrompt, userPrompt) => {
        prompts.push(userPrompt);
        return JSON.stringify(prompts.length === 1 ? invalidQuiz : validQuiz);
      },
    };
    const service = new AiQuizService(provider);

    const result = await service.generate({
      ...request,
      autoExtractQuestions: true,
      sourcePages: [
        { pageNumber: 1, text: 'Which answer is correct?', imageData: 'YWJj' },
      ],
    });

    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain('failed validation');
    expect(prompts[1]).toContain('at least two distinct non-empty options');
    expect(prompts[1]).toContain('valid normalized crop region');
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0].options).toHaveLength(2);
  });

  it('keeps valid PDF questions when another question remains invalid after retries', async () => {
    let attempts = 0;
    const mixedValidityQuiz = {
      ...validQuiz,
      questions: [
        validQuiz.questions[0],
        {
          ...validQuiz.questions[0],
          title: 'Unanswerable choice question',
          options: [{ text: 'Only one option', isCorrect: true }],
        },
      ],
    };
    const provider: AiProvider = {
      generateJson: async () => {
        attempts += 1;
        return JSON.stringify(mixedValidityQuiz);
      },
    };
    const service = new AiQuizService(provider);

    const result = await service.generate({
      ...request,
      autoExtractQuestions: true,
      sourcePages: [{ pageNumber: 1, text: 'Two questions are shown.' }],
    });

    expect(attempts).toBe(3);
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0].title).toBe(validQuiz.questions[0].title);
    expect(result.description).toContain(
      'Some detected PDF questions could not be validated and were omitted.',
    );
  });

  it('formats powers, subscripts, fractions, and square roots in rich text HTML', async () => {
    const quizWithMath = {
      ...validQuiz,
      questions: [
        {
          ...validQuiz.questions[0],
          options: [
            {
              text: '\\frac{1 - \\ln x}{x2 \\ln 3}',
              isCorrect: true,
            },
            {
              text: '\\frac{a3\\sqrt{3}}{3}',
              isCorrect: false,
            },
          ],
          content: {
            html: '',
            text: 'Simplify x^2 + y_10, (a+b)/(c+d), sqrt(x+1), root(3,x), log_2(x), sin(θ)^2+cos(θ)^2=1, x=(-b±sqrt(b^2-4ac))/(2a), a1/2 * a1/3, interval (-\\infty; +infinity), min_([-1;0]} y = -4, a^ 3, 144\\pi, \\frac{a3\\sqrt{3}}{3}, a2 căn 3 4, -3x \\cdot 2 \\cos 2x + 3x \\cdot \\ln 3 \\cdot \\sin 2x + 6 e^(6x) and 6 e6x, \\cot x, \\frac{-x}{\\sin2 x}, and and/or.',
          },
        },
      ],
    };
    const provider: AiProvider = {
      generateJson: async () => JSON.stringify(quizWithMath),
    };
    const service = new AiQuizService(provider);

    const result = await service.generate(request);
    const html = result.questions[0].content.html;

    expect(html).toContain('x<sup>2</sup>');
    expect(html).toContain('y<sub>10</sub>');
    expect(html).toContain('class="math-fraction"');
    expect(html).toContain('a+b');
    expect(html).toContain('c+d');
    expect(html).toContain('class="math-square-root"');
    expect(html).toContain('class="math-nth-root"');
    expect(html).toContain('log<sub>2</sub>');
    expect(html).toContain('sin(θ)<sup>2</sup>');
    expect(html).toContain('cos(θ)<sup>2</sup>');
    expect(result.questions[0].content.text).toContain('a^(1/2) * a^(1/3)');
    expect(result.questions[0].content.text).toContain('interval (-∞; +∞)');
    expect(result.questions[0].content.text).toContain(
      '-3x · 2 cos(2x) + 3x · ln(3) · sin(2x)',
    );
    expect(result.questions[0].content.text).toContain('cot(x), (-x)/(sin(2x))');
    expect(result.questions[0].content.text).toContain('min_[-1;0] y = -4');
    expect(result.questions[0].content.text).toContain('a^2·sqrt(3)/4');
    expect(result.questions[0].content.text).toContain('and 6 e^(6x)');
    expect(result.questions[0].options[0].text).toBe(
      '(1 - ln(x))/(x^2 ln(3))',
    );
    expect(result.questions[0].options[1].text).toBe('(a^3·sqrt(3))/(3)');
    expect(html).toContain('a<sup>1/2</sup> * a<sup>1/3</sup>');
    expect(html).toContain('interval (-∞; +∞)');
    expect(html).toContain('class="math-fraction"');
    expect(html.match(/class="math-fraction"/g) ?? []).toHaveLength(5);
    expect(html).toContain('and/or');
    expect(html).not.toContain('math-formula');
    expect(html).not.toContain('data-latex');
  });

  it('fills requested type quotas on retries, including fill-in-the-blank', async () => {
    const prompts: string[] = [];
    const duplicateChoices = {
      ...validQuiz,
      questions: [
        validQuiz.questions[0],
        {
          ...validQuiz.questions[0],
          title: 'What is another React hook?',
        },
      ],
    };
    const fillInBlank = {
      ...validQuiz,
      questions: [
        {
          type: QuestionType.FILL_IN_BLANK,
          title: 'Complete the React statement',
          content: { html: '', text: 'React hooks are called with ____.' },
          points: 1,
          difficulty: 'easy',
          tags: ['React'],
          options: [],
          blanks: [{ id: 'blank-1', label: 'Blank 1', correctAnswer: 'functions' }],
          explanation: {
            html: '',
            text: 'Hooks are functions that let components use React features.',
          },
        },
      ],
    };
    const outputs = [
      JSON.stringify(duplicateChoices),
      JSON.stringify(fillInBlank),
    ];
    const provider: AiProvider = {
      generateJson: async (_systemPrompt, userPrompt) => {
        prompts.push(userPrompt);
        return outputs.shift() ?? '';
      },
    };
    const service = new AiQuizService(provider);

    const result = await service.generate({
      ...request,
      questionCount: 2,
      questionTypes: [QuestionType.MULTIPLE_CHOICE, QuestionType.FILL_IN_BLANK],
    });

    expect(prompts[0]).toContain('multiple_choice: 1, fill_in_blank: 1');
    expect(prompts[1]).toContain('multiple_choice: 0, fill_in_blank: 1');
    expect(result.questions.map((question) => question.type)).toEqual([
      QuestionType.MULTIPLE_CHOICE,
      QuestionType.FILL_IN_BLANK,
    ]);
  });

  it('requires passage and child questions in reading-comprehension generation', async () => {
    const prompts: string[] = [];
    const schemas: Record<string, unknown>[] = [];
    const readingQuestion = {
      ...validQuiz.questions[0],
      type: QuestionType.READING_COMPREHENSION,
      options: [],
    };
    const validReadingQuestion = {
      ...readingQuestion,
      passage: {
        html: '',
        text: 'Plants use sunlight to make food.',
      },
      childQuestions: [
        {
          type: QuestionType.SINGLE_CHOICE,
          title: 'What do plants use to make food?',
          content: { html: '', text: 'What do plants use to make food?' },
          points: 1,
          difficulty: 'easy',
          tags: ['plants'],
          options: [
            { text: 'Sunlight', isCorrect: true },
            { text: 'Moonlight', isCorrect: false },
          ],
          explanation: { html: '', text: 'The passage says plants use sunlight.' },
        },
      ],
    };
    const outputs = [
      JSON.stringify({ ...validQuiz, questions: [readingQuestion] }),
      JSON.stringify({ ...validQuiz, questions: [validReadingQuestion] }),
    ];
    const provider: AiProvider = {
      generateJson: async (_systemPrompt, userPrompt, schema) => {
        prompts.push(userPrompt);
        schemas.push(schema);
        return outputs.shift() ?? '';
      },
    };
    const service = new AiQuizService(provider);

    const result = await service.generate({
      ...request,
      questionTypes: [QuestionType.READING_COMPREHENSION],
    });

    const generatedSchema = schemas[0] as {
      properties: { questions: { items: { required: string[] } } };
    };
    expect(prompts[0]).toContain('must include a passage object');
    expect(generatedSchema.properties.questions.items.required).toEqual(
      expect.arrayContaining(['passage', 'childQuestions']),
    );
    expect(result.questions[0].passage?.text).toBe(
      'Plants use sunlight to make food.',
    );
    expect(result.questions[0].childQuestions).toHaveLength(1);
  });

  it('returns a clear 502 when output remains invalid after one retry', async () => {
    const provider: AiProvider = {
      generateJson: async () => JSON.stringify({ ...validQuiz, questions: [] }),
    };
    const service = new AiQuizService(provider);

    await expect(service.generate(request)).rejects.toBeInstanceOf(BadGatewayException);
  });

});
