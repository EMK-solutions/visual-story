import { ApiError, GoogleGenAI } from '@google/genai';
import { toGeminiSchema } from './schema';
import { addUsage, ModelError, splitSystem, type ChatFactory } from './types';

const MAX_TOKENS = 16_000;

function client(): GoogleGenAI {
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY });
}

/** Maps SDK errors to `ModelError` by HTTP status. */
export function googleError(error: unknown): ModelError {
  if (error instanceof ModelError) return error;
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) return new ModelError('no-key', 'Google rejected the key. Check GEMINI_API_KEY.');
    if (error.status === 429) return new ModelError('rate-limit', 'Gemini rate limit or quota reached.');
    return new ModelError('failed', `Gemini answered ${error.status}.`);
  }
  if (error instanceof TypeError) return new ModelError('unreachable', 'Could not reach the Gemini API.');
  return new ModelError('failed', 'The Gemini request failed.');
}

/**
 * Gemini with `responseMimeType: application/json` and the schema cut down to
 * the keywords Gemini lists for `responseJsonSchema`. story-core's checker
 * still validates every reply.
 */
export const googleChat: ChatFactory = ({ model, schema, usage }) => {
  const ai = client();
  const responseJsonSchema = toGeminiSchema(schema);
  return async (messages) => {
    const { system, turns } = splitSystem(messages);
    try {
      const response = await ai.models.generateContent({
        model,
        contents: turns.map((turn) => ({ role: turn.role === 'assistant' ? 'model' : 'user', parts: [{ text: turn.content }] })),
        config: {
          systemInstruction: system,
          responseMimeType: 'application/json',
          responseJsonSchema,
          maxOutputTokens: MAX_TOKENS,
        },
      });
      const meta = response.usageMetadata;
      addUsage(usage, {
        inputTokens: meta?.promptTokenCount,
        outputTokens: (meta?.candidatesTokenCount ?? 0) + (meta?.thoughtsTokenCount ?? 0),
        cachedInputTokens: meta?.cachedContentTokenCount ?? 0,
      });
      if (response.promptFeedback?.blockReason) throw new ModelError('refused', 'Gemini blocked this request.');
      const text = response.text;
      if (!text) throw new ModelError('bad-reply', 'Gemini replied without text.');
      return text;
    } catch (error) {
      throw googleError(error);
    }
  };
};

/** Live Gemini model ids that can generate content, for the picker. */
export async function listGoogleModels(): Promise<string[]> {
  const ids: string[] = [];
  const pager = await client().models.list();
  for await (const model of pager) {
    const id = model.name?.replace(/^models\//, '') ?? '';
    if (id.startsWith('gemini') && (model.supportedActions ?? []).includes('generateContent')) ids.push(id);
  }
  return ids.sort();
}
