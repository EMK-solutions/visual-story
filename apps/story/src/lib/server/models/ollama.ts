import { addUsage, ModelError, type ChatFactory } from './types';

/** Ollama's server, from `OLLAMA_URL` (or the older `STORY_AGENT_BASE_URL`). */
export function ollamaBaseUrl(env: Record<string, string | undefined> = process.env): string {
  return (env.OLLAMA_URL ?? env.STORY_AGENT_BASE_URL ?? 'http://localhost:11434').replace(/\/$/, '');
}

const LOOPBACK_HOST = /^(localhost|127(\.\d+){3}|\[::1\])$/;
/** 'gpt-oss:120b-cloud', 'glm-4.6:cloud': the local server passes these on to ollama.com. The word counts anywhere in a name, to be on the safe side. */
const CLOUD_MODEL = /(?<![a-z0-9])cloud(?![a-z0-9])/i;

/** Whether this model runs on this computer, so that no word leaves it. */
export function isOnThisComputer(model: string, env: Record<string, string | undefined> = process.env): boolean {
  const base = ollamaBaseUrl(env);
  return URL.canParse(base) && LOOPBACK_HOST.test(new URL(base).hostname) && !CLOUD_MODEL.test(model);
}

/**
 * Context window. Ollama's default (4096) is smaller than the guide plus a script; a second attempt
 * carries the guide, the first answer and its faults, and with 16k its answer was cut off midway.
 */
function contextTokens(): number {
  return Number(process.env.STORY_AGENT_NUM_CTX ?? '') || 32768;
}

const TIMEOUT_MS = 240_000;

interface OllamaReply {
  message?: { content?: unknown };
  prompt_eval_count?: number;
  eval_count?: number;
}

/**
 * Ollama's chat API with `format` set to the JSON Schema, so decoding is
 * constrained to the reply's shape. Thinking is off: the schema does the structuring.
 * Small local models skip optional fields under constrained decoding, which is why
 * story-core's outline draft schema is required-but-nullable.
 */
export const ollamaChat: ChatFactory = ({ model, schema, usage }) => {
  return async (messages) => {
    let response: Response;
    try {
      response = await fetch(`${ollamaBaseUrl()}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages,
          stream: false,
          think: false,
          format: schema,
          options: { temperature: 0.4, num_ctx: contextTokens() },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new ModelError('unreachable', `Could not reach Ollama at ${ollamaBaseUrl()}. Is it running?`);
    }
    if (!response.ok) throw new ModelError('failed', `Ollama answered ${response.status} for "${model}"`);
    const reply = (await response.json()) as OllamaReply;
    addUsage(usage, { inputTokens: reply.prompt_eval_count, outputTokens: reply.eval_count });
    const content = reply.message?.content;
    if (typeof content !== 'string') throw new ModelError('bad-reply', 'Ollama reply has no text');
    return content;
  };
};

interface OllamaTags {
  models?: { name?: string }[];
}

/** Models pulled into the local Ollama, for the picker. */
export async function listOllamaModels(): Promise<string[]> {
  const response = await fetch(`${ollamaBaseUrl()}/api/tags`, { signal: AbortSignal.timeout(3000) });
  if (!response.ok) return [];
  const tags = (await response.json()) as OllamaTags;
  return (tags.models ?? []).flatMap((model) => (model.name && !/embed/i.test(model.name) ? [model.name] : []));
}
