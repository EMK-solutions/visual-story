import { KEY_FRAMES_FIXTURES, assembleKeyFrames } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { attemptLines, createOutcome, formatElapsed, sceneLabel } from '../create-outcome';
import type { CreateResponse } from '../studio-api';
import { storedDoc } from './fake-api';
import { parcelDoc, PARCEL_APPROVALS, PARCEL_V1, SCENES_PROJECT, scenesVersion } from './parcel-versions';

const { parcel } = KEY_FRAMES_FIXTURES;
const project = (): unknown => JSON.parse(JSON.stringify(assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project));
const attempt = (faults: string[], seconds = 10) => ({ seconds, answerChars: 100, faults });

function response(over: Partial<CreateResponse> = {}): CreateResponse {
  const doc = storedDoc();
  return {
    ok: true,
    done: true,
    mode: 'key-frames',
    notApplied: [],
    attempts: [attempt(['a', 'b'], 12), attempt([], 10)],
    project: project(),
    projectAttempt: 2,
    model: 'gpt-6.2-sol',
    costUsd: 0.04,
    seconds: 22,
    saved: { doc, version: doc.versions[0] as NonNullable<(typeof doc.versions)[0]> },
    ...over,
  };
}

describe('createOutcome', () => {
  it('gives the notes and reasons of an update that changed nothing and said why for every note', () => {
    const unapplied = [{ noteId: 'n-v1-frame-x', partly: false, reason: 'A truck does not fit.' }];
    const outcome = createOutcome(response({ mode: 'update', saved: null, project: null, projectAttempt: null, attempts: [attempt([])], notApplied: unapplied }));
    expect(outcome.unapplied).toEqual(unapplied);
    expect(outcome.problem).toBe('No version was made: the model changed nothing and said why for each note.');
    expect(createOutcome(response({ mode: 'update', notApplied: unapplied })).unapplied).toEqual([]);
    expect(attemptLines(outcome)).toEqual(['Answer 1: changed nothing and said why for each note (10 s)']);
  });

  it('reads the answers, the scenes with their key frames and the kept version', () => {
    const outcome = createOutcome(response());
    expect(outcome.attempts).toEqual([
      { number: 1, faults: 2, seconds: 12 },
      { number: 2, faults: 0, seconds: 10 },
    ]);
    expect(outcome.scenes).toEqual([
      { number: 1, title: 'In the warehouse', frames: 2 },
      { number: 2, title: 'On the road', frames: 2 },
    ]);
    expect(outcome.versionId).toBe('v1');
    expect(outcome.faultsLeft).toEqual({ shown: [], count: 0 });
    expect(outcome.problem).toBeNull();
    expect(attemptLines(outcome)).toEqual(['Answer 1: 2 faults, asked again (12 s)', 'Answer 2: passes the checks (10 s)']);
  });

  it('shows the first three of the faults left in a kept round', () => {
    const faults = ['f1', 'f2', 'f3', 'f4', 'f5'];
    const outcome = createOutcome(response({ attempts: [attempt(faults)], projectAttempt: 1 }));
    expect(outcome.faultsLeft).toEqual({ shown: ['f1', 'f2', 'f3'], count: 5 });
    expect(attemptLines(outcome)).toEqual(['Answer 1: 5 faults (10 s)']);
  });

  it('says why nothing was kept, from the last answer', () => {
    const outcome = createOutcome(
      response({ attempts: [attempt(['x']), attempt(['y']), attempt(['f1', 'f2', 'f3', 'f4'], 11)], project: null, projectAttempt: null, saved: null, ok: false, done: false }),
    );
    expect(outcome.problem).toBe('No answer passed the checks in 3 answers:\nf1\nf2\nf3');
    expect(outcome.scenes).toEqual([]);
    expect(attemptLines(outcome).at(-1)).toBe('Answer 3: 4 faults (11 s)');
  });

  it('counts one answer in the singular', () => {
    const outcome = createOutcome(response({ attempts: [attempt(['f1'])], project: null, projectAttempt: null, saved: null }));
    expect(outcome.problem).toBe('No answer passed the checks in 1 answer:\nf1');
    expect(attemptLines(outcome)).toEqual(['Answer 1: 1 fault (10 s)']);
  });

  it('says a built project was not kept', () => {
    expect(createOutcome(response({ saved: null })).problem).toBe('The storyboard was made but not kept.');
  });

  it('has no scenes for a project that does not validate', () => {
    expect(createOutcome(response({ project: { nope: true } })).scenes).toEqual([]);
  });

  it('counts the notes an update did not carry out; a create has none', () => {
    const notApplied = [
      { noteId: 'n-v1-story', partly: false, reason: 'No room.' },
      { noteId: 'n-v1-frame-1', partly: true, reason: 'Half.' },
    ];
    const outcome = createOutcome(response({ mode: 'update', basedOn: 'v1', notApplied }));
    expect(outcome.notApplied).toBe(2);
    expect(outcome.mode).toBe('update');
    expect(createOutcome(response()).notApplied).toBe(0);
  });
});

describe('createOutcome: a run of scenes', () => {
  /** v2 with a new scene on v1, whose p1 and p2 are approved; these approvals were copied. */
  const scenesResponse = (copied: string[]): CreateResponse => {
    const version = scenesVersion();
    const approvals = [...PARCEL_APPROVALS, ...copied.map((frameId) => ({ versionId: 'v2', frameId, at: version.createdAt }))];
    return response({ basedOn: 'v1', project: SCENES_PROJECT, saved: { doc: parcelDoc({ versions: [PARCEL_V1, version], currentVersionId: 'v2', approvals }), version } });
  };

  it('lists only the scene that was made, with its number in the story', () => {
    expect(createOutcome(scenesResponse(['p1', 'p2'])).scenes).toEqual([{ number: 2, title: 'At the sorting hall', frames: 2 }]);
  });

  it('lists all scenes of a storyboard', () => {
    expect(createOutcome(response({ project: SCENES_PROJECT })).scenes).toHaveLength(3);
  });

  it.each([
    [0, ['p1', 'p2']],
    [1, ['p2']],
    [2, []],
  ])('counts %i approvals that were not copied', (count, copied) => {
    expect(createOutcome(scenesResponse(copied)).approvalsLeft).toBe(count);
  });

  it('counts no approval of a key frame that was made again, and none when nothing was saved', () => {
    const made = scenesResponse([]);
    const version = scenesVersion({ kept: { scenes: ['delivery'], frames: ['p3', 'p4'] } });
    expect(createOutcome({ ...made, saved: made.saved && { ...made.saved, version } }).approvalsLeft).toBe(0);
    expect(createOutcome({ ...made, saved: null }).approvalsLeft).toBe(0);
    expect(createOutcome(response()).approvalsLeft).toBe(0);
  });
});

describe('formatElapsed', () => {
  it('writes minutes and seconds', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(75)).toBe('1:15');
    expect(formatElapsed(600)).toBe('10:00');
  });
});

describe('sceneLabel', () => {
  it('names a scene by number and title, or by number alone when it has no title', () => {
    expect(sceneLabel(2, 'On the road')).toBe('Scene 2 · On the road');
    expect(sceneLabel(2, '')).toBe('Scene 2');
    expect(sceneLabel(3, '   ')).toBe('Scene 3');
  });
});
