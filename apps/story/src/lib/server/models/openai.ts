import OpenAI from 'openai';
import { toOpenAiSchema, withoutNulls } from './schema';
import type { ChatMessage } from '@visual-flow/story-core';
import { countAnswer } from './model-cost';
import { MODEL_CLIENT, NO_ANSWER_IN_TIME, repeatBusy } from './model-request';
import { JSON_ONLY, MAX_ANSWER_TOKENS, ModelError, type ChatFactory } from './types';

/** A reply without text is rare, and the same request again gets one. */
const EMPTY_REPLY_TRIES = 2;

const NO_QUOTA = 'The OpenAI account has no quota left. Check its plan and billing.';
const RATE_LIMIT = 'OpenAI rate limit reached. Try again in a moment.';

/** Maps SDK errors to `ModelError`, most specific first. */
export function openAiError(error: unknown): ModelError {
  if (error instanceof ModelError) return error;
  if (error instanceof OpenAI.AuthenticationError || error instanceof OpenAI.PermissionDeniedError) {
    return new ModelError('no-key', 'OpenAI rejected the key. Check OPENAI_API_KEY.');
  }
  if (error instanceof OpenAI.RateLimitError) return new ModelError('rate-limit', error.code === 'insufficient_quota' ? NO_QUOTA : RATE_LIMIT);
  if (error instanceof OpenAI.APIConnectionTimeoutError) return new ModelError('unreachable', NO_ANSWER_IN_TIME);
  if (error instanceof OpenAI.APIConnectionError) return new ModelError('unreachable', 'Could not reach the OpenAI API.');
  if (error instanceof OpenAI.APIError) return new ModelError('failed', `OpenAI answered ${error.status ?? 'an error'}.`);
  return new ModelError('failed', 'The OpenAI request failed.');
}

/**
 * Chat Completions with a strict JSON Schema response format when the schema
 * is closed. Strict mode needs every property required, so optional ones are
 * sent as nullable and the nulls are dropped from the reply. An open schema
 * falls back to JSON mode, and story-core's checker holds the shape. An empty
 * reply is asked for once more, unless it ran out of tokens.
 */
export const openAiChat: ChatFactory = ({ model, schema, usage }) => {
  const client = new OpenAI(MODEL_CLIENT);
  const strict = toOpenAiSchema(schema);
  const ask = async (messages: ChatMessage[]): Promise<OpenAI.Chat.Completions.ChatCompletion.Choice | undefined> => {
    const withJsonNote = strict ? messages : [...messages, { role: 'system' as const, content: JSON_ONLY }];
    const response = await repeatBusy(() => client.chat.completions.create({
      model,
      max_completion_tokens: MAX_ANSWER_TOKENS,
      messages: withJsonNote,
      response_format: strict
        ? { type: 'json_schema', json_schema: { name: 'reply', schema: strict, strict: true } }
        : { type: 'json_object' },
    }));
    countAnswer(usage, { provider: 'openai', model }, {
      inputTokens: response.usage?.prompt_tokens,
      outputTokens: response.usage?.completion_tokens,
      cachedInputTokens: response.usage?.prompt_tokens_details?.cached_tokens ?? 0,
    });
    return response.choices[0];
  };
  return async (messages) => {
    try {
      let isCutOff = false;
      for (let attempt = 1; attempt <= EMPTY_REPLY_TRIES; attempt += 1) {
        const choice = await ask(messages);
        if (choice?.message.refusal) throw new ModelError('refused', 'The OpenAI model declined this request.');
        const text = choice?.message.content;
        if (text) return strict ? withoutNulls(text) : text;
        isCutOff = choice?.finish_reason === 'length';
        if (isCutOff) break;
      }
      throw new ModelError('bad-reply', isCutOff ? `The OpenAI model used all ${MAX_ANSWER_TOKENS} tokens before it wrote its reply.` : 'The OpenAI model replied without text.');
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
