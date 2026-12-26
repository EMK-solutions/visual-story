import { describe, expect, it } from 'vitest';
import { parseProject } from '../load';
import type { Staging } from '../staging/types';
import { DEMO_FRAME, SCHEMA_VERSION, VERTICAL_FRAME, type Camera, type Frame } from '../types';
import { validateProject } from '../validate';

/** A project document with one picture, whose staging and camera are written as given. */
const document = (frame: Frame, staging?: unknown, camera?: Camera): unknown => ({
  schemaVersion: SCHEMA_VERSION,
  frame,
  speech: { segments: [{ id: 's1', text: 'One.', durationSeconds: 2 }] },
  story: {
    id: 'staged',
    elements: [{ id: 'title', content: { kind: 'text', text: 'One' } }],
    snapshots: [
      {
        id: 'p2',
        title: 'Two',
        states: { title: { x: 0, y: 0, width: 400, height: 100, opacity: 1 } },
        ...(camera ? { camera } : {}),
        ...(staging === undefined ? {} : { staging }),
      },
    ],
    sceneIds: ['main'],
    scenes: { main: { id: 'main', beats: [{ id: 'b1', snapshotId: 'p2', speechSegmentId: 's1' }] } },
    transitions: [],
  },
});

const issuesOf = (value: unknown): string[] => {
  const result = validateProject(value);
  return result.ok ? [] : result.issues;
};

describe('the staging of a stored snapshot', () => {
  it.each<[Staging, Frame]>([
    [{ kind: 'content' }, DEMO_FRAME],
    [{ kind: 'speaker' }, DEMO_FRAME],
    [{ kind: 'speaker' }, VERTICAL_FRAME],
    [{ kind: 'beside', side: 'left' }, DEMO_FRAME],
    [{ kind: 'beside', side: 'right', share: 70 }, DEMO_FRAME],
    [{ kind: 'stacked', speaker: 'top' }, VERTICAL_FRAME],
    [{ kind: 'stacked', speaker: 'bottom', share: 60 }, VERTICAL_FRAME],
    [{ kind: 'over', corner: 'bottom-left' }, DEMO_FRAME],
    [{ kind: 'over', corner: 'bottom-right' }, VERTICAL_FRAME],
  ])('is kept: %j', (staging, frame) => {
    expect(parseProject(document(frame, staging)).story.snapshots[0]?.staging).toEqual(staging);
  });

  it.each<[string, unknown]>([
    ['an unknown kind', { kind: 'corner' }],
    ['no kind', { side: 'left' }],
    ['a share that does not exist', { kind: 'beside', side: 'left', share: 50 }],
    ['a field of another kind', { kind: 'over', corner: 'bottom-left', side: 'left' }],
    ['no side', { kind: 'beside' }],
  ])('gives one issue for %s', (_name, staging) => {
    const issues = issuesOf(document(DEMO_FRAME, staging));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain('story.snapshots.0.staging');
  });

  it('gives one issue when it does not fit the shape of the story', () => {
    expect(issuesOf(document(VERTICAL_FRAME, { kind: 'beside', side: 'left' }))).toEqual(['snapshot "p2": staging "beside" is for 16:9 stories']);
    expect(issuesOf(document(DEMO_FRAME, { kind: 'stacked', speaker: 'top' }))).toEqual(['snapshot "p2": staging "stacked" is for 9:16 stories']);
  });

  it('gives one issue for a camera on a picture that the speaker fills', () => {
    const camera: Camera = { x: 0, y: 0, width: 960, height: 540 };
    expect(issuesOf(document(DEMO_FRAME, { kind: 'speaker' }, camera))).toEqual(['snapshot "p2": a "speaker" picture has no camera']);
    expect(issuesOf(document(DEMO_FRAME, { kind: 'over', corner: 'bottom-left' }, camera))).toEqual([]);
  });

  it('is not added to a project without one', () => {
    const value = document(DEMO_FRAME);
    expect(parseProject(value)).toEqual(value);
    expect('staging' in (parseProject(value).story.snapshots[0] ?? {})).toBe(false);
  });
});
