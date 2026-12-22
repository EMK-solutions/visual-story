import { describe, expect, it } from 'vitest';
import * as storyCore from '../index';
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE } from '../fixtures/key-frames';
import { assembleKeyFrames } from '../key-frames/assemble';
import { compareKeyFrames, fixedFrameFaults } from '../key-frames/compare';
import { mergeUpdateAnswer } from '../key-frames/merge';
import { moveCombinationFaults, type HintMove } from '../key-frames/types';
import { fixedInputOf, splitUpdateAnswer, updateNoteFaults, updateRequestFaults } from '../key-frames/update';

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

describe('KEY_FRAMES_UPDATE_FIXTURE', () => {
  const { base, request, answer, changes } = KEY_FRAMES_UPDATE_FIXTURE;

  it('is exported from the package index, on the parcel fixture', () => {
    expect(storyCore.KEY_FRAMES_UPDATE_FIXTURE).toBe(KEY_FRAMES_UPDATE_FIXTURE);
    expect(base).toBe(KEY_FRAMES_FIXTURES.parcel);
  });

  it('passes the update checks: request, fixed input, notApplied and notes', () => {
    const before = assembleKeyFrames(base.answer, base.segments, 'base');
    const split = splitUpdateAnswer(answer, request);
    const after = assembleKeyFrames(split.answer, base.segments, 'update');
    if (before.project === null || before.sheet === null || after.project === null || after.sheet === null) throw new Error('The fixture did not assemble.');
    const baseSide = { project: before.project, sheet: before.sheet };
    const afterSide = { project: after.project, sheet: after.sheet };
    const fixed = fixedInputOf(before.sheet, request);
    expect(updateRequestFaults(before.sheet, request)).toEqual([]);
    expect(fixed).toEqual({ frames: ['p1', 'p2'], approved: ['p1', 'p2'], keyVisuals: ['warehouse'] });
    expect([split.faults, after.faults, fixedFrameFaults(baseSide, afterSide, fixed)]).toEqual([[], [], []]);
    expect(updateNoteFaults(baseSide, compareKeyFrames(baseSide, afterSide), request, split.notApplied)).toEqual([]);
    expect(split.notApplied.map((entry) => entry.note)).toEqual(['N2']);
  });

  it('merges its changes into the base without faults', () => {
    const split = splitUpdateAnswer(changes, request);
    const merged = mergeUpdateAnswer(base.answer, split.answer);
    expect(split.faults).toEqual([]);
    expect(split.notApplied.map((entry) => entry.note)).toEqual(['N2']);
    expect(merged.faults).toEqual([]);
    expect(assembleKeyFrames(merged.answer, base.segments, 'changes').faults).toEqual([]);
  });
});

describe('KEY_FRAMES_BLOCKS_FIXTURE', () => {
  it('assembles with no faults and has a block in each group', () => {
    const { answer, segments } = storyCore.KEY_FRAMES_BLOCKS_FIXTURE;
    const assembled = assembleKeyFrames(answer, segments, 'blocks');
    expect(assembled.faults).toEqual([]);
    expect([...new Set(assembled.sheet?.blocks.map((block) => block.group))]).toEqual(['templates', 'recurring', 'drawings']);
  });
});
