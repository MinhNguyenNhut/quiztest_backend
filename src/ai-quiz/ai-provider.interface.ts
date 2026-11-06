export const AI_PROVIDER = Symbol('AI_PROVIDER');

export interface AiProvider {
  generateJson(
    systemPrompt: string,
    userPrompt: string,
    responseSchema: Record<string, unknown>,
  ): Promise<string>;
}
