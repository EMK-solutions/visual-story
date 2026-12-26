import Anthropic from '@anthropic-ai/sdk';
import { toAnthropicSchema } from './schema';
import { countAnswer } from './model-cost';
import { MODEL_CLIENT, NO_ANSWER_IN_TIME, repeatBusy } from './model-request';
import { JSON_ONLY, MAX_ANSWER_TOKENS, ModelError, splitSystem, type ChatFactory, type ModelUsage } from './types';

/** `low` … `max`; Claude Opus 5.5 defaults to `medium` when unset. */
function effort(): 'low' | 'medium' | 'high' | 'xhigh' | 'max' | undefined {
  const value = process.env.ANTHROPIC_EFFORT;
  return value === 'low' || value === 'medium' || value === 'high' || value === 'xhigh' || value === 'max'
    ? value
    : undefined;
}

/** Maps SDK errors to `ModelError`, most specific first. */
export function anthropicError(error: unknown): ModelError {
  if (error instanceof ModelError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new ModelError('no-key', 'Anthropic rejected the key. Check ANTHROPIC_API_KEY or run `ant auth login`.');
  }
  if (error instanceof Anthropic.RateLimitError) return new ModelError('rate-limit', 'Anthropic rate limit reached. Try again shortly.');
  if (error instanceof Anthropic.APIConnectionTimeoutError) return new ModelError('unreachable', NO_ANSWER_IN_TIME);
  if (error instanceof Anthropic.APIConnectionError) return new ModelError('unreachable', 'Could not reach the Anthropic API.');
  if (error instanceof Anthropic.APIError) return new ModelError('failed', `Anthropic answered ${error.status ?? 'an error'}.`);
  return new ModelError('failed', 'The Anthropic request failed.');
}

/** Declined before any output, these cost nothing (platform.claude.com, "Refusals and fallback pricing", read 2026-12-24). */
const FREE_REFUSALS: readonly string[] = ['cyber', 'cryptanalysis', 'general_harms'];

/** The parts of an answer that say what it costs. */
interface CountedReply {
  stop_reason: string | null;
  stop_details?: { category?: string | null } | null;
  usage?: { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null };
}

function isFreeRefusal({ stop_reason, stop_details, usage }: CountedReply): boolean {
  if (stop_reason !== 'refusal' || (usage?.output_tokens ?? 0) > 0) return false;
  const category = stop_details?.category ?? null;
  return category === null || FREE_REFUSALS.includes(category);
}

/** Adds the tokens of an answer. A refusal reports its tokens also when it costs nothing, so a free one is left out. */
export function countAnthropicReply(usage: ModelUsage, model: string, reply: CountedReply): void {
  if (isFreeRefusal(reply)) return;
  const cachedInputTokens = reply.usage?.cache_read_input_tokens ?? 0;
  const cacheWriteTokens = reply.usage?.cache_creation_input_tokens ?? 0;
  countAnswer(usage, { provider: 'anthropic', model }, {
    // Anthropic's `input_tokens` leaves out both what it wrote to the cache and what it read from it.
    inputTokens: reply.usage && reply.usage.input_tokens + cacheWriteTokens + cachedInputTokens,
    outputTokens: reply.usage?.output_tokens,
    cachedInputTokens,
    cacheWriteTokens,
  });
}

/**
 * Claude through the Messages API. The reply is held to the schema with
 * structured outputs when the schema is closed; otherwise the guide's checker
 * does the holding. Thinking is adaptive (always on for Opus 5.5). A refused
 * request is not sent to another model: with `fallbacks`, the API would pay a
 * second model that nobody reserved credits for (ADR-021). The guide (the
 * system text) is cached, since every retry and every run sends it again.
 */
export const anthropicChat: ChatFactory = ({ model, schema, usage }) => {
  const client = new Anthropic(MODEL_CLIENT);
  const format = toAnthropicSchema(schema);
  return async (messages) => {
    const { system, turns } = splitSystem(messages);
    const instructions = format ? system : `${system}\n\n${JSON_ONLY}`;
    try {
      const response = await repeatBusy(() => client.messages.create({
        model,
        max_tokens: MAX_ANSWER_TOKENS,
        thinking: { type: 'adaptive' },
        system: [{ type: 'text', text: instructions, cache_control: { type: 'ephemeral' } }],
        messages: turns.map((turn) => ({ role: turn.role === 'assistant' ? 'assistant' : 'user', content: turn.content })),
        output_config: {
          ...(format ? { format: { type: 'json_schema', schema: format } } : {}),
          ...(effort() ? { effort: effort() } : {}),
        },
      }));
      countAnthropicReply(usage, model, response);
      if (response.stop_reason === 'refusal') throw new ModelError('refused', 'Claude declined this request.');
      const text = response.content
        .flatMap((block) => (block.type === 'text' ? [block.text] : []))
        .join('');
      if (!text) throw new ModelError('bad-reply', 'Claude replied without text.');
      return text;
    } catch (error) {
      throw anthropicError(error);
    }
  };
};

/** Live Claude model ids, for the picker. */
export async function listAnthropicModels(): Promise<string[]> {
  const ids: string[] = [];
  for await (const model of new Anthropic().models.list()) ids.push(model.id);
  return ids;
}
