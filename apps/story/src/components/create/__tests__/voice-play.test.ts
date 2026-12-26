import { describe, expect, it } from 'vitest';
import { sceneRange, type SceneScope } from '../../scene-range';
import { reviewOutline, stopIndexAt, stopsOfOutline, type ReviewStop } from '../review-time';
import { voicePlay, type VoicePlay } from '../voice-play';
import { VOICED_PARCEL, withShortHold } from './voiced-parcel';

const OUTLINE = reviewOutline(VOICED_PARCEL);
const STOPS = stopsOfOutline(OUTLINE) as Required<ReviewStop>[];
const [p1, p2, p3, p4] = STOPS as [Required<ReviewStop>, Required<ReviewStop>, Required<ReviewStop>, Required<ReviewStop>];
const END = OUTLINE.durationSeconds;

interface Case {
  isPlayAll?: boolean;
  scope?: SceneScope;
  sceneId?: string;
}

/** What *Play* does at a moment. */
function playAt(timeSeconds: number, { isPlayAll = true, scope = 'all', sceneId = p1.sceneId }: Case = {}): VoicePlay {
  return voicePlay({ stops: STOPS, index: stopIndexAt(STOPS, timeSeconds), timeSeconds, range: sceneRange(OUTLINE, sceneId, scope), isPlayAll });
}
const play = (fromSeconds: number, toSeconds: number): VoicePlay => ({ kind: 'play', fromSeconds, toSeconds });

describe('voicePlay with Play all on', () => {
  it.each([
    ['first', p1],
    ['middle', p2],
    ['last', p4],
  ])('plays from the first word of the %s frame it rests on to the end', (_, stop) => {
    expect(playAt(stop.stillSeconds)).toEqual(play(stop.enterSeconds, END));
  });

  it('goes on from a pause inside a line, in a hold and before the picture stands', () => {
    expect(playAt(p2.startSeconds + 1)).toEqual(play(p2.startSeconds + 1, END));
    expect(playAt(p2.enterSeconds + 0.1)).toEqual(play(p2.enterSeconds + 0.1, END));
  });

  it('starts again at the end', () => {
    expect(playAt(END)).toEqual(play(0, END));
  });

  it('plays only the scene covered, and all of it from outside or from its end', () => {
    const scene: Case = { scope: 'scene', sceneId: p1.sceneId };
    expect(playAt(p2.stillSeconds, scene)).toEqual(play(p2.enterSeconds, p2.restSeconds));
    expect(playAt(p2.restSeconds, scene)).toEqual(play(0, p2.restSeconds));
    expect(playAt(p3.stillSeconds, scene)).toEqual(play(0, p2.restSeconds));
    const next: Case = { scope: 'scene', sceneId: p3.sceneId };
    expect(playAt(p3.stillSeconds, next)).toEqual(play(p3.enterSeconds, END));
    expect(playAt(p1.stillSeconds, next)).toEqual(play(p3.enterSeconds, END));
    expect(playAt(p1.startSeconds + 1, next)).toEqual(play(p3.enterSeconds, END));
  });
});

describe('voicePlay with Play all off', () => {
  const off: Case = { isPlayAll: false };

  it.each([
    ['first', p1],
    ['middle', p3],
    ['last', p4],
  ])('says the words of the %s frame it rests on', (_, stop) => {
    expect(playAt(stop.stillSeconds, off)).toEqual(play(stop.enterSeconds, stop.restSeconds));
  });

  it('says the rest of a line after a pause inside it', () => {
    expect(playAt(p2.startSeconds + 1, off)).toEqual(play(p2.startSeconds + 1, p2.restSeconds));
  });

  it('says the words of the next frame when those of this one are said', () => {
    expect(playAt(p1.restSeconds, off)).toEqual(play(p1.restSeconds, p2.restSeconds));
    expect(playAt(p2.restSeconds, off)).toEqual(play(p2.restSeconds, p3.restSeconds));
  });

  it('goes back to the first frame after the last one', () => {
    expect(playAt(END, off)).toEqual({ kind: 'rest', index: 0 });
  });

  it('stays in the scene covered', () => {
    expect(playAt(p2.restSeconds, { ...off, scope: 'scene', sceneId: p1.sceneId })).toEqual({ kind: 'rest', index: 0 });
    expect(playAt(END, { ...off, scope: 'scene', sceneId: p3.sceneId })).toEqual({ kind: 'rest', index: 2 });
  });
});

describe('voicePlay in a hold of 0.05 s', () => {
  const outline = reviewOutline(withShortHold(VOICED_PARCEL));
  const stops = stopsOfOutline(outline) as Required<ReviewStop>[];
  const [first, short, next] = stops as [Required<ReviewStop>, Required<ReviewStop>, Required<ReviewStop>];
  const playShort = (isSaid: boolean, { isPlayAll = false, scope = 'all' }: Case = {}): VoicePlay =>
    voicePlay({ stops, index: 1, timeSeconds: short.restSeconds, range: sceneRange(outline, short.sceneId, scope), isPlayAll, isSaid });

  it('says the frame on its still, and goes on once its words are said', () => {
    expect(short.endSeconds - short.startSeconds).toBeCloseTo(0.05, 6);
    expect(short.restSeconds).toBeCloseTo(short.stillSeconds, 6);
    expect(playShort(false)).toEqual(play(short.enterSeconds, short.restSeconds));
    expect(playShort(true)).toEqual(play(short.restSeconds, next.restSeconds));
    expect(playShort(true, { isPlayAll: true })).toEqual(play(short.restSeconds, outline.durationSeconds));
  });

  it('starts the scene again when it is the last frame of it', () => {
    expect(playShort(true, { scope: 'scene' })).toEqual({ kind: 'rest', index: 0 });
    expect(playShort(true, { scope: 'scene', isPlayAll: true })).toEqual(play(first.enterSeconds, short.restSeconds));
  });
});
