import { DEMO_FRAME, SCHEMA_VERSION, matchVoice, storylineOutline, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { beatLines, beatSegments } from '../beat-lines';

type TestBeat = [id: string, snapshotId: string, ...segments: string[]];

/** Scenes of beats with their segments; the segment ids are `<beat>-1`, `<beat>-2` and so on. */
function storyOf(...scenes: TestBeat[][]): Project {
  const beats = scenes.flat();
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: beats.flatMap(([id, , ...texts]) => texts.map((text, index) => ({ id: `${id}-${index + 1}`, text }))) },
    story: {
      id: 'test',
      elements: [{ id: 'dot', content: { kind: 'shape', shape: 'circle' } }],
      snapshots: [...new Set(beats.map(([, shot]) => shot))].map((id) => ({ id, title: id, states: {} })),
      transitions: beats.slice(1).flatMap(([, to], index) => {
        const from = beats[index][1];
        return from === to ? [] : [{ id: `${from}>${to}`, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 0.5 }];
      }),
      sceneIds: scenes.map((_, index) => `s${index}`),
      scenes: Object.fromEntries(
        scenes.map((scene, index) => [
          `s${index}`,
          {
            id: `s${index}`,
            beats: scene.map(([id, snapshotId, ...texts]) => ({
              id,
              snapshotId,
              speechSegmentId: `${id}-1`,
              ...(texts.length > 1 ? { moreSegmentIds: texts.slice(1).map((_, at) => `${id}-${at + 2}`) } : {}),
            })),
          },
        ]),
      ),
    },
  };
}

/** A beat without words, a picture that stays, and a scene that starts with the picture of the one before. */
const STORY = storyOf([['a', 'A', 'One.'], ['b', 'B', ''], ['c', 'C', 'Two.', 'Three.', 'Four.']], [['d', 'C', 'Kept.', 'Also kept.'], ['e', 'E', 'Five.']]);

describe('beatLines', () => {
  it('gives the line of each beat, its segments joined with a space', () => {
    expect(beatLines(STORY)).toEqual({ a: 'One.', b: '', c: 'Two. Three. Four.', d: 'Kept. Also kept.', e: 'Five.' });
  });
});

describe('beatSegments', () => {
  it('is null when every beat has one segment', () => {
    expect(beatSegments(storyOf([['a', 'A', 'One.'], ['b', 'B', 'Two.']]))).toBeNull();
  });

  it('numbers the segments through the story, without those that are not spoken', () => {
    expect(storylineOutline(STORY).scenes[1]?.beats[0]?.joined).toBe(true);
    expect(beatSegments(STORY)).toEqual({
      a: [{ number: 1, text: 'One.' }],
      b: [],
      c: [{ number: 2, text: 'Two.' }, { number: 3, text: 'Three.' }, { number: 4, text: 'Four.' }],
      d: [{ number: null, text: 'Kept.' }, { number: null, text: 'Also kept.' }],
      e: [{ number: 5, text: 'Five.' }],
    });
  });

  it('has the numbers of the voice report', () => {
    const words = ['One.', 'Two.', 'Three.', 'Four.', 'Five.'].map((text, index) => ({ text, startSeconds: index, endSeconds: index + 0.5 }));
    const report = matchVoice(STORY, { words, durationSeconds: 5 })?.lines.map(({ beatId, number, text }) => ({ beatId, number, text }));
    const numbered = Object.entries(beatSegments(STORY) ?? {}).flatMap(([beatId, segments]) => segments.filter(({ number }) => number !== null).map((segment) => ({ beatId, ...segment })));
    expect(numbered).toEqual(report);
  });
});
