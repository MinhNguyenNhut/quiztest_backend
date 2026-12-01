export const AI_PROVIDER = Symbol('AI_PROVIDER');

export interface AiSourceImage {
  pageNumber: number;
  data: string;
}

export interface AiProvider {
  generateJson(
    systemPrompt: string,
    userPrompt: string,
    responseSchema: Record<string, unknown>,
    sourceImages?: AiSourceImage[],
  ): Promise<string>;
}
