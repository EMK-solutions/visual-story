import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '@visual-flow/story-core';
import { emptyUsage, ModelError } from '../types';

const anthropicCreate = vi.fn();
const openAiCreate = vi.fn();
const geminiGenerate = vi.fn();

vi.mock('@anthropic-ai/sdk', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@anthropic-ai/sdk')>();
  class FakeAnthropic {
    messages = { create: anthropicCreate };
  }
  return { default: Object.assign(FakeAnthropic, actual.default) };
});

vi.mock('openai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('openai')>();
  class FakeOpenAI {
    chat = { completions: { create: openAiCreate } };
  }
  return { default: Object.assign(FakeOpenAI, actual.default) };
});

vi.mock('@google/genai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@google/genai')>();
  class FakeGoogleGenAI {
    models = { generateContent: geminiGenerate };
  }
  return { ...actual, GoogleGenAI: FakeGoogleGenAI };
});

const { anthropicChat } = await import('../anthropic');
const { openAiChat } = await import('../openai');
const { googleChat } = await import('../google');

const schema = {
  type: 'object',
  properties: { title: { type: 'string', minLength: 1 }, note: { type: 'string' } },
  required: ['title'],
};
const record = { type: 'object', additionalProperties: { type: 'number' } };
const messages: ChatMessage[] = [
  { role: 'system', content: 'Guide text' },
  { role: 'user', content: 'Brief' },
];

beforeEach(() => {
  anthropicCreate.mockReset();
  openAiCreate.mockReset();
  geminiGenerate.mockReset();
});

describe('anthropicChat', () => {
  const reply = {
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: '{"title":"A"}' }],
    usage: { input_tokens: 100, output_tokens: 20, cache_creation_input_tokens: 50, cache_read_input_tokens: 400 },
  };

  it('sends the guide as cached system text and the schema as a structured output format', async () => {
    anthropicCreate.mockResolvedValue(reply);
    const usage = emptyUsage();
    const text = await anthropicChat({ model: 'claude-opus-5-5', schema, usage })(messages);
    expect(text).toBe('{"title":"A"}');
    const request = anthropicCreate.mock.calls[0][0];
    expect(request.system[0]).toMatchObject({ text: 'Guide text', cache_control: { type: 'ephemeral' } });
    expect(request.messages).toEqual([{ role: 'user', content: 'Brief' }]);
    expect(request.output_config.format.schema.additionalProperties).toBe(false);
    expect(usage).toEqual({ calls: 1, inputTokens: 550, outputTokens: 20, cachedInputTokens: 400, cacheWriteTokens: 50 });
  });

  it('asks for JSON in words when the schema has a record', async () => {
    anthropicCreate.mockResolvedValue(reply);
    await anthropicChat({ model: 'claude-opus-5-5', schema: record, usage: emptyUsage() })(messages);
    const request = anthropicCreate.mock.calls[0][0];
    expect(request.output_config.format).toBeUndefined();
    expect(request.system[0].text).toContain('JSON object only');
  });

  const refusal = (category: string | null, output_tokens: number) => ({
    stop_reason: 'refusal',
    stop_details: { type: 'refusal', category },
    content: [],
    usage: { input_tokens: 100, output_tokens },
  });

  it('reports a refusal as a ModelError, and lets no other model answer', async () => {
    anthropicCreate.mockResolvedValue(refusal('cyber', 0));
    await expect(anthropicChat({ model: 'm', schema, usage: emptyUsage() })(messages)).rejects.toMatchObject({ kind: 'refused' });
    expect(anthropicCreate).toHaveBeenCalledTimes(1);
    expect(anthropicCreate.mock.calls[0][0]).not.toHaveProperty('fallbacks');
  });

  it.each([
    ['bio', 0, 1],
    ['frontier_llm', 0, 1],
    ['reasoning_extraction', 0, 1],
    ['a new category', 0, 1],
    ['cyber', 7, 1],
    [null, 7, 1],
    ['cyber', 0, 0],
    ['cryptanalysis', 0, 0],
    ['general_harms', 0, 0],
    [null, 0, 0],
  ])('counts a refusal only when it is billed (%s, %i tokens written)', async (category, written, calls) => {
    anthropicCreate.mockResolvedValue(refusal(category, written));
    const usage = emptyUsage();
    await expect(anthropicChat({ model: 'claude-opus-5-5', schema, usage })(messages)).rejects.toBeInstanceOf(ModelError);
    expect(usage).toEqual({ calls, inputTokens: calls * 100, outputTokens: calls * written, cachedInputTokens: 0 });
  });

  it('notes an answer above the long prompt limit, the cached part included', async () => {
    const counts = { input_tokens: 1, output_tokens: 20, cache_read_input_tokens: 100_000 };
    anthropicCreate.mockResolvedValue({ ...reply, usage: counts });
    const usage = emptyUsage();
    await anthropicChat({ model: 'claude-haiku-5-5', schema, usage })(messages);
    expect(usage.long).toEqual({ inputTokens: 100_001, outputTokens: 20, cachedInputTokens: 100_000 });
  });
});

describe('openAiChat', () => {
  it('uses a strict JSON schema and drops the nulls the strict schema adds', async () => {
    openAiCreate.mockResolvedValue({
      choices: [{ message: { content: '{"title":"A","note":null}', refusal: null } }],
      usage: { prompt_tokens: 80, completion_tokens: 10, prompt_tokens_details: { cached_tokens: 30 } },
    });
    const usage = emptyUsage();
    const text = await openAiChat({ model: 'gpt-x', schema, usage })(messages);
    expect(JSON.parse(text)).toEqual({ title: 'A' });
    const request = openAiCreate.mock.calls[0][0];
    expect(request.response_format.json_schema.strict).toBe(true);
    expect(request.response_format.json_schema.schema.required).toEqual(['title', 'note']);
    expect(usage).toMatchObject({ inputTokens: 80, outputTokens: 10, cachedInputTokens: 30 });
  });

  it('falls back to JSON mode for a schema with a record', async () => {
    openAiCreate.mockResolvedValue({ choices: [{ message: { content: '{"a":1}', refusal: null } }] });
    const usage = emptyUsage();
    await openAiChat({ model: 'gpt-x', schema: record, usage })(messages);
    expect(openAiCreate.mock.calls[0][0].response_format).toEqual({ type: 'json_object' });
    // This answer came without token counts.
    expect(usage).toMatchObject({ calls: 1, uncounted: 1 });
  });

  it('reports a refusal as a ModelError', async () => {
    openAiCreate.mockResolvedValue({ choices: [{ message: { content: null, refusal: 'No' } }] });
    await expect(openAiChat({ model: 'gpt-x', schema, usage: emptyUsage() })(messages)).rejects.toBeInstanceOf(ModelError);
    expect(openAiCreate).toHaveBeenCalledTimes(1);
  });

  const empty = (finish_reason: string) => ({ choices: [{ finish_reason, message: { content: '', refusal: null } }], usage: { prompt_tokens: 80, completion_tokens: 10 } });

  it('asks once more after an empty reply, and counts both calls', async () => {
    openAiCreate.mockResolvedValueOnce(empty('stop')).mockResolvedValueOnce({ choices: [{ message: { content: '{"title":"A","note":null}', refusal: null } }], usage: { prompt_tokens: 80, completion_tokens: 30 } });
    const usage = emptyUsage();
    expect(JSON.parse(await openAiChat({ model: 'gpt-x', schema, usage })(messages))).toEqual({ title: 'A' });
    expect(openAiCreate.mock.calls[1]).toEqual(openAiCreate.mock.calls[0]);
    expect(usage).toMatchObject({ calls: 2, inputTokens: 160, outputTokens: 40 });
  });

  it.each([
    ['stop', 2, 'The OpenAI model replied without text.'],
    ['length', 1, 'The OpenAI model used all 16000 tokens before it wrote its reply.'],
  ])('gives up on empty replies and says why; one cut off is not asked again (%s)', async (reason, calls, message) => {
    openAiCreate.mockResolvedValue(empty(reason));
    await expect(openAiChat({ model: 'gpt-x', schema, usage: emptyUsage() })(messages)).rejects.toMatchObject({ kind: 'bad-reply', message });
    expect(openAiCreate).toHaveBeenCalledTimes(calls);
  });
});

describe('googleChat', () => {
  it('sends the guide as system instruction and asks for JSON with a reduced schema', async () => {
    geminiGenerate.mockResolvedValue({
      text: '{"title":"A"}',
      usageMetadata: { promptTokenCount: 60, cachedContentTokenCount: 25, candidatesTokenCount: 8, thoughtsTokenCount: 4 },
    });
    const usage = emptyUsage();
    const text = await googleChat({ model: 'gemini-x', schema, usage })([...messages, { role: 'assistant', content: '{}' }]);
    expect(text).toBe('{"title":"A"}');
    const request = geminiGenerate.mock.calls[0][0];
    expect(request.config.systemInstruction).toBe('Guide text');
    expect(request.config.responseMimeType).toBe('application/json');
    expect(JSON.stringify(request.config.responseJsonSchema)).not.toContain('minLength');
    expect(request.contents.map((turn: { role: string }) => turn.role)).toEqual(['user', 'model']);
    expect(usage).toMatchObject({ inputTokens: 60, outputTokens: 12, cachedInputTokens: 25 });
  });
});
