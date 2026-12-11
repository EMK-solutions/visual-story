import OpenAI from 'openai';
import { toOpenAiSchema, withoutNulls } from './schema';
import { addUsage, JSON_ONLY, ModelError, type ChatFactory } from './types';

const MAX_TOKENS = 16_000;

/** Maps SDK errors to `ModelError`, most specific first. */
export function openAiError(error: unknown): ModelError {
  if (error instanceof ModelError) return error;
  if (error instanceof OpenAI.AuthenticationError || error instanceof OpenAI.PermissionDeniedError) {
    return new ModelError('no-key', 'OpenAI rejected the key. Check OPENAI_API_KEY.');
  }
  if (error instanceof OpenAI.RateLimitError) return new ModelError('rate-limit', 'OpenAI rate limit or quota reached.');
  if (error instanceof OpenAI.APIConnectionError) return new ModelError('unreachable', 'Could not reach the OpenAI API.');
  if (error instanceof OpenAI.APIError) return new ModelError('failed', `OpenAI answered ${error.status ?? 'an error'}.`);
  return new ModelError('failed', 'The OpenAI request failed.');
}

/**
 * Chat Completions with a strict JSON Schema response format when the schema
 * is closed. Strict mode needs every property required, so optional ones are
 * sent as nullable and the nulls are dropped from the reply. An open schema
 * falls back to JSON mode, and story-core's checker holds the shape.
 */
export const openAiChat: ChatFactory = ({ model, schema, usage }) => {
  const client = new OpenAI();
  const strict = toOpenAiSchema(schema);
  return async (messages) => {
    const withJsonNote = strict ? messages : [...messages, { role: 'system' as const, content: JSON_ONLY }];
    try {
      const response = await client.chat.completions.create({
        model,
        max_completion_tokens: MAX_TOKENS,
        messages: withJsonNote,
        response_format: strict
          ? { type: 'json_schema', json_schema: { name: 'reply', schema: strict, strict: true } }
          : { type: 'json_object' },
      });
      addUsage(usage, {
        inputTokens: response.usage?.prompt_tokens,
        outputTokens: response.usage?.completion_tokens,
        cachedInputTokens: response.usage?.prompt_tokens_details?.cached_tokens ?? 0,
      });
      const choice = response.choices[0];
      if (choice?.message.refusal) throw new ModelError('refused', 'The OpenAI model declined this request.');
      const text = choice?.message.content;
      if (!text) throw new ModelError('bad-reply', 'The OpenAI model replied without text.');
      return strict ? withoutNulls(text) : text;
    } catch (error) {
      throw openAiError(error);
    }
  };
};

const NOT_CHAT = /(audio|realtime|transcribe|tts|image|embedding|moderation|search|whisper|dall-e|davinci|babbage|instruct)/;

/** Live chat model ids for the picker. */
export async function listOpenAiModels(): Promise<string[]> {
  const client = new OpenAI();
  const ids: string[] = [];
  for await (const model of client.models.list()) {
    if (/^(gpt-|o\d)/.test(model.id) && !NOT_CHAT.test(model.id)) ids.push(model.id);
  }
  return ids.sort();
}
