import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { EditionError } from '@/lib/server/edition-error';
import { runStudioTool, studioTool, TextAnswer, ToolError } from '../tool';

const context = { origin: '' };
const made = (run: () => Promise<object>, access: 'read' | 'change' = 'read') =>
  studioTool({ name: 'made_up', title: 'Made up', description: 'For the test.', access, input: z.strictObject({}), run });
const failing = (error: Error, access?: 'read' | 'change') => made(() => Promise.reject(error), access);
const answer = (text: string, isError = false) => ({ content: [{ type: 'text', text }], ...(isError ? { isError } : {}) });

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('STORY_REQUIRE_LOGIN', '');
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('a studio tool', () => {
  it('answers with its result as one JSON text', async () => {
    expect(await runStudioTool(made(async () => ({ total: 2 })), {}, context)).toEqual(answer('{"total":2}'));
  });

  it('sends a text answer as it is', async () => {
    expect(await runStudioTool(made(async () => new TextAnswer('Say "hi"\nagain')), {}, context)).toEqual(answer('Say "hi"\nagain'));
  });

  it.each([new ToolError('No such storyboard.'), new EditionError('No such variant.', 404)])('answers with the words of "$message"', async (error) => {
    expect(await runStudioTool(failing(error), {}, context)).toEqual(answer(error.message, true));
  });

  it.each([
    ['read', 'The storyboard could not be read.'],
    ['change', 'The storyboard could not be saved.'],
  ] as const)('keeps the text of another error to the log for %s', async (access, sentence) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new Error('C:/secret/storyboard.json is broken');
    expect(await runStudioTool(failing(error, access), {}, context)).toEqual(answer(sentence, true));
    expect(log).toHaveBeenCalledExactlyOnceWith('mcp: made_up failed', error);
  });

  it('does not run where a log-in is required and nobody is logged in', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    const run = vi.fn(async () => ({}));
    expect(await runStudioTool(made(run), {}, context)).toEqual(answer('Log in to do this.', true));
    expect(run).not.toHaveBeenCalled();
  });
});
