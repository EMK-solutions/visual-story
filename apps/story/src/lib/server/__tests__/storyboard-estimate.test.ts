import { DRAFT_SCENES, KEY_FRAMES_FIXTURES } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { GenerationInput } from '@/lib/generation-input';
import { MAX_NOTES, MAX_VERSIONS, newStoryboard, type StoryboardDoc, type StoryboardScene, type StoryboardVersion } from '@/lib/storyboard-doc';
import { checkV3Value } from '../v3-story';
import { CHARS_PER_TOKEN, ESTIMATE_BASIS, estimateMode, estimateScenes, estimateStoryboard, type EstimateInput, type MeasuredBasis } from '../storyboard-estimate';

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
    // Called by its place in the variant, not by its id.
    expect(estimate.basisNote).toContain('your version v2');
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

describe('estimateScenes', () => {
  const ENV = { OPENAI_API_KEY: 'k' };
  const HALL: StoryboardScene = { id: 'scene-cccc3333', title: 'At the sorting hall', shows: '', speech: 'The parcel is sorted. It goes onto a van.' };
  const BASE = version('v1', {}, { made: 'agent', script: { segments: texts } });
  const stored = (over: Partial<StoryboardVersion> = {}) => ({ version: { ...BASE, ...over }, answer: JSON.stringify(KEY_FRAMES_FIXTURES.parcel.answer), project: null });
  const docOf = (over: Partial<StoryboardDoc> = {}): StoryboardDoc => ({ ...newStoryboard('parcel-1a2b3c', 'Parcel', NOW), scenes: [SCENES[0] as StoryboardScene, HALL, SCENES[1] as StoryboardScene], versions: [BASE], currentVersionId: 'v1', ...over });
  const SCENES_RUN = version('v2', {
    mode: 'scenes',
    basedOn: 'v1',
    kept: { scenes: ['s-a'], frames: [] },
    scenes: [
      { sceneId: null, title: 'Kept', shows: '', first: 1, last: 6, answerSceneId: 's-a' },
      { sceneId: null, title: 'Made', shows: '', first: 7, last: 10, answerSceneId: 's-b' },
    ],
  }, { script: { segments: Array.from({ length: 10 }, (_, index) => `Line ${index}.`) } });

  it('counts the segments to make, and those the last run of scenes made', async () => {
    const between = [version('v3', { mode: 'update', basedOn: 'v2', costUsd: 9 }), version('v4', { mode: 'look', basedOn: 'v3', costUsd: 0, seconds: 0 })];
    const { problem, segments, estimate } = await estimateScenes(docOf({ versions: [BASE, SCENES_RUN, ...between] }), [HALL.id], stored(), ENV);
    expect([problem, segments]).toEqual([null, 2]);
    // 0.02 dollars and 30 s for two answers of 4 segments; now 2 segments.
    expect(estimate).toMatchObject({ mode: 'key-frames', basis: 'last-version', costUsd: { one: 0.005, most: 0.015 }, seconds: { one: 8, most: 23 }, basisNote: 'From your version v2 (GPT-6.2 Sol), for 2 segments.' });
  });

  it('counts the kept storyboard that is sent along', async () => {
    const onBase = await estimateScenes(docOf(), [HALL.id], stored(), ENV);
    const first = await estimateScenes(docOf({ versions: [] }), [HALL.id], null, ENV);
    expect(first).toMatchObject({ problem: null, segments: 2, estimate: { basis: 'measured' } });
    const more = (onBase.estimate?.costUsd?.one ?? 0) - (first.estimate?.costUsd?.one ?? 0);
    expect(more).toBeGreaterThan(((stored().answer.length / 2 / CHARS_PER_TOKEN) * 2) / 1e6);
    expect(onBase.estimate?.seconds).toEqual(first.estimate?.seconds);
  });

  it('gives the numbers of the whole storyboard when every scene is ticked', async () => {
    const whole = await estimateStoryboard(docOf(), ENV);
    const ticked = await estimateScenes(docOf(), docOf().scenes.map(({ id }) => id), stored(), ENV);
    expect(ticked).toEqual({ problem: whole.problem, segments: whole.segments, estimate: whole.estimates?.['key-frames'] });
  });

  it('tells the numbers without a key too', async () => {
    const { problem, estimate } = await estimateScenes(docOf({ settings: { ...docOf().settings, model: { provider: 'anthropic', model: 'claude-opus-5-5' } } }), [HALL.id], stored(), ENV);
    expect(problem).toBe('Anthropic has no key. Add it to apps/story/.env.local and restart the app.');
    expect(estimate).not.toBeNull();
  });

  it('of a variant without versions uses what the others took', async () => {
    const rough = await estimateStoryboard(docOf({ versions: [] }), ENV);
    const known = await estimateStoryboard(docOf({ versions: [] }), ENV, [SCENES_RUN]);
    expect(known.estimates?.['key-frames'].basis).not.toEqual(rough.estimates?.['key-frames'].basis);
    const own = await estimateStoryboard(docOf({ versions: [SCENES_RUN] }), ENV);
    expect(known.estimates?.['key-frames']).toEqual({ ...own.estimates?.['key-frames'], basisNote: expect.stringContaining('the last version of another variant') });
  });

  describe('with layouts', () => {
    const speaker = { kind: 'speaker' } as const;
    const inFormat = (over: Partial<StoryboardDoc>, shape: '16:9' | '9:16'): StoryboardDoc => {
      const doc = docOf(over);
      return { ...doc, settings: { ...doc.settings, format: { shape, staging: { kind: 'content' } } } };
    };

    it('counts the ticked scenes only and no kept storyboard after a change of shape', async () => {
      const changed = await estimateScenes(inFormat({}, '9:16'), [HALL.id], stored(), ENV);
      expect(changed).toMatchObject({ problem: null, segments: 2 });
      expect(changed).toEqual(await estimateScenes(inFormat({ versions: [] }, '9:16'), [HALL.id], null, ENV));
    });

    it('has as its problem that there is nothing to draw', async () => {
      const doc = inFormat({ versions: [], scenes: docOf().scenes.map((scene) => ({ ...scene, staging: speaker })) }, '16:9');
      expect(await estimateScenes(doc, [HALL.id], null, ENV)).toEqual({ problem: expect.stringMatching(/^The speaker fills every scene of this run/), segments: 0, estimate: null });
    });
  });

  it('gives the numbers of animated scenes on an animated draft', async () => {
    const { answer: whole, segments } = DRAFT_SCENES.base;
    const project = checkV3Value(whole, segments, 'v3-story', { requirePanelTypes: false }).project;
    const draft = { ...stored({ mode: 'animated', input: { ...version('v1').input, format: 'v3' } }), answer: JSON.stringify(whole), project };
    const doc = docOf({ versions: [draft.version] });
    const some = await estimateScenes(doc, [HALL.id], draft, ENV);
    expect(some).toMatchObject({ problem: null, segments: 2 });
    const all = await estimateScenes(doc, doc.scenes.map(({ id }) => id), draft, ENV);
    expect(all.estimate).toEqual((await estimateStoryboard(doc, ENV)).estimates?.animated);
    expect(some.estimate?.seconds?.one).toBeLessThan(all.estimate?.seconds?.one ?? 0);
  });

  it('takes the numbers of a mode from versions of its own kind', () => {
    const run = version('v1', { mode: 'scenes' });
    const draftRun = version('v1', { mode: 'scenes', input: { ...run.input, format: 'v3' } });
    const basisOf = (mode: EstimateInput['mode'], one: StoryboardVersion) => estimateMode(input({ mode, doc: { versions: [one] } })).basis;
    const none = estimateMode(input({ mode: 'animated', doc: { versions: [] } })).basis;
    expect(basisOf('animated', run)).toEqual(none);
    expect(basisOf('animated', draftRun)).not.toEqual(none);
    expect(basisOf('key-frames', draftRun)).toEqual(estimateMode(input({ mode: 'key-frames', doc: { versions: [] } })).basis);
  });

  /** Numbers share one width: the kept road would change without the wide one of the warehouse. */
  const withNumbers = (): string => {
    const { elements, snapshots, ...rest } = KEY_FRAMES_FIXTURES.parcel.answer as { elements: { id: string }[]; snapshots: { id: string; states?: unknown }[] };
    const stat = (id: string, value: number) => ({ id, tone: 'primary', content: { kind: 'stat', value, label: 'Orders', sizedBy: 'box' } });
    const row = (ids: string[]) => ({ main: { arrange: 'row', ids } });
    const frames = snapshots.map((frame) => {
      const { states: _states, ...still } = frame;
      if (frame.id === 'p2') return { ...frame, contents: row(['warehouse', 'parcel', 'few', 'wide']) };
      return frame.id === 'p4' ? { ...still, contents: row(['parcel', 'few', 'short']) } : frame;
    });
    return JSON.stringify({ ...rest, elements: [...elements, stat('few', 7), stat('wide', 123456789), stat('short', 12)], snapshots: frames });
  };
  const many = <T,>(count: number, make: (index: number) => T): T[] => Array.from({ length: count }, (_, index) => make(index));
  it.each<[string, Partial<StoryboardDoc>, string[], ReturnType<typeof stored> | null, RegExp]>([
    ['200 versions', { versions: many(MAX_VERSIONS, (index) => ({ ...BASE, id: `v${index + 1}` })) }, [HALL.id], stored(), /has 200 versions/],
    ['notes that do not fit', { notes: many(MAX_NOTES, (index) => ({ id: `n-${index}`, scope: 'story' as const, versionId: 'v1', text: 'Calmer', at: NOW.toISOString() })) }, [HALL.id], stored(), /too many notes/],
    ['a scene that is gone', {}, ['scene-gone'], stored(), /not in the script/],
    ['no base though there is one', {}, [HALL.id], null, /by now/],
    ['a base that does not read', {}, [HALL.id], { ...stored(), answer: 'Sorry.' }, /can no longer be read/],
    ['a kept scene that would change', {}, ['scene-aaaa1111', HALL.id], { ...stored(), answer: withNumbers() }, /which is no longer the same\. Tick it too\.$/],
    ['a model that is not known', { settings: { ...docOf().settings, model: { provider: 'gone', model: 'x' } } as StoryboardDoc['settings'] }, [HALL.id], stored(), /model of this storyboard is not known/],
  ])('has as its problem %s', async (_name, over, sceneIds, base, problem) => {
    expect(await estimateScenes(docOf(over), sceneIds, base, ENV)).toEqual({ problem: expect.stringMatching(problem), segments: 0, estimate: null });
  });
});
