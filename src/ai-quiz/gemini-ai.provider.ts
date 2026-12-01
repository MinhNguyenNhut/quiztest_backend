import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AiProvider, AiSourceImage } from './ai-provider.interface';

interface GeminiUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  usageMetadata?: GeminiUsageMetadata;
  error?: {
    message?: string;
  };
}

type AttemptResult =
  | { kind: 'ok'; text: string }
  // Temporary server problem: worth retrying the same model.
  | { kind: 'retryable'; status: number }
  // Model-specific problem (unknown model, unsupported option): skip to next model.
  | { kind: 'skip_model'; status: number }
  | { kind: 'rate_limited' };

const RETRYABLE_STATUSES = new Set([500, 502, 503, 504]);
const SKIP_MODEL_STATUSES = new Set([400, 404]);
const DEFAULT_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-2.0-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-3-flash-preview',
  'gemini-2.0-flash',
  'gemini-2.5-flash',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
].join(',');

@Injectable()
export class GeminiAiProvider implements AiProvider {
  private readonly logger = new Logger(GeminiAiProvider.name);

  constructor(private readonly configService: ConfigService) {}

  async generateJson(
    systemPrompt: string,
    userPrompt: string,
    responseSchema: Record<string, unknown>,
    sourceImages: AiSourceImage[] = [],
  ): Promise<string> {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    if (!apiKey) {
      throw new BadGatewayException('AI quiz generation is not configured.');
    }

    const primaryModel = this.configService.get<string>(
      'AI_MODEL',
      'gemini-2.5-flash',
    );
    const fallbackModels = this.configService
      .get<string>('AI_FALLBACK_MODELS', DEFAULT_FALLBACK_MODELS)
      .split(',')
      .map((m) => m.trim())
      .filter((m) => m.length > 0);
    const models = [
      primaryModel,
      ...fallbackModels.filter((m) => m !== primaryModel),
    ];

    const attemptsPerModel = Math.max(
      1,
      Number(this.configService.get<string>('AI_RETRIES_PER_MODEL', '1')),
    );
    const totalTimeoutMs = Number(
      this.configService.get<string>('AI_TOTAL_TIMEOUT_MS', '90000'),
    );
    const deadline = Date.now() + totalTimeoutMs;

    let sawRateLimit = false;
    let sawOverload = false;
    let sawModelError = false;

    for (const model of models) {
      if (Date.now() >= deadline) {
        this.logger.warn('Total AI time budget used up, stopping fallback chain.');
        break;
      }

      for (let attempt = 1; attempt <= attemptsPerModel; attempt++) {
        if (Date.now() >= deadline) break;

        const result = await this.callModel(
          apiKey,
          model,
          systemPrompt,
          userPrompt,
          responseSchema,
          deadline - Date.now(),
          sourceImages,
        );

        if (result.kind === 'ok') return result.text;

        if (result.kind === 'rate_limited') {
          // Quota is usually per model, so move on to the next model.
          sawRateLimit = true;
          break;
        }

        if (result.kind === 'skip_model') {
          sawModelError = true;
          break;
        }

        // Retryable server error / network error / timeout.
        sawOverload = true;
        if (attempt < attemptsPerModel) {
          await sleep(Math.min(1000 * attempt, Math.max(0, deadline - Date.now())));
        }
      }

      this.logger.warn(`Model ${model} unavailable, trying next fallback if any.`);
    }

    if (sawOverload) {
      throw new ServiceUnavailableException(
        'The AI service is overloaded right now. Please try again in a minute.',
      );
    }
    if (sawRateLimit) {
      throw new HttpException(
        'The AI service is busy or its free-tier quota was reached. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (sawModelError) {
      // Every model rejected the request: likely a config or schema problem. See server logs.
      throw new BadGatewayException(
        'The AI service could not generate a quiz right now.',
      );
    }
    throw new ServiceUnavailableException(
      'The AI service is overloaded right now. Please try again in a minute.',
    );
  }

  private async callModel(
    apiKey: string,
    model: string,
    systemPrompt: string,
    userPrompt: string,
    responseSchema: Record<string, unknown>,
    remainingBudgetMs: number,
    sourceImages: AiSourceImage[],
  ): Promise<AttemptResult> {
    const perCallTimeoutMs = Number(
      this.configService.get<string>('AI_TIMEOUT_MS', '45000'),
    );
    // Never let a single call outlast the total budget.
    const timeoutMs = Math.max(1000, Math.min(perCallTimeoutMs, remainingBudgetMs));

    const endpoint = new URL(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    );

    const generationConfig: Record<string, unknown> = {
      responseMimeType: 'application/json',
      responseSchema,
      temperature: 0.4,
    };

    // Gemini 3.x uses thinkingLevel ("low", "minimal"); 2.5 uses thinkingBudget (0 = off on Flash).
    // Other model families get no thinking config at all.
    const thinkingLevel = this.configService.get<string>('AI_THINKING_LEVEL');
    const thinkingBudget = this.configService.get<string>('AI_THINKING_BUDGET');
    const isGemini25 = model.startsWith('gemini-2.5');
    const isGemini3 = model.startsWith('gemini-3');
    if (isGemini3 && thinkingLevel) {
      generationConfig.thinkingConfig = { thinkingLevel };
    } else if (isGemini25 && thinkingBudget !== undefined && thinkingBudget !== '') {
      const budget = Number(thinkingBudget);
      if (Number.isFinite(budget)) {
        generationConfig.thinkingConfig = { thinkingBudget: budget };
      }
    }

    const startedAt = Date.now();
    const parts: Array<Record<string, unknown>> = [{ text: userPrompt }];
    for (const image of sourceImages) {
      parts.push({ text: `Uploaded PDF page ${image.pageNumber}:` });
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: image.data,
        },
      });
    }

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts }],
          generationConfig,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      this.logger.error(
        `Gemini ${model} request failed after ${Date.now() - startedAt}ms: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return { kind: 'retryable', status: 0 };
    }

    if (response.status === 429) {
      const body = await response.text().catch(() => '');
      this.logger.warn(`Gemini ${model} rate limited (429): ${body}`);
      return { kind: 'rate_limited' };
    }

    if (RETRYABLE_STATUSES.has(response.status)) {
      const body = await response.text().catch(() => '');
      this.logger.warn(`Gemini ${model} error ${response.status}: ${body}`);
      return { kind: 'retryable', status: response.status };
    }

    if (SKIP_MODEL_STATUSES.has(response.status)) {
      const body = await response.text().catch(() => '');
      this.logger.error(`Gemini ${model} error ${response.status}: ${body}`);
      return { kind: 'skip_model', status: response.status };
    }

    if (!response.ok) {
      // 401/403 etc: key or permission problem, no model will fix it.
      const body = await response.text().catch(() => '');
      this.logger.error(`Gemini ${model} error ${response.status}: ${body}`);
      throw new BadGatewayException(
        'The AI service could not generate a quiz right now.',
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new BadGatewayException('The AI service returned an invalid response.');
    }
    if (!isGeminiResponse(payload)) {
      throw new BadGatewayException('The AI service returned an invalid response.');
    }

    this.logger.log(
      `Gemini ${model} took ${Date.now() - startedAt}ms, usage: ${JSON.stringify(
        payload.usageMetadata ?? {},
      )}`,
    );

    const text = payload.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? '')
      .join('');
    return { kind: 'ok', text: text ?? '' };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isGeminiResponse(value: unknown): value is GeminiResponse {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  if (!('candidates' in value)) return true;
  if (!Array.isArray(value.candidates)) return false;
  return value.candidates.every((candidate) => {
    if (typeof candidate !== 'object' || candidate === null) return false;
    if (!('content' in candidate) || candidate.content === undefined) return true;
    if (
      typeof candidate.content !== 'object' ||
      candidate.content === null ||
      !('parts' in candidate.content)
    ) {
      return false;
    }
    return (
      Array.isArray(candidate.content.parts) &&
      candidate.content.parts.every(
        (part) =>
          typeof part === 'object' &&
          part !== null &&
          (!('text' in part) || typeof part.text === 'string'),
      )
    );
  });
}