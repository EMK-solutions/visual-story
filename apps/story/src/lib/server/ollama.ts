import type { ChatFn } from '@visual-flow/story-core';

export interface ModelConfig {
  baseUrl: string;
  model: string;
  /** Context window. Ollama's default (4096) is smaller than the guide plus a script. */
  contextTokens: number;
}

/** `STORY_AGENT_BASE_URL` and `STORY_AGENT_MODEL`, defaulting to a local Ollama with qwen3.5:9b. */
export function modelConfig(): ModelConfig {
  return {
    baseUrl: (process.env.STORY_AGENT_BASE_URL ?? 'http://localhost:11434').replace(/\/$/, ''),
    model: process.env.STORY_AGENT_MODEL ?? 'qwen3.5:9b',
    contextTokens: Number(process.env.STORY_AGENT_NUM_CTX ?? '') || 16384,
  };
}

const TIMEOUT_MS = 240_000;

interface OllamaReply {
  message?: { content?: unknown };
}

/**
 * Ollama's chat API with `format` set to a JSON Schema, so decoding is constrained
 * to the script's shape. Thinking is off: the schema does the structuring.
 */
export function ollamaChat(config: ModelConfig, schema: Record<string, unknown>): ChatFn {
  return async (messages) => {
    const response = await fetch(`${config.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model,
        messages,
        stream: false,
        think: false,
        format: schema,
        options: { temperature: 0.4, num_ctx: config.contextTokens },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Model server answered ${response.status}`);
    const reply = (await response.json()) as OllamaReply;
    const content = reply.message?.content;
    if (typeof content !== 'string') throw new Error('Model reply has no text');
    return content;
  };
}
