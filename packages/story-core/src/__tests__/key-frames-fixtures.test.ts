import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES } from '../fixtures/key-frames';
import { moveCombinationFaults, type HintMove } from '../key-frames/types';

type Json = Record<string, unknown>;

const snapshotsOf = (answer: Json): Json[] => answer.snapshots as Json[];
const hintMoves = (answer: Json): HintMove[][] =>
  snapshotsOf(answer)
    .slice(1)
    .map((snapshot) => (snapshot.hint as { moves: HintMove[] }).moves);
/** The segment numbers each scene of the answer speaks: first and last. */
const sceneRanges = (answer: Json, ids: readonly string[]): Array<{ first: number; last: number }> =>
  (answer.scenes as Json[]).map((scene) => {
    const numbers = (scene.beats as Json[]).map((beat) => ids.indexOf(beat.speechSegmentId as string) + 1);
    return { first: Math.min(...numbers), last: Math.max(...numbers) };
  });

describe('KEY_FRAMES_FIXTURES', () => {
  it('holds parcel and shops', () => {
    expect(Object.keys(KEY_FRAMES_FIXTURES)).toEqual(['parcel', 'shops']);
  });

  it.each(Object.entries(KEY_FRAMES_FIXTURES))('%s: segments s1 to sn, the author scenes match the answer scenes', (_name, fixture) => {
    const ids = fixture.segments.map((segment) => segment.id);
    expect(ids).toEqual(ids.map((_id, index) => `s${index + 1}`));
    expect(fixture.scenes.map(({ first, last }) => ({ first, last }))).toEqual(sceneRanges(fixture.answer, ids));
  });

  it('writes the hints of the design, at least one of two words in each fixture', () => {
    expect(hintMoves(KEY_FRAMES_FIXTURES.parcel.answer)).toEqual([['build'], ['move', 'replace'], ['move', 'count']]);
    expect(hintMoves(KEY_FRAMES_FIXTURES.shops.answer)).toEqual([['zoom-in', 'build'], ['pan'], ['zoom-out', 'fade']]);
    for (const fixture of Object.values(KEY_FRAMES_FIXTURES)) {
      expect(hintMoves(fixture.answer).some((moves) => moves.length >= 2)).toBe(true);
    }
  });

  it('writes hints whose words go together', () => {
    for (const fixture of Object.values(KEY_FRAMES_FIXTURES)) {
      for (const moves of hintMoves(fixture.answer)) expect(moveCombinationFaults('x', moves)).toEqual([]);
    }
  });
});
