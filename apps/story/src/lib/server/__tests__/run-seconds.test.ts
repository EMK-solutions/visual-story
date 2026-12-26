import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecordingPart, Transcript } from '@visual-flow/story-core';
import { PARCEL_SEGMENTS } from '@/components/create/__tests__/parcel-versions';
import { PARCEL_TRANSCRIPT, transcriptOf } from '@/components/create/__tests__/voiced-parcel';
import { EMPTY_VOICE, type SceneVoice, type VoiceView } from '@/lib/story-voice';
import { DEFAULT_GUIDE_SETTINGS } from '../mixed-guide';
import { voiceSeconds, withVoiceSeconds, type SpokenScene } from '../run-seconds';
import type { StoryboardRun } from '../storyboard-run';

const { readVoiceView } = vi.hoisted(() => ({ readVoiceView: vi.fn() }));
vi.mock('../story-voices', () => ({ readVoiceView }));

/** Between the two scenes of the parcel story. */
const CUT = 7.1;
const END = PARCEL_TRANSCRIPT.durationSeconds;
const SCENES: SpokenScene[] = [
  { sceneId: 'scene-a', first: 1, last: 2 },
  { sceneId: 'scene-b', first: 3, last: 4 },
];
const [FIRST = '', SECOND = '', THIRD = '', FOURTH = ''] = PARCEL_SEGMENTS;

const part = (recordingId: string, fromSeconds: number, toSeconds: number): RecordingPart => ({ recordingId, fromSeconds, toSeconds });
const own = (...parts: RecordingPart[]): SceneVoice => ({ own: parts, use: 'own' });
const viewOf = (scenes: Record<string, SceneVoice>, transcripts: Record<string, Transcript> = { r1: PARCEL_TRANSCRIPT }): VoiceView => ({ voice: { ...EMPTY_VOICE, scenes }, transcripts });
const BOTH = viewOf({ 'scene-a': own(part('r1', 0, CUT)), 'scene-b': own(part('r1', CUT, END)) });

function expectSeconds(seconds: readonly (number | null)[] | undefined, expected: readonly (number | null)[]): void {
  expect(seconds).toHaveLength(expected.length);
  expected.forEach((one, index) => {
    if (one === null) expect(seconds?.[index]).toBeNull();
    else expect(seconds?.[index]).toBeCloseTo(one);
  });
}

describe('voiceSeconds', () => {
  it('measures each segment with its pause, of one recording over two scenes', () => {
    expectSeconds(voiceSeconds(PARCEL_SEGMENTS, SCENES, BOTH), [3.4, 3.7, 3.4, 4.2]);
  });

  it('gives each scene its own seconds when the run has them in the other order', () => {
    const scenes = [{ sceneId: 'scene-b', first: 1, last: 2 }, { sceneId: 'scene-a', first: 3, last: 4 }];
    expectSeconds(voiceSeconds([THIRD, FOURTH, FIRST, SECOND], scenes, BOTH), [3.4, 4.2, 3.4, 3.7]);
  });

  it('measures only the scene that has a voice', () => {
    expectSeconds(voiceSeconds(PARCEL_SEGMENTS, SCENES, viewOf({ 'scene-b': own(part('r1', CUT, END)) })), [null, null, 3.4, 4.2]);
  });

  it('counts the pause between two recordings for the segment before it', () => {
    const [one, two] = [transcriptOf([FIRST]), transcriptOf([SECOND])];
    const view = viewOf({ 'scene-a': own(part('r1', 0, one.durationSeconds), part('r2', 0, two.durationSeconds)) }, { r1: one, r2: two });
    expectSeconds(voiceSeconds([FIRST, SECOND], SCENES.slice(0, 1), view), [one.durationSeconds + 0.5, two.durationSeconds]);
  });

  it('keeps the estimate of a segment that was not said, and measures its neighbor', () => {
    const view = viewOf({ 'scene-a': own(part('r1', 0, CUT)) });
    const seconds = voiceSeconds([FIRST, 'Purple elephants dance under seven bridges.'], SCENES.slice(0, 1), view);
    expect(seconds?.[0]).toBeGreaterThan(0);
    expect(seconds?.[1]).toBeNull();
  });

  it('measures the kind in use only', () => {
    const slow: Transcript = { words: PARCEL_TRANSCRIPT.words.map((word) => ({ ...word, startSeconds: 2 * word.startSeconds, endSeconds: 2 * word.endSeconds })), durationSeconds: 2 * END };
    const scene = { generated: [part('r1', 0, CUT)], own: [part('r2', 0, 2 * CUT)] };
    const secondsWith = (use: SceneVoice['use']) => voiceSeconds([FIRST, SECOND], SCENES.slice(0, 1), viewOf({ 'scene-a': { ...scene, use } }, { r1: PARCEL_TRANSCRIPT, r2: slow }));
    expectSeconds(secondsWith('generated'), [3.4, 3.7]);
    expectSeconds(secondsWith('own'), [6.8, 7.4]);
  });

  it('measures nothing in a scene that cannot be told, beside one that can', () => {
    const unknownWords = viewOf({ 'scene-a': own(part('r2', 0, CUT)), 'scene-b': own(part('r1', CUT, END)) });
    expectSeconds(voiceSeconds(PARCEL_SEGMENTS, SCENES, unknownWords), [null, null, 3.4, 4.2]);
    for (const sceneId of [null, 'scene-x']) {
      const scenes = [{ sceneId, first: 1, last: 2 }, ...SCENES.slice(1)];
      expectSeconds(voiceSeconds(PARCEL_SEGMENTS, scenes, BOTH), [null, null, 3.4, 4.2]);
    }
  });

  it('measures no segment without a length', () => {
    const atOnce = transcriptOf([FIRST]).words.map((word) => ({ ...word, startSeconds: 0, endSeconds: 0 }));
    const transcript: Transcript = { words: [...atOnce, ...transcriptOf([SECOND]).words], durationSeconds: 5 };
    const view = viewOf({ 'scene-a': own(part('r1', 0, 5)) }, { r1: transcript });
    expectSeconds(voiceSeconds([FIRST, SECOND], SCENES.slice(0, 1), view), [null, 5]);
  });

  it('is undefined when nothing was measured or there are no scenes', () => {
    expect(voiceSeconds(PARCEL_SEGMENTS, SCENES, viewOf({}))).toBeUndefined();
    expect(voiceSeconds(PARCEL_SEGMENTS, SCENES, { ...BOTH, transcripts: {} })).toBeUndefined();
    expect(voiceSeconds(PARCEL_SEGMENTS, [], BOTH)).toBeUndefined();
  });
});

describe('withVoiceSeconds', () => {
  const RUN: StoryboardRun = {
    mode: 'key-frames',
    segments: PARCEL_SEGMENTS,
    scenes: SCENES.map(({ first, last }) => ({ title: 'Scene', description: '', first, last })),
    sceneIds: ['scene-a', 'scene-b'],
    guide: DEFAULT_GUIDE_SETTINGS,
    font: 'inter',
    theme: null,
  };

  beforeEach(() => {
    readVoiceView.mockReset().mockResolvedValue(BOTH);
  });

  it('takes the scenes of the run by their ids and leaves the run as it is', async () => {
    const made = await withVoiceSeconds(RUN, 'parcel-1');
    expect(readVoiceView).toHaveBeenCalledWith('parcel-1');
    expectSeconds(made.seconds, [3.4, 3.7, 3.4, 4.2]);
    expect({ ...made, seconds: undefined }).toEqual({ ...RUN, seconds: undefined });
    expect(RUN.seconds).toBeUndefined();
  });

  it('prefers the scenes that are given', async () => {
    const made = await withVoiceSeconds(RUN, 'parcel-1', [{ sceneId: null, first: 1, last: 2 }, ...SCENES.slice(1)]);
    expectSeconds(made.seconds, [null, null, 3.4, 4.2]);
  });

  it('is the same object when nothing can be measured', async () => {
    const { sceneIds: _, ...inline } = RUN;
    expect(await withVoiceSeconds(inline, 'parcel-1')).toBe(inline);
    readVoiceView.mockResolvedValueOnce({ voice: EMPTY_VOICE, transcripts: {} });
    expect(await withVoiceSeconds(RUN, 'parcel-1')).toBe(RUN);
    readVoiceView.mockResolvedValueOnce(null);
    expect(await withVoiceSeconds(RUN, 'parcel-1')).toBe(RUN);
    readVoiceView.mockRejectedValueOnce(new Error('damaged'));
    expect(await withVoiceSeconds(RUN, 'parcel-1')).toBe(RUN);
  });
});
