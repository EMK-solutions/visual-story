import type { RecordingPart, Transcript } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { duplicateScene, removeScene } from '@/components/create/scene-list';
import {
  EMPTY_VOICE,
  MAX_RECORDINGS,
  MAX_SCENE_PARTS,
  RECORDING_NAME_LIMIT,
  ownRecordingSchema,
  partsInUse,
  recordingOrderSchema,
  saidWords,
  sceneVoiceChangesSchema,
  sceneVoiceState,
  storyVoiceSchema,
  withRecordingOrder,
  withSceneChanges,
  withSceneParts,
  withoutRecording,
  withoutUnusedGenerated,
  type Recording,
  type StoryVoice,
  type VoiceView,
} from '../story-voice';

const part = (recordingId: string, fromSeconds = 0, toSeconds = 4): RecordingPart => ({ recordingId, fromSeconds, toSeconds });
const generated = (id: string, patch: Partial<Recording> = {}): Recording => ({ id, source: 'generated', name: 'Scene', durationSeconds: 4, spokenText: 'Red apples grow here.', voiceName: 'Kore', ...patch });
const own = (id: string, patch: Partial<Recording> = {}): Recording => ({ id, source: 'microphone', name: 'Take', durationSeconds: 4, ...patch });

/** Scene a: generated and own; b: only generated, the same recording as a's; c: a video. */
const full = (): StoryVoice => ({
  schema: 1,
  recordings: [generated('r1'), own('r2', { originalFile: 'r2.original.webm' }), own('r4', { source: 'video-file', videoOffsetSeconds: -0.2, originalFile: 'r4.original.mov' })],
  recordingsMade: 4,
  scenes: {
    'scene-a': { generated: [part('r1', 0, 2)], own: [part('r2')], use: 'own' },
    'scene-b': { generated: [part('r1', 2, 4)], use: 'generated' },
    'scene-c': { own: [part('r4', 0, 1), part('r2', 1, 2)], use: 'own' },
  },
});

/** Half a second per word. */
const heard = (text: string): Transcript => {
  const words = text.split(' ').map((word, index) => ({ text: word, startSeconds: index / 2, endSeconds: index / 2 + 0.4 }));
  return { words, durationSeconds: words.length / 2 };
};

function frozen<T>(value: T): T {
  if (typeof value === 'object' && value !== null) Object.values(Object.freeze(value)).forEach(frozen);
  return value;
}

describe('storyVoiceSchema', () => {
  it('takes a full voice, an empty one, and a part that ends a rounding error after its recording', () => {
    expect(storyVoiceSchema.parse(full())).toEqual(full());
    expect(storyVoiceSchema.parse(EMPTY_VOICE)).toEqual(EMPTY_VOICE);
    expect(storyVoiceSchema.safeParse({ ...full(), scenes: { 'scene-a': { own: [part('r2', 0, 4.005)], use: 'own' } } }).success).toBe(true);
  });

  const withRecording = (recording: object): object => ({ ...full(), recordings: [recording], recordingsMade: 9, scenes: {} });
  const withScene = (scene: object, id = 'scene-a'): object => ({ ...full(), scenes: { [id]: scene } });
  it.each<[string, object]>([
    ['another schema', { ...full(), schema: 2 }],
    ['an unknown field', { ...full(), extra: 1 }],
    ['an unknown field of a recording', withRecording({ ...own('r1'), extra: 1 })],
    ['an unknown field of a scene', withScene({ own: [part('r2')], use: 'own', extra: 1 })],
    ['an unknown field of a part', withScene({ own: [{ ...part('r2'), extra: 1 }], use: 'own' })],
    ['a recording id twice', { ...full(), recordings: [...full().recordings, own('r2')] }],
    ['fewer recordings made than the highest id', { ...full(), recordingsMade: 3 }],
    ['a bad recording id', withRecording(own('r0'))],
    ['too many recordings', { ...EMPTY_VOICE, recordingsMade: 999, recordings: Array.from({ length: MAX_RECORDINGS + 1 }, (_, index) => own(`r${index + 1}`)) }],
    ['a name that is too long', withRecording(own('r1', { name: 'x'.repeat(RECORDING_NAME_LIMIT + 1) }))],
    ['a recording without a length', withRecording(own('r1', { durationSeconds: 0 }))],
    ['a part of an unknown recording', withScene({ own: [part('r3')], use: 'own' })],
    ['a part that ends where it starts', withScene({ own: [part('r2', 1, 1)], use: 'own' })],
    ['a part that ends after its recording', withScene({ own: [part('r2', 0, 4.02)], use: 'own' })],
    ['a part before the recording', withScene({ own: [part('r2', -1, 1)], use: 'own' })],
    ['too many parts', withScene({ own: Array.from({ length: MAX_SCENE_PARTS + 1 }, () => part('r2')), use: 'own' })],
    ['a generated part of an own recording', withScene({ generated: [part('r2')], use: 'generated' })],
    ['an own part of a generated recording', withScene({ own: [part('r1')], use: 'own' })],
    ['the use of a kind without parts', withScene({ own: [part('r2')], use: 'generated' })],
    ['the use of a kind with an empty list', withScene({ own: [part('r2')], generated: [], use: 'generated' })],
    ['a bad scene id', withScene({ own: [part('r2')], use: 'own' }, 'constructor')],
    ['a generated recording without its text', withRecording(generated('r1', { spokenText: undefined }))],
    ['a generated recording without its voice', withRecording(generated('r1', { voiceName: undefined }))],
    ['a text that is too long', withRecording(generated('r1', { spokenText: 'x'.repeat(20001) }))],
    ['a text on an own recording', withRecording(own('r1', { spokenText: 'Hello' }))],
    ['a voice on an own recording', withRecording(own('r1', { voiceName: 'Kore' }))],
    ['a video offset on a microphone recording', withRecording(own('r1', { videoOffsetSeconds: 1 }))],
    ['a video offset that is too large', withRecording(own('r1', { source: 'video-file', videoOffsetSeconds: -901 }))],
    ['an original of another recording', withRecording(own('r1', { originalFile: 'r2.original.mov' }))],
    ['an original with another extension', withRecording(own('r1', { originalFile: 'r1.original.exe' }))],
    ['an original with a path', withRecording(own('r1', { originalFile: '../r1.original.mov' }))],
  ])('refuses %s', (_case, voice) => {
    expect(storyVoiceSchema.safeParse(voice).success).toBe(false);
  });
});

describe('the schemas of what a page sends', () => {
  const change = { own: [part('r2')] };
  const scenes = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, index) => [`scene-${index}`, change]));

  it('takes 1 to 40 scenes, null for no parts, and nothing unknown', () => {
    expect(sceneVoiceChangesSchema.safeParse(scenes(40)).success).toBe(true);
    expect(sceneVoiceChangesSchema.safeParse({ 'scene-a': { generated: null, own: [], use: 'own' } }).success).toBe(true);
    for (const wrong of [{}, scenes(41), { nul: change }, { 'scene-a': { other: 1 } }, { 'scene-a': { own: Array(MAX_SCENE_PARTS + 1).fill(part('r2')) } }]) {
      expect(sceneVoiceChangesSchema.safeParse(wrong).success).toBe(false);
    }
  });

  it('takes own recordings only, and an offset only for a video', () => {
    expect(ownRecordingSchema.safeParse({ source: 'microphone', name: 'Take' }).success).toBe(true);
    expect(ownRecordingSchema.safeParse({ source: 'video-file', name: 'Me.mov', videoOffsetSeconds: 0.3 }).success).toBe(true);
    for (const wrong of [{ source: 'generated', name: 'x' }, { source: 'microphone', name: 'x', videoOffsetSeconds: 1 }, { source: 'microphone', name: '' }, { source: 'microphone', name: 'x', spokenText: 'x' }]) {
      expect(ownRecordingSchema.safeParse(wrong).success).toBe(false);
    }
  });
});

describe('withSceneChanges', () => {
  it('uses the first own parts of a scene and leaves other scenes and the input as they are', () => {
    const before = frozen(full());
    const after = withSceneChanges(before, { 'scene-new': { own: [part('r2')] } });
    expect(after.scenes).toEqual({ ...before.scenes, 'scene-new': { own: [part('r2')], use: 'own' } });
    expect(after.scenes['scene-a']).toBe(before.scenes['scene-a']);
    expect(after.recordings).toEqual(before.recordings);
    expect(before).toEqual(full());
  });

  it('keeps what is used when own parts come beside generated ones, and changes it when asked', () => {
    const beside = withSceneChanges(full(), { 'scene-b': { own: [part('r2')] } });
    expect(beside.scenes['scene-b']).toEqual({ generated: [part('r1', 2, 4)], own: [part('r2')], use: 'generated' });
    expect(partsInUse(beside, 'scene-b')).toEqual([part('r1', 2, 4)]);
    const switched = withSceneChanges(beside, { 'scene-b': { use: 'own' } });
    expect(partsInUse(switched, 'scene-b')).toEqual([part('r2')]);
    expect(switched.recordings).toEqual(beside.recordings);
  });

  it.each([null, []])('changes to the other kind when the used one is taken away, and removes a scene without any (%j)', (none) => {
    const other = withSceneChanges(full(), { 'scene-a': { own: none } });
    expect(other.scenes['scene-a']).toEqual({ generated: [part('r1', 0, 2)], use: 'generated' });
    const gone = withSceneChanges(other, { 'scene-a': { generated: none } });
    expect(Object.keys(gone.scenes)).toEqual(['scene-b', 'scene-c']);
  });

  it('takes the kind that has parts when the asked one has none', () => {
    expect(withSceneChanges(full(), { 'scene-b': { use: 'own' } }).scenes['scene-b'].use).toBe('generated');
  });

  it('removes a generated recording that was replaced, but not one another scene still has', () => {
    const start: StoryVoice = { ...full(), recordings: [...full().recordings, generated('r5')], recordingsMade: 5 };
    const once = withSceneChanges(start, { 'scene-a': { generated: [part('r5', 0, 2)] } });
    expect(once.recordings.map(({ id }) => id)).toEqual(['r1', 'r2', 'r4', 'r5']);
    const twice = withSceneChanges(once, { 'scene-b': { generated: [part('r5', 2, 4)] } });
    expect(twice.recordings.map(({ id }) => id)).toEqual(['r2', 'r4', 'r5']);
    expect(twice.recordingsMade).toBe(5);
    expect(storyVoiceSchema.safeParse(twice).success).toBe(true);
  });

  it('keeps own recordings, and generated ones that no scene had before', () => {
    const start: StoryVoice = { ...full(), recordings: [...full().recordings, generated('r5')], recordingsMade: 5 };
    const after = withSceneChanges(start, { 'scene-a': { own: null }, 'scene-c': { own: null } });
    expect(after.recordings).toEqual(start.recordings);
  });
});

describe('withoutUnusedGenerated', () => {
  const run = (): StoryVoice => ({ ...full(), recordings: [...full().recordings, generated('r5'), generated('r6'), own('r7')], recordingsMade: 7 });

  it('takes away what withSceneParts leaves: generated recordings no scene has, never own ones', () => {
    const changed = withSceneParts(frozen(run()), { 'scene-a': { generated: [part('r5', 0, 2)] }, 'scene-b': { generated: [part('r5', 2, 4)] } });
    expect(changed.recordings).toEqual(run().recordings);
    const swept = withoutUnusedGenerated(changed);
    expect(swept.recordings.map(({ id }) => id)).toEqual(['r2', 'r4', 'r5', 'r7']);
    expect(swept).toMatchObject({ scenes: changed.scenes, recordingsMade: 7 });
  });

  it('keeps those made later than asked for, and gives the same object when nothing goes', () => {
    expect(withoutUnusedGenerated(run(), 5).recordings.map(({ id }) => id)).toEqual(['r1', 'r2', 'r4', 'r6', 'r7']);
    const voice = run();
    expect(withoutUnusedGenerated(voice, 4)).toBe(voice);
  });
});

describe('withoutRecording', () => {
  it('takes its parts out of all scenes and keeps those of others', () => {
    const before = frozen(full());
    const after = withoutRecording(before, 'r2');
    expect(after.recordings.map(({ id }) => id)).toEqual(['r1', 'r4']);
    expect(after.scenes).toEqual({
      'scene-a': { generated: [part('r1', 0, 2)], use: 'generated' },
      'scene-b': before.scenes['scene-b'],
      'scene-c': { own: [part('r4', 0, 1)], use: 'own' },
    });
    expect(after.recordingsMade).toBe(4);
    expect(Object.keys(withoutRecording(before, 'r1').scenes)).toEqual(['scene-a', 'scene-c']);
  });

  it('answers the same object for an unknown id', () => {
    const voice = full();
    expect(withoutRecording(voice, 'r3')).toBe(voice);
  });
});

it('gives a duplicated scene the parts of the original, and keeps those of a deleted one', () => {
  const scenes = duplicateScene([{ id: 'scene-a', title: 'A', shows: '', speech: 'Hello' }], 0, 'scene-copy');
  const { generated: made, own: recorded, use } = full().scenes['scene-a'];
  const voice = withSceneChanges(full(), { 'scene-copy': { generated: made, own: recorded, use } });
  expect(scenes.map(({ id }) => partsInUse(voice, id))).toEqual([[part('r2')], [part('r2')]]);
  expect(removeScene(scenes, 0).map(({ id }) => partsInUse(voice, id))).toEqual([[part('r2')]]);
  expect(partsInUse(voice, 'scene-a')).toEqual([part('r2')]);
});

describe('withRecordingOrder', () => {
  const idsAfter = (voice: StoryVoice, ...order: string[]): string[] => withRecordingOrder(voice, order).recordings.map(({ id }) => id);

  it('puts own recordings in the order given, and generated ones behind them', () => {
    const before = frozen(full());
    const after = withRecordingOrder(before, ['r4', 'r2']);
    expect(after).toEqual({ ...full(), recordings: [before.recordings[2], before.recordings[1], before.recordings[0]] });
    expect(storyVoiceSchema.safeParse(after).success).toBe(true);
  });

  it('puts own ones that are not named after the others, and ignores what it does not know', () => {
    const voice = { ...full(), recordings: [...full().recordings, own('r5')], recordingsMade: 5 };
    expect(idsAfter(voice, 'r5')).toEqual(['r5', 'r2', 'r4', 'r1']);
    expect(idsAfter(voice, 'r9', 'r4', 'r1')).toEqual(['r4', 'r2', 'r5', 'r1']);
  });

  it('gives the same object when nothing moves', () => {
    const voice = withRecordingOrder(full(), ['r2', 'r4']);
    expect(withRecordingOrder(voice, ['r2', 'r4'])).toBe(voice);
    expect(withRecordingOrder(voice, ['r2'])).toBe(voice);
    expect(withRecordingOrder(EMPTY_VOICE, ['r1'])).toBe(EMPTY_VOICE);
  });

  it('takes from one to all recordings, each once', () => {
    const many = Array.from({ length: MAX_RECORDINGS + 1 }, (_, index) => `r${index + 1}`);
    expect(recordingOrderSchema.safeParse(many.slice(1)).success).toBe(true);
    for (const order of [[], many, ['r1', 'r1'], ['r0']]) expect(recordingOrderSchema.safeParse(order).success).toBe(false);
  });
});

describe('sceneVoiceState', () => {
  const view = (recordings: Recording[], scene: StoryVoice['scenes'][string], transcripts: VoiceView['transcripts'] = {}): VoiceView => ({
    voice: { schema: 1, recordings, recordingsMade: 9, scenes: { 'scene-a': scene } },
    transcripts,
  });
  const stateOf = (voice: VoiceView, ...lines: string[]) => sceneVoiceState(voice, 'scene-a', lines);

  it('is none for a scene without parts, also for the name of an object member', () => {
    const voice = view([own('r1')], { own: [part('r1')], use: 'own' });
    expect(sceneVoiceState(voice, 'scene-b', ['Hello'])).toEqual({ kind: 'none' });
    expect(sceneVoiceState(voice, 'constructor', ['Hello'])).toEqual({ kind: 'none' });
  });

  it('judges a generated voice by the text it was made from', () => {
    const voice = view([generated('r1')], { generated: [part('r1')], use: 'generated' }, { r1: heard('Red apples glow here') });
    expect(stateOf(voice, 'Red apples, grow here')).toEqual({ kind: 'fits' });
    expect(stateOf(voice, 'Green apples grow here.')).toEqual({ kind: 'out-of-date' });
  });

  it('joins the texts of several generated recordings, each once', () => {
    const recordings = [generated('r1'), generated('r2', { spokenText: 'Blue boats sail away.' })];
    const voice = view(recordings, { generated: [part('r2', 0, 2), part('r2', 2, 4), part('r1')], use: 'generated' });
    expect(stateOf(voice, 'Blue boats sail away.', 'Red apples grow here.')).toEqual({ kind: 'fits' });
    expect(stateOf(voice, 'Red apples grow here.', 'Blue boats sail away.')).toEqual({ kind: 'out-of-date' });
  });

  it('compares the words of own parts over several recordings', () => {
    const scene = { own: [part('r1', 0, 1), part('r2', 1, 2)], use: 'own' as const };
    const transcripts = { r1: heard('Red apples go away'), r2: heard('They say grow here') };
    const voice = view([own('r1'), own('r2')], scene, transcripts);
    expect(stateOf(voice, 'Red apples', 'grow here.')).toEqual({ kind: 'fits' });
    expect(stateOf(voice, 'Red apples never grow outside')).toEqual({ kind: 'differs', words: 2 });
    expect(stateOf(voice)).toEqual({ kind: 'differs', words: 4 });
    expect(stateOf({ ...voice, transcripts: { r1: transcripts.r1 } }, 'Red apples')).toEqual({ kind: 'not-transcribed' });
  });

  it('has the words a scene plays, with times that go on over its recordings', () => {
    const scene = { own: [part('r1', 0, 1), part('r2', 1, 2)], use: 'own' as const };
    const transcripts = { r1: heard('Red apples go away'), r2: heard('They say grow here') };
    const voice = view([own('r1'), own('r2')], scene, transcripts);
    const said = saidWords(voice, 'scene-a');
    expect(said.map(({ text }) => text)).toEqual(['Red', 'apples', 'grow', 'here']);
    expect(said.map(({ startSeconds }) => startSeconds)).toEqual([...said.map(({ startSeconds }) => startSeconds)].sort((a, b) => a - b));
    expect(saidWords(voice, 'scene-z')).toEqual([]);
    expect(saidWords({ ...voice, transcripts: {} }, 'scene-a')).toEqual([]);
  });

  it('does not read a number across two recordings', () => {
    const word = (text: string, startSeconds: number, endSeconds: number) => ({ text, startSeconds, endSeconds });
    const transcripts: VoiceView['transcripts'] = {
      r1: { words: [word('We', 0, 0.3), word('had', 0.4, 0.7), word('twenty', 0.8, 1.2)], durationSeconds: 1.2 },
      r2: { words: [word('Six', 0.2, 0.5), word('came', 0.6, 0.9)], durationSeconds: 1 },
    };
    const voice = view([own('r1'), own('r2')], { own: [part('r1', 0, 1.2), part('r2', 0, 1)], use: 'own' }, transcripts);
    expect(stateOf(voice, 'We had twenty', 'Six came')).toEqual({ kind: 'fits' });
  });
});
