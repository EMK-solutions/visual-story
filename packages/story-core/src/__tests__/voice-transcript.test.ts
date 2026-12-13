import { describe, expect, it } from 'vitest';
import { storyLines } from '../voice/lines';
import { transcriptSchema, type Transcript } from '../voice/transcript';
import { DEMO_FRAME, SCHEMA_VERSION, type Beat, type Project } from '../types';

const valid: Transcript = {
  words: [
    { text: 'Payments', startSeconds: 0.2, endSeconds: 0.7 },
    { text: 'first', startSeconds: 0.8, endSeconds: 1.1 },
  ],
  durationSeconds: 1.5,
};

function check(change: (t: Transcript) => Transcript): boolean {
  return transcriptSchema.safeParse(change(JSON.parse(JSON.stringify(valid)) as Transcript)).success;
}

describe('transcriptSchema', () => {
  it('accepts a valid transcript and one without words', () => {
    expect(check((t) => t)).toBe(true);
    expect(check((t) => ({ ...t, words: [] }))).toBe(true);
  });

  it('refuses times that do not fit', () => {
    expect(check((t) => ({ ...t, words: [{ text: 'a', startSeconds: 1, endSeconds: 0.5 }] }))).toBe(false);
    expect(
      check((t) => ({ ...t, words: [{ text: 'a', startSeconds: 1, endSeconds: 1.1 }, { text: 'b', startSeconds: 0.5, endSeconds: 0.6 }] })),
    ).toBe(false);
    expect(
      check((t) => ({ ...t, words: [{ text: 'a', startSeconds: 0, endSeconds: 0.9 }, { text: 'b', startSeconds: 0.8, endSeconds: 1 }] })),
    ).toBe(false);
    expect(check((t) => ({ ...t, durationSeconds: 1 }))).toBe(false);
  });

  it('refuses blank text, NaN and negative numbers', () => {
    expect(check((t) => ({ ...t, words: [{ text: '  ', startSeconds: 0, endSeconds: 1 }] }))).toBe(false);
    expect(check((t) => ({ ...t, words: [{ text: 'a', startSeconds: NaN, endSeconds: 1 }] }))).toBe(false);
    expect(check((t) => ({ ...t, durationSeconds: NaN }))).toBe(false);
    expect(check((t) => ({ ...t, words: [{ text: 'a', startSeconds: -1, endSeconds: 1 }] }))).toBe(false);
  });
});

function projectWith(scenes: Record<string, Beat[]>, order: string[], texts: Record<string, string>): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: Object.entries(texts).map(([id, text]) => ({ id, text, durationSeconds: 1 })) },
    story: {
      id: 'story',
      elements: [{ id: 'card', content: { kind: 'icon', icon: 'star' } }],
      snapshots: [
        { id: 'a', title: 'A', states: { card: { x: 0, y: 0, width: 10, height: 10, opacity: 1 } } },
        { id: 'b', title: 'B', states: { card: { x: 50, y: 0, width: 10, height: 10, opacity: 1 } } },
      ],
      transitions: [
        { id: 'ab', fromSnapshotId: 'a', toSnapshotId: 'b', durationSeconds: 1 },
        { id: 'ba', fromSnapshotId: 'b', toSnapshotId: 'a', durationSeconds: 1 },
      ],
      sceneIds: order,
      scenes: Object.fromEntries(Object.entries(scenes).map(([id, beats]) => [id, { id, beats }])),
    },
  };
}

describe('storyLines', () => {
  it('follows the order of sceneIds, not of the scenes object', () => {
    const project = projectWith(
      { second: [{ id: 'b2', snapshotId: 'b', speechSegmentId: 's2' }], first: [{ id: 'b1', snapshotId: 'a', speechSegmentId: 's1' }] },
      ['first', 'second'],
      { s1: 'One.', s2: 'Two.' },
    );
    expect(storyLines(project)).toEqual([
      { beatId: 'b1', text: 'One.' },
      { beatId: 'b2', text: 'Two.' },
    ]);
  });

  it('gives one line for a scene join', () => {
    const project = projectWith(
      {
        one: [{ id: 'b1', snapshotId: 'a', speechSegmentId: 's1' }],
        two: [{ id: 'b2', snapshotId: 'a', speechSegmentId: 's1' }],
      },
      ['one', 'two'],
      { s1: 'Same.' },
    );
    expect(storyLines(project)).toEqual([{ beatId: 'b1', text: 'Same.' }]);
  });

  it('keeps a beat without words, and gives a line per beat for a shared segment', () => {
    const project = projectWith(
      {
        one: [
          { id: 'b1', snapshotId: 'a', speechSegmentId: 's0' },
          { id: 'b2', snapshotId: 'b', speechSegmentId: 's1' },
          { id: 'b3', snapshotId: 'a', speechSegmentId: 's1' },
        ],
      },
      ['one'],
      { s0: '', s1: 'Shared.' },
    );
    expect(storyLines(project)).toEqual([
      { beatId: 'b1', text: '' },
      { beatId: 'b2', text: 'Shared.' },
      { beatId: 'b3', text: 'Shared.' },
    ]);
  });
});
