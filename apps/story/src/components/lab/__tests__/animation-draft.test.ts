import { describe, expect, it } from 'vitest';
import type { VoiceRecord } from '@/lib/voice-record';
import { draftName, draftProblem, isDemoName, modelLine, segmentSecondsOf } from '../animation-draft';
import type { DraftOutlineResponse, ProviderStatus } from '../lab-api';

const TEXT = 'Alpha beta gamma. Delta epsilon zeta.';
const FROM_WORDS = 'alpha-beta-gamma-delta-epsilon-zeta';

describe('draftName', () => {
  const name = (current: { name: string | null; isFromStory?: boolean }, taken: string[] = [], text = TEXT) => draftName(text, { isFromStory: false, ...current }, taken);

  it('keeps the name of a saved script, and takes the first words for a new one', () => {
    expect(name({ name: 'my-script' }, ['my-script'])).toBe('my-script');
    expect(name({ name: null })).toBe(FROM_WORDS);
    expect(name({ name: null }, [FROM_WORDS, `${FROM_WORDS}-2`])).toBe(`${FROM_WORDS}-3`);
  });

  it('gives the lines of a story, and a demo, a name of their own', () => {
    expect(name({ name: 'my-story', isFromStory: true }, ['my-story'])).toBe(FROM_WORDS);
    expect(name({ name: 'uc-voice-001', isFromStory: true })).toBe(FROM_WORDS);
    expect(name({ name: 'uc-voice-001' })).toBe(FROM_WORDS);
  });

  it('never makes the name of a demo from the words', () => {
    expect(name({ name: null }, [], 'UC Berkeley opens its doors.')).toBe('script-uc-berkeley-opens-its-doors');
    expect(isDemoName(name({ name: null }, ['uc'], 'UC'))).toBe(false);
  });
});

describe('segmentSecondsOf', () => {
  const word = (text: string, startSeconds: number) => ({ text, startSeconds, endSeconds: startSeconds + 0.5 });
  const record: VoiceRecord = { service: 'test', lines: [], transcript: { words: ['Alpha', 'beta', 'gamma', 'Delta', 'epsilon', 'zeta'].map((text, index) => word(text, index)), durationSeconds: 6 } };
  const texts = ['Alpha beta gamma.', 'Delta epsilon zeta.'];

  it('gives the length of each segment', () => {
    expect(segmentSecondsOf(texts, record)).toEqual([3, 3]);
  });

  it('is null without times, and for a voice with other words', () => {
    expect(segmentSecondsOf(texts, null)).toBeNull();
    expect(segmentSecondsOf(['Something else entirely.'], record)).toBeNull();
  });
});

it('names three of five issues, and what is saved', () => {
  const result = { ok: false, attempts: 3, issues: ['one', 'two', 'three', 'four', 'five'], model: 'gpt-6.2-sol' } as DraftOutlineResponse;
  expect(draftProblem(result)).toBe('gpt-6.2-sol made no draft that passes the checks in 3 attempts:\none\ntwo\nthree\nThe last one is in Test runs. Your script and voice are saved.');
  expect(draftProblem({ ...result, attempts: 1 }, false)).toMatch(/in 1 attempt:[^]*Your script is saved\.$/);
});

describe('modelLine', () => {
  const models = [{ id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' }, { id: 'gpt-6-luna', label: 'GPT-6 Luna' }];
  const providers: ProviderStatus[] = [{ id: 'openai', label: 'OpenAI', hasKey: true, defaultModel: 'gpt-6-luna', models }];

  it('names the model, by its id when it has no label', () => {
    expect(modelLine(providers, { provider: 'openai', model: 'gpt-6.2-sol' })).toBe('Pictures by GPT-6.2 Sol');
    expect(modelLine(providers, { provider: 'ollama', model: 'gpt-6-luna' })).toBe('Pictures by gpt-6-luna');
    expect(modelLine([], null)).toBeNull();
  });

  it('recommends the better one only for Luna of OpenAI', () => {
    expect(modelLine(providers, { provider: 'openai', model: 'gpt-6-luna' })).toBe('Pictures by GPT-6 Luna. GPT-6.2 Sol groups a script better; choose it under Test runs.');
  });
});
