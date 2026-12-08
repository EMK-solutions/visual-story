import { describe, expect, it } from 'vitest';
import { nextStop, previousStop, stopTime, storylineOutline } from '../outline';
import { estimateSpeechSeconds } from '../speech';
import { projectDuration } from '../timeline';
import { DEMO_FRAME, SCHEMA_VERSION, type ElementState, type Project } from '../types';

const at = (x: number): Record<string, ElementState> => ({ dot: { x, y: 0, width: 10, height: 10, opacity: 1 } });

/** Overview → detail (interim on the way) → overview again, then a join into the second scene. */
function storyline(): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: {
      segments: [
        { id: 's-over', text: '', durationSeconds: 2 },
        { id: 's-mid', text: '', durationSeconds: 1 },
        { id: 's-detail', text: '', durationSeconds: 2 },
        { id: 's-back', text: '', durationSeconds: 2 },
        { id: 's-join', text: '', durationSeconds: 5 },
        { id: 's-end', text: 'one two three four five six seven eight nine ten' },
      ],
    },
    story: {
      id: 'outline',
      elements: [{ id: 'dot', content: { kind: 'shape', shape: 'circle' } }],
      snapshots: [
        { id: 'over', title: 'Overview', states: at(0) },
        { id: 'mid', title: 'On the way', kind: 'interim', states: at(50) },
        { id: 'detail', title: 'Detail', states: at(100) },
        { id: 'end', title: 'End', states: at(200) },
      ],
      sceneIds: ['one', 'two'],
      scenes: {
        one: {
          id: 'one',
          title: 'Look closer',
          beats: [
            { id: 'b-over', snapshotId: 'over', speechSegmentId: 's-over' },
            { id: 'b-mid', snapshotId: 'mid', speechSegmentId: 's-mid' },
            { id: 'b-detail', snapshotId: 'detail', speechSegmentId: 's-detail' },
            { id: 'b-back', snapshotId: 'over', speechSegmentId: 's-back' },
          ],
        },
        two: {
          id: 'two',
          beats: [
            { id: 'b-join', snapshotId: 'over', speechSegmentId: 's-join' },
            { id: 'b-end', snapshotId: 'end', speechSegmentId: 's-end' },
          ],
        },
      },
      transitions: [
        { id: 't1', fromSnapshotId: 'over', toSnapshotId: 'mid', durationSeconds: 1 },
        { id: 't2', fromSnapshotId: 'mid', toSnapshotId: 'detail', durationSeconds: 1 },
        { id: 't3', fromSnapshotId: 'detail', toSnapshotId: 'over', durationSeconds: 1 },
        { id: 't4', fromSnapshotId: 'over', toSnapshotId: 'end', durationSeconds: 1 },
      ],
    },
  };
}

describe('estimateSpeechSeconds', () => {
  it('reads at 150 words a minute with a floor', () => {
    expect(estimateSpeechSeconds('one two three four five six seven eight nine ten')).toBe(4);
    expect(estimateSpeechSeconds('')).toBe(1.5);
    expect(estimateSpeechSeconds('a b c', { wordsPerMinute: 60, minSeconds: 0 })).toBe(3);
  });

  it('fills a hold when the segment has no duration', () => {
    // holds 2 + 1 + 2 + 2 + 4 (estimated) and four 1 s moves
    expect(projectDuration(storyline())).toBe(15);
  });
});

describe('storylineOutline', () => {
  const outline = storylineOutline(storyline());

  it('lists scenes with titles and their time span', () => {
    expect(outline.scenes.map((scene) => [scene.title, scene.startSeconds, scene.endSeconds])).toEqual([
      ['Look closer', 0, 10],
      ['Scene 2', 10, 15],
    ]);
  });

  it('stops on key snapshots, repeats a return and collapses a join', () => {
    expect(outline.stops.map((stop) => stop.beatId)).toEqual(['b-over', 'b-detail', 'b-back', 'b-end']);
    const join = outline.scenes[1]?.beats[0];
    expect(join).toMatchObject({ joined: true, isStop: false, startSeconds: 8, kind: 'key' });
    expect(outline.scenes[0]?.beats[1]).toMatchObject({ kind: 'interim', isStop: false });
  });

  it('steps forward and back between stops', () => {
    const first = outline.stops[0];
    if (!first) throw new Error('no stops');
    expect(nextStop(outline, stopTime(first))?.beatId).toBe('b-detail');
    expect(nextStop(outline, 3.5)?.beatId).toBe('b-detail');
    expect(previousStop(outline, 9)?.beatId).toBe('b-detail');
    expect(previousStop(outline, 0)?.beatId).toBe('b-over');
    expect(nextStop(outline, 14)).toBeNull();
  });
});
