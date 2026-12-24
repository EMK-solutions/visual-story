import { describe, expect, it } from 'vitest';
import { cutBefore, JOIN_PAUSE_SECONDS, joinVoice, matchVoice, transcriptSchema, wordsOfPart } from '../index';
import type { JoinedVoice, JoinScene, RecordingPart, Transcript } from '../index';
import { voiceTranscript } from '../fixtures/data-sets/voice';
import { demo } from './acceptance/demo-scripts';

const story = demo('uc-voice-001');
/** Where the sound of each reading is cut between its four scenes. */
const READINGS = [
  { setId: 'voice-clean-read', cuts: [10.51, 32.35, 42.62] },
  { setId: 'voice-pauses', cuts: [14.78, 47.28, 60.35] },
] as const;

const part = (recordingId: string, fromSeconds: number, toSeconds: number): RecordingPart => ({ recordingId, fromSeconds, toSeconds });
const scene = (...parts: RecordingPart[]): JoinScene => ({ parts, silentSeconds: 9 });
const silence = (silentSeconds: number): JoinScene => ({ parts: [], silentSeconds });
const said = (durationSeconds: number, ...words: [text: string, startSeconds: number, endSeconds: number][]): Transcript => ({
  words: words.map(([text, startSeconds, endSeconds]) => ({ text, startSeconds, endSeconds })),
  durationSeconds,
});

/** Joins, and checks what holds for every result: a valid transcript, and inputs as they were. */
function join(scenes: readonly JoinScene[], transcripts: Readonly<Record<string, Transcript>> = {}): JoinedVoice {
  const before = JSON.stringify({ scenes, transcripts });
  const joined = joinVoice(scenes, transcripts);
  expect(transcriptSchema.safeParse(joined.transcript).error).toBeUndefined();
  expect(JSON.stringify({ scenes, transcripts })).toBe(before);
  return joined;
}

/** The sound cut into its four scenes. */
function fourParts(recordingId: string, sound: Transcript, cuts: readonly number[]): RecordingPart[] {
  const edges = [0, ...cuts, sound.durationSeconds];
  return edges.slice(1).map((to, index) => part(recordingId, edges[index], to));
}

const textsOf = ({ transcript }: JoinedVoice): string[] => transcript.words.map(({ text }) => text);
const sceneOfBeat = (beatId: string): number => story.story.sceneIds.findIndex((id) => story.story.scenes[id].beats.some((beat) => beat.id === beatId));

describe.each(READINGS)('joinVoice with the reading $setId', ({ setId, cuts }) => {
  const sound = voiceTranscript(setId);

  it('gives the sound itself, whole or cut into its scenes', () => {
    for (const scenes of [[scene(part('r1', 0, sound.durationSeconds))], fourParts('r1', sound, cuts).map((each) => scene(each))]) {
      const joined = join(scenes, { r1: sound });
      expect(joined.runs).toEqual([{ recordingId: 'r1', fromSeconds: 0, toSeconds: sound.durationSeconds, startSeconds: 0 }]);
      expect(joined.transcript).toEqual(sound);
      expect(matchVoice(story, joined.transcript)).toEqual(matchVoice(story, sound));
    }
  });

  it('puts a pause between four recordings', () => {
    const pieces = fourParts('r1', sound, cuts);
    const recordings = Object.fromEntries(
      pieces.map((piece, index): [string, Transcript] => {
        const words = wordsOfPart(sound, piece).map((word) => ({ ...word, startSeconds: word.startSeconds - piece.fromSeconds, endSeconds: word.endSeconds - piece.fromSeconds }));
        return [`p${index}`, { words, durationSeconds: piece.toSeconds - piece.fromSeconds }];
      }),
    );
    const joined = join(Object.entries(recordings).map(([id, { durationSeconds }]) => scene(part(id, 0, durationSeconds))), recordings);
    expect(joined.runs).toHaveLength(4);
    const whole = matchVoice(story, sound)!.voice.beats;
    const beats = matchVoice(story, joined.transcript)!.voice.beats;
    expect(beats.map(({ beatId }) => beatId)).toEqual(whole.map(({ beatId }) => beatId));
    beats.forEach(({ beatId, startSeconds }, index) => {
      expect(startSeconds, beatId).toBeCloseTo(whole[index].startSeconds + JOIN_PAUSE_SECONDS * sceneOfBeat(beatId), 6);
    });
  });
});

describe('a scene without a voice', () => {
  const sound = voiceTranscript('voice-clean-read');
  const [first, , third, fourth] = fourParts('r1', sound, READINGS[0].cuts);
  const joined = join([scene(first), silence(28.1), scene(third), scene(fourth)], { r1: sound });

  it('is silent, without a pause beside the silence', () => {
    expect(joined.runs).toHaveLength(2);
    expect(joined.runs[1].startSeconds).toBeCloseTo(10.51 + 28.1, 9);
    expect(joined.transcript.durationSeconds).toBeCloseTo(10.51 + 28.1 + sound.durationSeconds - 32.35, 9);
  });

  it('of no length leaves the pause between two recordings', () => {
    const { runs } = join([scene(part('r1', 0, 2)), silence(0), scene(part('r2', 0, 1))]);
    expect(runs.map(({ startSeconds }) => startSeconds)).toEqual([0, 2 + JOIN_PAUSE_SECONDS]);
  });

  it('of no length leaves neighbours one run', () => {
    const { runs } = join([scene(part('r1', 0, 2)), silence(0), scene(part('r1', 2, 4))]);
    expect(runs).toEqual([{ recordingId: 'r1', fromSeconds: 0, toSeconds: 4, startSeconds: 0 }]);
  });

  it('has missing lines, and its pictures come in the silence', () => {
    const { lines, voice } = matchVoice(story, joined.transcript)!;
    expect(lines.map(({ status }) => status)).toEqual(lines.map(({ number }) => (number >= 3 && number <= 8 ? 'missing' : 'found')));
    const starts = voice.beats.filter(({ beatId }) => sceneOfBeat(beatId) === 1).map(({ startSeconds }) => startSeconds);
    expect(starts.length).toBeGreaterThan(1);
    // `matchVoice` counts the silence from the last word, a moment before the cut.
    expect(starts[0]).toBe(sound.words[25].endSeconds);
    for (const start of starts.slice(1)) {
      expect(start).toBeGreaterThan(10.51);
      expect(start).toBeLessThan(10.51 + 28.1);
    }
  });
});

describe('words on a cut', () => {
  const sound = said(4, ['one', 0, 1], ['two', 1.5, 2.5], ['three', 3, 4]);

  it('belong to the part with their middle, clipped there', () => {
    expect(join([scene(part('r1', 0, 2.25))], { r1: sound }).transcript.words[1]).toEqual({ text: 'two', startSeconds: 1.5, endSeconds: 2.25 });
    expect(join([scene(part('r1', 1.75, 4))], { r1: sound }).transcript.words[0]).toEqual({ text: 'two', startSeconds: 0, endSeconds: 0.75 });
    expect(wordsOfPart(sound, part('r1', 1.75, 4))[0]).toEqual({ text: 'two', startSeconds: 1.5, endSeconds: 2.5 });
  });

  it('are in neither of two parts that leave them out', () => {
    expect(textsOf(join([scene(part('r1', 0, 1.75), part('r1', 2.25, 4))], { r1: sound }))).toEqual(['one', 'three']);
  });

  it('stay whole between neighbours', () => {
    expect(join([scene(part('r1', 0, 1.75)), scene(part('r1', 1.75, 4))], { r1: sound }).transcript).toEqual(sound);
  });

  it('are in the later part when the cut is exactly their middle', () => {
    expect(wordsOfPart(sound, part('r1', 0, 2)).map(({ text }) => text)).toEqual(['one']);
    expect(wordsOfPart(sound, part('r1', 2, 4)).map(({ text }) => text)).toEqual(['two', 'three']);
  });

  it('stay at the very end of the recording, also without a length', () => {
    expect(textsOf(join([scene(part('r1', 0, 2))], { r1: said(2, ['one', 0, 1], ['end', 2, 2]) }))).toEqual(['one', 'end']);
  });
});

describe('the order of parts', () => {
  const sound = said(4, ['one', 0.5, 1.5], ['two', 2.5, 3.5]);
  const [first, second] = [part('r1', 0, 2), part('r1', 2, 4)];
  const startsOf = ({ runs }: JoinedVoice): number[] => runs.map(({ startSeconds }) => startSeconds);

  it('has a pause between parts that do not follow each other', () => {
    const reversed = join([scene(second), scene(first)], { r1: sound });
    expect(textsOf(reversed)).toEqual(['two', 'one']);
    expect(startsOf(reversed)).toEqual([0, 2.5]);
    const twice = join([scene(first), scene(first)], { r1: sound });
    expect(textsOf(twice)).toEqual(['one', 'one']);
    expect(startsOf(twice)).toEqual([0, 2.5]);
  });

  it.each([-0.0005, 0.0005])('takes parts that are %d s apart as one run', (gap) => {
    const { runs } = join([scene(first), scene(part('r1', 2 + gap, 4))], { r1: sound });
    expect(runs).toEqual([{ recordingId: 'r1', fromSeconds: 0, toSeconds: 4, startSeconds: 0 }]);
  });

  it('joins two recordings in one scene', () => {
    const joined = join([scene(first, part('r2', 0, 1))], { r1: sound, r2: said(1, ['three', 0.2, 0.8]) });
    expect(textsOf(joined)).toEqual(['one', 'three']);
    expect(startsOf(joined)).toEqual([0, 2.5]);
    expect(joined.transcript.durationSeconds).toBe(3.5);
  });

  it('leaves out a part without a length', () => {
    expect(join([scene(first, part('r2', 1, 1), second)], { r1: sound }).runs).toHaveLength(1);
    expect(join([scene(part('r1', 1, 1))], { r1: sound })).toEqual({ runs: [], transcript: { words: [], durationSeconds: 9 } });
  });
});

describe('sound without words', () => {
  it('plays a recording that has no transcript', () => {
    expect(join([scene(part('r1', 1, 3))])).toEqual({
      runs: [{ recordingId: 'r1', fromSeconds: 1, toSeconds: 3, startSeconds: 0 }],
      transcript: { words: [], durationSeconds: 2 },
    });
  });

  it('is empty without scenes, and as long as its silent scenes', () => {
    expect(join([])).toEqual({ runs: [], transcript: { words: [], durationSeconds: 0 } });
    expect(join([silence(2), silence(3)])).toEqual({ runs: [], transcript: { words: [], durationSeconds: 5 } });
  });
});

describe('cutBefore', () => {
  const sound = said(5, ['one', 0.5, 1], ['two', 2, 3]);

  it('is the middle of the pause before a word, or an end of the sound', () => {
    expect([-1, 0, 1, 2, 7].map((index) => cutBefore(sound, index))).toEqual([0, 0, 1.5, 5, 5]);
  });

  it('knows a sound without words', () => {
    expect([0, 1].map((index) => cutBefore(said(5), index))).toEqual([0, 5]);
  });
});
