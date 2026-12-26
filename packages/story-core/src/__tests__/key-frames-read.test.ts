import { describe, expect, it } from 'vitest';
import { FALLBACK_MOVES, hintTransitions, moveCombinationFaults, movePlay, readKeyFramesAnswer, type HintMove } from '../index';

type Json = Record<string, unknown>;

/** Two scenes, three frames, hints on frames 2 and 3, two key visuals. */
function goodAnswer(): Json {
  return {
    title: 'Parcel',
    keyVisuals: [
      { id: 'parcel', name: '  The parcel ', role: 'What the customer waits for', elementId: 'parcel' },
      { id: 'house', name: 'The house', role: 'Where it arrives', elementId: 'house' },
    ],
    elements: [
      { id: 'parcel', type: 'icon' },
      { id: 'house', type: 'icon' },
      { id: 'login', type: 'card', children: [{ id: 'login--icon' }] },
    ],
    snapshots: [
      { id: 'p1', title: 'One', states: {} },
      { id: 'p2', title: 'Two', states: {}, hint: { moves: ['move'], text: 'The parcel moves on.', keeps: ['parcel'] } },
      { id: 'p3', title: 'Three', kind: 'key', states: {}, hint: { moves: ['move', 'count'], text: 'The parcel arrives.' } },
    ],
    scenes: [
      { id: 'a', title: 'A', beats: [{ id: 'b1', snapshotId: 'p1', segmentId: 's1' }] },
      {
        id: 'b',
        title: 'B',
        beats: [
          { id: 'b2', snapshotId: 'p2', segmentId: 's2' },
          { id: 'b3', snapshotId: 'p3', segmentId: 's3' },
        ],
      },
    ],
  };
}

const snapshotsOf = (answer: Json): Json[] => answer.snapshots as Json[];
const withHint = (hint: unknown, frame = 1): Json => {
  const answer = goodAnswer();
  const snapshot = snapshotsOf(answer)[frame];
  if (hint === undefined) delete snapshot.hint;
  else snapshot.hint = hint;
  return answer;
};
const faultsOf = (answer: unknown): string[] => readKeyFramesAnswer(answer).faults;
const FALLBACK_PLAY = { durationSeconds: 1.2, ease: 'settle' };

describe('readKeyFramesAnswer: a good answer', () => {
  it('reads it without faults and never changes it', () => {
    const answer = goodAnswer();
    const before = JSON.parse(JSON.stringify(answer)) as Json;
    const read = readKeyFramesAnswer(answer);
    expect(read.faults).toEqual([]);
    expect(read.canAssemble).toBe(true);
    expect(read.frameIds).toEqual(['p1', 'p2', 'p3']);
    expect(read.hints).toEqual({
      p2: { moves: ['move'], text: 'The parcel moves on.', keeps: ['parcel'] },
      p3: { moves: ['move', 'count'], text: 'The parcel arrives.', keeps: [] },
    });
    expect(read.keyVisuals).toEqual([
      { id: 'parcel', name: 'The parcel', role: 'What the customer waits for', elementId: 'parcel' },
      { id: 'house', name: 'The house', role: 'Where it arrives', elementId: 'house' },
    ]);
    expect(answer).toEqual(before);
  });

  it('gives the answer as spec v3 with transitions made from the hints', () => {
    const v3 = readKeyFramesAnswer(goodAnswer()).v3 as Json;
    expect(v3).not.toHaveProperty('keyVisuals');
    expect(snapshotsOf(v3).some((snapshot) => 'hint' in snapshot)).toBe(false);
    expect(v3.transitions).toEqual([
      { id: 'kf-p2', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1.2, ease: 'settle', path: 'straight' },
      { id: 'kf-p3', fromSnapshotId: 'p2', toSnapshotId: 'p3', durationSeconds: 1.6, ease: 'settle', path: 'straight' },
    ]);
  });

  it('drops a hint on the first frame without a fault', () => {
    const answer = withHint({ moves: ['cut'], text: 'Nothing before it.' }, 0);
    const read = readKeyFramesAnswer(answer);
    expect(read.faults).toEqual([]);
    expect(read.hints).not.toHaveProperty('p1');
    expect(snapshotsOf(read.v3 as Json)[0]).not.toHaveProperty('hint');
  });
});

describe('readKeyFramesAnswer: the shape', () => {
  it.each([null, [], 'text'])('refuses %j as not one object', (answer) => {
    const read = readKeyFramesAnswer(answer);
    expect(read.faults).toEqual(['The answer is not one JSON object.']);
    expect(read.v3).toBeNull();
    expect(read.canAssemble).toBe(false);
  });

  it('takes no transitions or an empty list', () => {
    expect(faultsOf({ ...goodAnswer(), transitions: [] })).toEqual([]);
    expect(faultsOf(goodAnswer())).toEqual([]);
  });

  it.each([[[{ id: 't' }]], [{}]])('stops on transitions %j', (transitions) => {
    const read = readKeyFramesAnswer({ ...goodAnswer(), transitions });
    expect(read.faults).toEqual(['Leave out "transitions": in a storyboard code makes the moves from the hints.']);
    expect(read.canAssemble).toBe(false);
    expect(read.v3).not.toBeNull();
  });
});

describe('readKeyFramesAnswer: the snapshots', () => {
  it.each<[string, (snapshot: Json) => void, string]>([
    ['without id', (snapshot) => delete snapshot.id, 'Snapshot 3 has no "id".'],
    ['interim', (snapshot) => (snapshot.kind = 'interim'), 'Snapshot "p3" is interim: a storyboard has key frames only.'],
    ['with reveal', (snapshot) => (snapshot.reveal = 'one by one'), 'Key frame "p3": a key frame is still; leave out "reveal" and say "build" in its hint.'],
    ['with build', (snapshot) => (snapshot.build = { steps: [] }), 'Key frame "p3": a key frame is still; leave out "build" and say "build" in its hint.'],
  ])('stops on a snapshot %s', (_name, change, fault) => {
    const answer = goodAnswer();
    change(snapshotsOf(answer)[2]);
    const read = readKeyFramesAnswer(answer);
    expect(read.faults).toContain(fault);
    expect(read.faults[0]).toBe(fault);
    expect(read.canAssemble).toBe(false);
  });
});

describe('readKeyFramesAnswer: the length of ids', () => {
  const long = (length: number): string => 'a'.repeat(length);

  it('stops on a key frame, an element or a scene id of more than 120 characters', () => {
    const answer = goodAnswer();
    snapshotsOf(answer)[0].id = long(121);
    (answer.elements as Json[])[2].id = long(130);
    (answer.scenes as Json[])[0].id = long(200);
    const read = readKeyFramesAnswer(answer);
    expect(read.faults).toContain(`Key frame "${long(40)}…" has an id of 121 characters: an id has at most 120.`);
    expect(read.faults).toContain(`Element "${long(40)}…" has an id of 130 characters: an id has at most 120.`);
    expect(read.faults).toContain(`Scene "${long(40)}…" has an id of 200 characters: an id has at most 120.`);
    expect(read.canAssemble).toBe(false);
  });

  it('takes ids of 120 characters', () => {
    const answer = goodAnswer();
    (answer.elements as Json[])[2].id = long(120);
    expect(faultsOf(answer).filter((fault) => fault.includes('an id has at most'))).toEqual([]);
    expect(readKeyFramesAnswer(answer).canAssemble).toBe(true);
  });
});

describe('readKeyFramesAnswer: the beats', () => {
  const beatsOf = (answer: Json, scene: number): Json[] => ((answer.scenes as Json[])[scene].beats as Json[]);

  it('stops on a frame shown by two beats, without the order fault', () => {
    const answer = goodAnswer();
    beatsOf(answer, 1).push({ id: 'b4', snapshotId: 'p1', segmentId: 's4' });
    const read = readKeyFramesAnswer(answer);
    expect(read.faults).toEqual(['Key frame "p1" is shown by 2 beats: a key frame is shown once; give its beat more segments in "moreSegmentIds".']);
    expect(read.canAssemble).toBe(false);
  });

  it('stops on a frame shown by no beat', () => {
    const answer = goodAnswer();
    beatsOf(answer, 1).pop();
    expect(faultsOf(answer)).toEqual(['Key frame "p3" is shown by no beat: every key frame is shown by one beat.']);
  });

  it('stops on a beat that names no snapshot', () => {
    const answer = goodAnswer();
    beatsOf(answer, 1).push({ id: 'b9', snapshotId: 'p9', segmentId: 's4' });
    const read = readKeyFramesAnswer(answer);
    expect(read.faults).toEqual(['Beat "b9" shows "p9", which is no snapshot.']);
    expect(read.canAssemble).toBe(false);
  });

  it('stops on frames shown in another order than written', () => {
    const answer = goodAnswer();
    beatsOf(answer, 1).reverse();
    const read = readKeyFramesAnswer(answer);
    expect(read.faults).toEqual([
      'The beats show the key frames in another order than they are written (shown: p1, p3, p2). Write the snapshots in the order the beats show them.',
    ]);
    expect(read.canAssemble).toBe(false);
  });
});

describe('readKeyFramesAnswer: the hints', () => {
  it('reports a missing hint, does not stop, and plays the fallback', () => {
    const read = readKeyFramesAnswer(withHint(undefined));
    expect(read.faults).toEqual(['Key frame "p2" has no "hint": say how the story gets into it from "p1": { "moves", "text", "keeps" }.']);
    expect(read.canAssemble).toBe(true);
    expect(hintTransitions(read.frameIds, read.hints)[0]).toMatchObject({ id: 'kf-p2', ...FALLBACK_PLAY });
    expect(movePlay(FALLBACK_MOVES)).toEqual(FALLBACK_PLAY);
  });

  it('counts a hint of null as missing', () => {
    const read = readKeyFramesAnswer(withHint(null));
    expect(read.faults).toEqual(['Key frame "p2" has no "hint": say how the story gets into it from "p1": { "moves", "text", "keeps" }.']);
    expect(read.hints).not.toHaveProperty('p2');
  });

  it('copies the words of a hint', () => {
    const moves = ['move', 'count'];
    const read = readKeyFramesAnswer(withHint({ moves, text: 'The share counts.' }));
    expect(read.hints.p2?.moves).toEqual(moves);
    expect(read.hints.p2?.moves).not.toBe(moves);
  });

  it('reads several words and plays the longest', () => {
    const read = readKeyFramesAnswer(withHint({ moves: ['move', 'count'], text: 'The share counts.' }));
    expect(read.faults).toEqual([]);
    expect(hintTransitions(read.frameIds, read.hints)[0]).toMatchObject({ durationSeconds: 1.6, ease: 'settle' });
    for (const moves of [['zoom-in', 'build'], ['move', 'replace', 'pan']]) {
      expect(faultsOf(withHint({ moves, text: 'It goes on.' }))).toEqual([]);
    }
  });

  it('plays a cut short and linear, and takes the first word in vocabulary order on a tie', () => {
    const read = readKeyFramesAnswer(withHint({ moves: ['cut'], text: 'At once.' }));
    expect(hintTransitions(read.frameIds, read.hints)[0]).toMatchObject({ durationSeconds: 0.3, ease: 'linear' });
    expect(movePlay(['count', 'build'])).toEqual({ durationSeconds: 1.6, ease: 'settle' });
    expect(movePlay(['build', 'count'])).toEqual(movePlay(['build']));
  });

  it.each<[string, unknown, string]>([
    ['the old single field', { move: 'fade', text: 'Fades.' }, 'Key frame "p2": write the words of the hint as a list, "moves": ["…"].'],
    ['move beside moves', { move: 'fade', moves: ['move'], text: 'Moves.' }, 'Key frame "p2": write the words of the hint as a list, "moves": ["…"].'],
    ['moves as a string', { moves: 'move', text: 'Moves.' }, 'Key frame "p2": "moves" holds 1 to 3 of cut, fade, move, build, zoom-in, zoom-out, pan, count, morph, replace.'],
    ['no words', { moves: [], text: 'Moves.' }, 'Key frame "p2": "moves" holds 1 to 3 of cut, fade, move, build, zoom-in, zoom-out, pan, count, morph, replace.'],
    ['four words', { moves: ['move', 'count', 'build', 'pan'], text: 'Moves.' }, 'Key frame "p2": "moves" holds 1 to 3 of cut, fade, move, build, zoom-in, zoom-out, pan, count, morph, replace.'],
    ['an unknown word', { moves: ['slide'], text: 'Moves.' }, 'Key frame "p2": "moves" holds 1 to 3 of cut, fade, move, build, zoom-in, zoom-out, pan, count, morph, replace.'],
    ['a word twice', { moves: ['move', 'move'], text: 'Moves.' }, 'Key frame "p2": "moves" lists "move" twice.'],
  ])('reports %s, leaves the hint out and plays the fallback', (_name, hint, fault) => {
    const read = readKeyFramesAnswer(withHint(hint));
    expect(read.faults).toEqual([fault]);
    expect(read.hints).not.toHaveProperty('p2');
    expect(hintTransitions(read.frameIds, read.hints)[0]).toMatchObject(FALLBACK_PLAY);
  });

  it('reports the combination faults of the words', () => {
    expect(faultsOf(withHint({ moves: ['fade', 'move'], text: 'Fades.' }))).toEqual([
      'Key frame "p2": "fade" goes only with a camera word; for things that carry over, write "move", "replace" or "build".',
    ]);
  });

  it.each<[string, Json, RegExp]>([
    ['a blank text', { moves: ['move'], text: '  ' }, /^Key frame "p2": hint text: /],
    ['a long text', { moves: ['move'], text: 'x'.repeat(241) }, /^Key frame "p2": hint text: /],
    ['keeps as a string', { moves: ['move'], text: 'Moves.', keeps: 'parcel' }, /^Key frame "p2": hint keeps: /],
    ['an id kept twice', { moves: ['move'], text: 'Moves.', keeps: ['a', 'a'] }, /^Key frame "p2": hint keeps: lists an id twice\.$/],
    ['an unknown field', { moves: ['move'], text: 'Moves.', why: 'Because.' }, /^Key frame "p2": hint: .*why/],
  ])('reports %s once, naming the frame', (_name, hint, fault) => {
    const read = readKeyFramesAnswer(withHint(hint));
    expect(read.faults).toHaveLength(1);
    expect(read.faults[0]).toMatch(fault);
    expect(read.hints).not.toHaveProperty('p2');
  });
});

describe('moveCombinationFaults', () => {
  const cut = 'Key frame "p2": "cut" stands alone: the next frame is there at once, so no other word goes with it.';
  const camera = 'Key frame "p2": at most one camera word (zoom-in, zoom-out, pan) in a hint.';
  const fade = 'Key frame "p2": "fade" goes only with a camera word; for things that carry over, write "move", "replace" or "build".';

  it.each<[HintMove[], string[]]>([
    [['cut', 'move'], [cut]],
    [['zoom-in', 'pan'], [camera]],
    [['fade', 'move'], [fade]],
    [['cut', 'zoom-in', 'pan'], [cut, camera]],
    [['fade', 'zoom-out'], []],
    [['move', 'count'], []],
    [['build', 'replace', 'zoom-in'], []],
    [['cut'], []],
    [['fade'], []],
  ])('%j gives %j', (moves, faults) => {
    expect(moveCombinationFaults('p2', moves)).toEqual(faults);
  });
});

describe('readKeyFramesAnswer: the key visuals', () => {
  const withVisuals = (keyVisuals: unknown): Json => ({ ...goodAnswer(), keyVisuals });
  const visual = (id: string, elementId = 'parcel'): Json => ({ id, name: 'A thing', role: 'What it is', elementId });

  it('reports a missing list and one that is no list', () => {
    const fault = 'The answer has no "keyVisuals" list: name the elements that recur across key frames.';
    const answer = goodAnswer();
    delete answer.keyVisuals;
    expect(faultsOf(answer)).toEqual([fault]);
    expect(faultsOf(withVisuals({}))).toEqual([fault]);
    expect(readKeyFramesAnswer(answer).canAssemble).toBe(true);
  });

  it('wants one key visual when there are two frames or more', () => {
    expect(faultsOf(withVisuals([]))).toEqual(['Name at least one key visual: an element that recurs across the key frames.']);
    const one = withVisuals([]);
    one.snapshots = [snapshotsOf(one)[0]];
    one.scenes = [(one.scenes as Json[])[0]];
    expect(faultsOf(one)).toEqual([]);
  });

  it('counts the frames that show something: not those the speaker fills', () => {
    const answer = withVisuals([]);
    const frames = snapshotsOf(answer);
    const staged = (drawn: number): Json => ({ ...answer, snapshots: frames.map((frame, index) => (index < drawn ? frame : { ...frame, staging: { kind: 'speaker' } })) });
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(faultsOf(staged(1))).toEqual([]);
    expect(faultsOf(staged(2))).toEqual(['Name at least one key visual: an element that recurs across the key frames.']);
  });

  it('takes at most 12', () => {
    const answer = withVisuals(Array.from({ length: 13 }, () => visual('x')));
    expect(faultsOf(answer)[0]).toBe('At most 12 key visuals.');
  });

  it.each<[string, unknown[], string | RegExp]>([
    ['a bad id', [visual('Parcel!')], /^Key visual "Parcel!": id: /],
    ['no id', [{ name: 'The parcel', role: 'One order.', elementId: 'parcel' }], /^Key visual 1: id: /],
    ['a blank name', [{ ...visual('parcel'), name: ' ' }], /^Key visual "parcel": name: /],
    ['an id twice', [visual('parcel'), visual('parcel', 'house')], 'Key visual "parcel" is named twice.'],
    ['two on one element', [visual('parcel'), visual('box')], 'Key visuals "parcel" and "box" are one element, "parcel".'],
    [
      'a template child',
      [visual('icon', 'login--icon')],
      'Key visual "icon": "elementId" names "login--icon", which is no element of "elements" (a key visual is a whole element, not a part of one).',
    ],
    ['no element', [visual('ghost', 'ghost')], /^Key visual "ghost": "elementId" names "ghost", which is no element/],
  ])('reports %s without stopping and leaves the entry out', (_name, entries, fault) => {
    const read = readKeyFramesAnswer(withVisuals(entries));
    expect(read.faults).toHaveLength(1);
    expect(read.faults[0]).toMatch(fault);
    expect(read.canAssemble).toBe(true);
    expect(read.keyVisuals.length).toBe(entries.length - 1);
  });
});

describe('readKeyFramesAnswer: the order of faults', () => {
  it('gives shape, snapshots, beats, key visuals, hints', () => {
    const answer = withHint(undefined);
    answer.transitions = {};
    answer.keyVisuals = {};
    snapshotsOf(answer)[2].kind = 'interim';
    ((answer.scenes as Json[])[1].beats as Json[]).push({ id: 'b9', snapshotId: 'p9' });
    expect(faultsOf(answer).map((fault) => fault.slice(0, 18))).toEqual([
      'Leave out "transit',
      'Snapshot "p3" is i',
      'Beat "b9" shows "p',
      'The answer has no ',
      'Key frame "p2" has',
    ]);
  });
});
