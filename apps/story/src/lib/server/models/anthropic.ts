import Anthropic from '@anthropic-ai/sdk';
import { toAnthropicSchema } from './schema';
import { addUsage, JSON_ONLY, ModelError, splitSystem, type ChatFactory } from './types';

const MAX_TOKENS = 16_000;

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
  if (error instanceof Anthropic.APIConnectionError) return new ModelError('unreachable', 'Could not reach the Anthropic API.');
  if (error instanceof Anthropic.APIError) return new ModelError('failed', `Anthropic answered ${error.status ?? 'an error'}.`);
  return new ModelError('failed', 'The Anthropic request failed.');
}

/**
 * Claude through the Messages API. The reply is held to the schema with
 * structured outputs when the schema is closed; otherwise the guide's checker
 * does the holding. Thinking is adaptive (always on for Opus 5.5); a refused
 * request is re-run on the server's default fallback model. The guide (the
 * system text) is cached, since every retry and every run sends it again.
 */
export const anthropicChat: ChatFactory = ({ model, schema, usage }) => {
  const client = new Anthropic();
  const format = toAnthropicSchema(schema);
  return async (messages) => {
    const { system, turns } = splitSystem(messages);
    const instructions = format ? system : `${system}\n\n${JSON_ONLY}`;
    try {
      const response = await client.beta.messages.create({
        model,
        max_tokens: MAX_TOKENS,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        thinking: { type: 'adaptive' },
        system: [{ type: 'text', text: instructions, cache_control: { type: 'ephemeral' } }],
        messages: turns.map((turn) => ({ role: turn.role === 'assistant' ? 'assistant' : 'user', content: turn.content })),
        output_config: {
          ...(format ? { format: { type: 'json_schema', schema: format } } : {}),
          ...(effort() ? { effort: effort() } : {}),
        },
      });
      const cachedInputTokens = response.usage.cache_read_input_tokens ?? 0;
      addUsage(usage, {
        // Anthropic's `input_tokens` leaves out both what it wrote to the cache and what it read from it.
        inputTokens: response.usage.input_tokens + (response.usage.cache_creation_input_tokens ?? 0) + cachedInputTokens,
        outputTokens: response.usage.output_tokens,
        cachedInputTokens,
      });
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
