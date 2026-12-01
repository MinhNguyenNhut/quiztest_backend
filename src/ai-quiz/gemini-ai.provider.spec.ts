import { ConfigService } from '@nestjs/config';
import { GeminiAiProvider } from './gemini-ai.provider';

describe('GeminiAiProvider', () => {
  it('sends PDF page images as inline image parts', async () => {
    const previousEnv = {
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.AI_MODEL,
      fallbacks: process.env.AI_FALLBACK_MODELS,
      totalTimeout: process.env.AI_TOTAL_TIMEOUT_MS,
    };
    process.env.GEMINI_API_KEY = 'test-key';
    process.env.AI_MODEL = 'gemini-2.5-flash';
    process.env.AI_FALLBACK_MODELS = '';
    process.env.AI_TOTAL_TIMEOUT_MS = '5000';

    const previousFetch = global.fetch;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"questions":[]}' }] } }],
      }),
    } as Response);
    global.fetch = fetchMock;

    try {
      const provider = new GeminiAiProvider(new ConfigService());
      await provider.generateJson(
        'system',
        'Create a quiz',
        {},
        [{ pageNumber: 2, data: 'YWJj' }],
      );

      const request = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
      expect(request.contents[0].parts).toEqual([
        { text: 'Create a quiz' },
        { text: 'Uploaded PDF page 2:' },
        { inlineData: { mimeType: 'image/jpeg', data: 'YWJj' } },
      ]);
    } finally {
      if (previousFetch) global.fetch = previousFetch;
      else Reflect.deleteProperty(globalThis, 'fetch');
      if (previousEnv.apiKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = previousEnv.apiKey;
      if (previousEnv.model === undefined) delete process.env.AI_MODEL;
      else process.env.AI_MODEL = previousEnv.model;
      if (previousEnv.fallbacks === undefined) delete process.env.AI_FALLBACK_MODELS;
      else process.env.AI_FALLBACK_MODELS = previousEnv.fallbacks;
      if (previousEnv.totalTimeout === undefined) delete process.env.AI_TOTAL_TIMEOUT_MS;
      else process.env.AI_TOTAL_TIMEOUT_MS = previousEnv.totalTimeout;
    }
  });

  it('tries default text models when the primary model is unavailable', async () => {
    const previousEnv = {
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.AI_MODEL,
      fallbacks: process.env.AI_FALLBACK_MODELS,
      timeout: process.env.AI_TIMEOUT_MS,
      totalTimeout: process.env.AI_TOTAL_TIMEOUT_MS,
    };
    process.env.GEMINI_API_KEY = 'test-key';
    process.env.AI_MODEL = 'unavailable-primary';
    delete process.env.AI_FALLBACK_MODELS;
    process.env.AI_TIMEOUT_MS = '1000';
    process.env.AI_TOTAL_TIMEOUT_MS = '5000';

    const previousFetch = global.fetch;
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => 'Model not found',
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: '{"questions":[]}' }] } }],
        }),
      } as Response);
    global.fetch = fetchMock;

    try {
      const provider = new GeminiAiProvider(new ConfigService());
      await provider.generateJson('system', 'Create a quiz', {});

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(String(fetchMock.mock.calls[0][0])).toContain('unavailable-primary');
      expect(String(fetchMock.mock.calls[1][0])).toContain('gemini-3.5-flash-lite');
    } finally {
      if (previousFetch) global.fetch = previousFetch;
      else Reflect.deleteProperty(globalThis, 'fetch');
      if (previousEnv.apiKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = previousEnv.apiKey;
      if (previousEnv.model === undefined) delete process.env.AI_MODEL;
      else process.env.AI_MODEL = previousEnv.model;
      if (previousEnv.fallbacks === undefined) delete process.env.AI_FALLBACK_MODELS;
      else process.env.AI_FALLBACK_MODELS = previousEnv.fallbacks;
      if (previousEnv.timeout === undefined) delete process.env.AI_TIMEOUT_MS;
      else process.env.AI_TIMEOUT_MS = previousEnv.timeout;
      if (previousEnv.totalTimeout === undefined) delete process.env.AI_TOTAL_TIMEOUT_MS;
      else process.env.AI_TOTAL_TIMEOUT_MS = previousEnv.totalTimeout;
    }
  });
});
