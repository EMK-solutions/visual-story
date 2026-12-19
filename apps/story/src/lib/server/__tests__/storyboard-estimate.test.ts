import { KEY_FRAMES_FIXTURES } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { GenerationInput } from '@/lib/generation-input';
import { newStoryboard, type StoryboardDoc, type StoryboardScene, type StoryboardVersion } from '@/lib/storyboard-doc';
import { ESTIMATE_BASIS, estimateMode, estimateStoryboard, type EstimateInput, type MeasuredBasis } from '../storyboard-estimate';

const SOL = { provider: 'openai', model: 'gpt-6.2-sol' } as const;
const NOW = new Date('2026-12-19T10:00:00.000Z');
const texts = KEY_FRAMES_FIXTURES.parcel.segments.map((segment) => segment.text);
const SCENES: StoryboardScene[] = [
  { id: 'scene-aaaa1111', title: 'In the warehouse', shows: 'Where an order starts.', speech: `${texts[0]} ${texts[1]}` },
  { id: 'scene-bbbb2222', title: 'On the road', shows: 'The parcel travels.', speech: `${texts[2]} ${texts[3]}` },
];

const version = (id: string, patch: Partial<StoryboardVersion> = {}, input: Partial<GenerationInput> = {}): StoryboardVersion => ({
  id,
  createdAt: '2026-12-19T11:00:00.000Z',
  mode: 'storyboard',
  input: {
    schema: 1,
    made: 'model',
    format: 'key-frames',
    script: { segments: ['a', 'b', 'c', 'd'] },
    model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
    run: { at: '2026-12-19T11:00:00.000Z', attempts: 2, faults: 0, costUsd: 0.02, seconds: 30 },
    ...input,
  },
  answerFile: `${id}.answer.json`,
  projectFile: null,
  promptFile: null,
  costUsd: 0.02,
  seconds: 30,
  ...patch,
});

const input = (patch: Partial<EstimateInput> = {}): EstimateInput => ({ mode: 'animated', doc: { versions: [] }, segments: 4, promptChars: 40_000, choice: SOL, ...patch });
/** The measured key-frames basis; throws when there is none. */
function keyFramesBasis(): MeasuredBasis {
  const basis = ESTIMATE_BASIS['key-frames'];
  if (basis === null) throw new Error('No measured key-frames runs.');
  return basis;
}
const keyFrames = (versions: StoryboardVersion[], segments = 8): EstimateInput => input({ mode: 'key-frames', doc: { versions }, segments });

describe('estimateMode, measured', () => {
  it('animated on GPT-6.2 Sol from the measured runs and the price list', () => {
    expect(estimateMode(input())).toEqual({
      mode: 'animated',
      model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
      basis: 'measured',
      costUsd: { one: 0.0414, most: 0.1369 },
      seconds: { one: 29, most: 86 },
      basisNote: 'From measured runs of GPT-6.2 Sol, for 4 segments; prices of GPT-6.2 Sol.',
    });
  });

  it('has no time for a model that was not measured, but its cost', () => {
    const estimate = estimateMode(input({ choice: { provider: 'anthropic', model: 'claude-opus-5-5' } }));
    expect(estimate.costUsd).toEqual({ one: 0.0827, most: expect.any(Number) });
    expect(estimate.seconds).toBeNull();
  });

  it('has no cost for a model without a price', () => {
    const estimate = estimateMode(input({ choice: { provider: 'google', model: 'gemini-2.5-pro' } }));
    expect(estimate.basis).toBe('measured');
    expect(estimate.costUsd).toBeNull();
    expect(estimate.seconds).toBeNull();
    expect(estimate.basisNote).toBe('From measured runs of GPT-6.2 Sol, for 4 segments.');
  });

  it('costs nothing on a local model', () => {
    expect(estimateMode(input({ choice: { provider: 'ollama', model: 'qwen3.5:9b' } })).costUsd).toEqual({ one: 0, most: 0 });
  });

  it('leaves "prices of" out of the note on a local model', () => {
    expect(estimateMode(input({ choice: { provider: 'ollama', model: 'unlisted:7b' } })).basisNote).toBe('From measured runs of GPT-6.2 Sol, for 4 segments.');
  });

  it('keeps a cost of 0 from a kept version of a local model', () => {
    const local = version('v1', { costUsd: null }, { model: { provider: 'ollama', id: 'qwen3.5:9b', label: 'Qwen 3.5 9B' } });
    const estimate = estimateMode({ ...keyFrames([local], 4), choice: { provider: 'ollama', model: 'qwen3.5:9b' } });
    expect(estimate.basis).toBe('last-version');
    expect(estimate.costUsd).toEqual({ one: 0, most: 0 });
  });

  it('costs nothing on any local model, listed or not', () => {
    expect(estimateMode(input({ choice: { provider: 'ollama', model: 'unlisted:7b' } })).costUsd).toEqual({ one: 0, most: 0 });
  });

  it('says 1 segment for one', () => {
    expect(estimateMode(input({ segments: 1 })).basisNote).toContain('for 1 segment;');
  });
});

describe('estimateMode, key frames', () => {
  it('is not measured with no version and no measured runs', () => {
    expect(estimateMode(keyFrames([]), { ...ESTIMATE_BASIS, 'key-frames': null })).toMatchObject({ basis: 'not-measured', costUsd: null, seconds: null, basisNote: null });
  });

  it('comes from the measured storyboard runs with no version', () => {
    const basis = keyFramesBasis();
    const estimate = estimateMode(keyFrames([]));
    expect(estimate.basis).toBe('measured');
    expect(estimate.costUsd?.one).toBe(Math.round(((10000 * 2 + basis.outputTokensPerSegment * 8 * 10) / 1e6) * 10000) / 10000);
    expect(estimate.seconds?.one).toBe(Math.round(basis.secondsPerSegment * 8));
    expect(estimate.basisNote).toBe('From measured runs of GPT-6.2 Sol, for 8 segments; prices of GPT-6.2 Sol.');
  });

  it('scales the last version of the same model by its answers and the segments', () => {
    const estimate = estimateMode(keyFrames([version('v1')]));
    expect(estimate).toMatchObject({
      basis: 'last-version',
      costUsd: { one: 0.02, most: 0.06 },
      seconds: { one: 30, most: 90 },
      basisNote: 'From your version v1 (GPT-6.2 Sol), for 8 segments.',
    });
  });

  it('takes the latest matching version', () => {
    const estimate = estimateMode(keyFrames([version('v1'), version('v3', { costUsd: 0.04, seconds: 10 })]));
    expect(estimate.basisNote).toContain('version v3');
    expect(estimate.costUsd?.one).toBe(0.04);
  });

  it.each([
    ['an agent', version('v1', {}, { made: 'agent' })],
    ['another model', version('v1', {}, { model: { provider: 'openai', id: 'gpt-6-luna', label: 'GPT-6 Luna' } })],
    ['the other mode', version('v1', { mode: 'animated' })],
    ['an update', version('v2', { mode: 'update', basedOn: 'v1' })],
  ])('does not use a version made by %s', (_name, other) => {
    expect(estimateMode(keyFrames([other])).basis).toBe('measured');
  });

  it('has no cost when the version has none, but its time', () => {
    const estimate = estimateMode(keyFrames([version('v1', { costUsd: null })]));
    expect(estimate.costUsd).toBeNull();
    expect(estimate.seconds).toEqual({ one: 30, most: 90 });
  });

  it('counts one answer when the run is missing', () => {
    const { run: _run, ...rest } = version('v1').input;
    const estimate = estimateMode(keyFrames([version('v1', { input: rest })]));
    expect(estimate.seconds?.one).toBe(60);
  });
});

describe('estimateStoryboard', () => {
  const docWith = (scenes: StoryboardScene[], model: StoryboardDoc['settings']['model'] = null): StoryboardDoc => {
    const doc = newStoryboard('parcel-1a2b3c', 'Parcel', NOW);
    return { ...doc, scenes, settings: { ...doc.settings, model } };
  };

  it('estimates both modes for a storyboard that can run', async () => {
    const answer = await estimateStoryboard(docWith(SCENES), { OPENAI_API_KEY: 'k' });
    expect(answer.problem).toBeNull();
    expect(answer.segments).toBe(4);
    expect(answer.estimates?.animated.model.id).toBe('gpt-6.2-sol');
    expect(answer.estimates?.['key-frames'].basis).toBe('measured');
    expect(answer.estimates?.animated.basis).toBe('measured');
  });

  it('says why a storyboard without words cannot run', async () => {
    expect(await estimateStoryboard(docWith([]), { OPENAI_API_KEY: 'k' })).toEqual({ problem: 'The storyboard has no words yet.', segments: 0, estimates: null });
  });

  it('names a provider without a key and still estimates', async () => {
    const answer = await estimateStoryboard(docWith(SCENES, { provider: 'anthropic', model: 'claude-opus-5-5' }), { OPENAI_API_KEY: 'k' });
    expect(answer.problem).toBe('Anthropic has no key. Add it to apps/story/.env.local and restart the app.');
    expect(answer.estimates?.animated.model.id).toBe('claude-opus-5-5');
  });

  it('gives equal answers twice', async () => {
    const doc = docWith(SCENES);
    const env = { OPENAI_API_KEY: 'k' };
    expect(await estimateStoryboard(doc, env)).toEqual(await estimateStoryboard(doc, env));
  });
});
