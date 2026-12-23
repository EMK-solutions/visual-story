import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE } from '../fixtures/key-frames';
import { KEY_FRAMES_BLOCKS_FIXTURE } from '../fixtures/key-frames-blocks';
import { assembleKeyFrames } from '../key-frames/assemble';
import { buildingBlocks } from '../key-frames/blocks';
import { compareKeyFrames, type KeyFramesSide } from '../key-frames/compare';
import type { FramePartRef, NoteOrigin } from '../key-frames/parts';
import { fixedInputOf, keyFramesChanged, ignoredNotes, keyFramesUpdateRequest, noteOriginFaults, notesToCheck, splitUpdateAnswer, updateNoteFaults, updateRequestFaults, type EarlierNote, type UpdateNote, type UpdateRequest } from '../key-frames/update';

type Json = Record<string, unknown>;

const { parcel } = KEY_FRAMES_FIXTURES;
const { request: FIXTURE_REQUEST, answer: FIXTURE_ANSWER } = KEY_FRAMES_UPDATE_FIXTURE;

function sideOf(answer: unknown): KeyFramesSide {
  const { project, sheet } = assembleKeyFrames(answer, parcel.segments, 'update');
  if (project === null || sheet === null) throw new Error('The answer did not assemble.');
  return { project, sheet };
}

const BASE = sideOf(parcel.answer);
const SHEET = BASE.sheet;
const note = (handle: string, scope: UpdateNote['scope'], target?: string, text = 'Change it.'): UpdateNote => ({ handle, scope, ...(target ? { target } : {}), text });
const requestOf = (notes: UpdateNote[], approved: string[] = []): UpdateRequest => ({ notes, approved });

describe('fixedInputOf', () => {
  it('fixes the approved frames and the key visuals no note names, for the fixture', () => {
    expect(fixedInputOf(SHEET, FIXTURE_REQUEST)).toEqual({ frames: ['p1', 'p2'], approved: ['p1', 'p2'], keyVisuals: ['warehouse'] });
  });

  it('fixes everything when there are no notes', () => {
    expect(fixedInputOf(SHEET, requestOf([]))).toEqual({ frames: ['p1', 'p2', 'p3', 'p4'], approved: [], keyVisuals: ['warehouse', 'parcel'] });
  });

  it('frees every frame but the approved ones for a story note, and no key visual', () => {
    expect(fixedInputOf(SHEET, requestOf([note('N1', 'story')], ['p3']))).toEqual({ frames: ['p3'], approved: ['p3'], keyVisuals: ['warehouse', 'parcel'] });
  });

  it('frees the frames of a noted scene', () => {
    expect(fixedInputOf(SHEET, requestOf([note('N1', 'scene', 'delivery')])).frames).toEqual(['p1', 'p2']);
  });

  it('frees the frames a noted key visual is seen in', () => {
    expect(fixedInputOf(SHEET, requestOf([note('N1', 'key-visual', 'warehouse')])).frames).toEqual(['p3', 'p4']);
  });
});

describe('the layout of a fixed key frame', () => {
  const staged = (staging: Json | undefined): KeyFramesSide => {
    const [first, ...rest] = parcel.answer.snapshots as Json[];
    return sideOf({ ...parcel.answer, snapshots: [staging === undefined ? first : { ...first, staging }, ...rest] });
  };
  const lineOf = (side: KeyFramesSide): string => {
    const request = requestOf([note('N1', 'frame', 'p3')]);
    return keyFramesUpdateRequest(side, request, fixedInputOf(side.sheet, request)).split('\n').find((line) => line.startsWith('- Key frames:')) ?? '';
  };

  it('is named when a picture of the story has a speaker, and only then', () => {
    expect(lineOf(staged({ kind: 'beside', side: 'left' }))).toContain('the same contents and looks, the same layout and camera, the same segments.');
    expect(lineOf(staged(undefined))).toContain('the same contents and looks, the same camera, the same segments.');
  });
});

describe('updateRequestFaults', () => {
  it('has none for the fixture', () => {
    expect(updateRequestFaults(SHEET, FIXTURE_REQUEST)).toEqual([]);
  });

  it('refuses a frame both approved and noted', () => {
    expect(updateRequestFaults(SHEET, requestOf([note('N1', 'frame', 'p1')], ['p1']))).toEqual(['Key frame "p1" is approved and has a note: remove one of the two.']);
  });

  it('names targets and approved frames not in the storyboard', () => {
    const request = requestOf([note('N1', 'frame', 'p9'), note('N2', 'scene', 'nowhere'), note('N3', 'key-visual', 'truck')], ['p7']);
    expect(updateRequestFaults(SHEET, request)).toEqual([
      'A note names key frame "p9", which is not in this storyboard.',
      'A note names scene "nowhere", which is not in this storyboard.',
      'A note names key visual "truck", which is not in this storyboard.',
      'Key frame "p7" is approved but is not in this storyboard.',
    ]);
  });

  it('refuses a request without notes', () => {
    expect(updateRequestFaults(SHEET, requestOf([], ['p1']))).toEqual(['There are no notes to update from.']);
  });
});

const TAKES_OVER_LINE =
  '- A key frame also shows what it takes over from the key frames before it: a header or footer it does not write itself, a pinned element, a changed text. So a change in one key frame can show in a later fixed one. Then send that fixed key frame too, complete, with what keeps it looking the same written in it, such as its own "header" in "contents". Send it too when its hint no longer fits the key frame before it.';

const HOW_TO_AND_ANSWER = [
  'How to carry out the notes:',
  '- A note on a key frame changes that frame; it may add a key frame next to it, or remove it. The segments of a removed key frame go to a key frame next to it that is not fixed. The beats say which key frames are shown and in which order, so send the scene too when you add one. To remove one, put its id in "remove" and send its scene without its beat.',
  '- A note on a scene may change the key frames of that scene that are not fixed. A note on the whole story may change every key frame that is not fixed.',
  '- A note on a key visual changes its element, and so every key frame it is in. An element looks the same in every key frame, so an element seen in a fixed key frame cannot change its look: list such a note in "notApplied" and name the fixed key frame.',
  '- A note on a building block changes that element ("element:<id>"), or that template in "templates" ("template:<name>") and so every copy made from it, and so every key frame they are in. A building block seen in a fixed key frame cannot change its look: list such a note in "notApplied" and name the fixed key frame.',
  '- An entry you send takes the place of the one with the same id, so keep the ids; a new key frame, element or key visual gets a new id.',
  "- The words are the author's: every segment stays, exactly once, in order, in its scene.",
  '- Never make a different change in place of the one asked. When a note, or a part of it, cannot be carried out, leave that part as it is and list the note in "notApplied" with a short reason the author can act on; "partly": true when the rest of the note was carried out.',
  '',
  'Answer with your changes only: one JSON object with the fields of a storyboard, holding just the entries that are new or changed. Everything you leave out stays as it is in the storyboard you are updating. A correction is again all your changes to that storyboard, not only what you corrected, and never the whole JSON, whatever is said above.',
  '{ "elements": [ … ], "snapshots": [ … ], "remove": { "snapshots": [], "elements": [], "keyVisuals": [] }, "notApplied": [{ "note": "N2", "partly": false, "reason": "…" }] }',
  '- "elements", "snapshots", "keyVisuals" and "scenes" are lists of complete entries: send the whole entry even when one field changes, a panel with all its children, a scene with all its beats.',
  '- "templates", "icons" and "palette" are objects: send only the names that are new or changed, each complete. Send "title" only when it changes.',
  '- "remove" lists the ids to take out, such as elements that no key frame shows any more. Leaving an entry out does not take it out. Leave "remove" out when nothing goes.',
  '- "notApplied" is [] when every note was carried out.',
];

describe('keyFramesUpdateRequest', () => {
  it('writes the request of the fixture', () => {
    const text = keyFramesUpdateRequest(BASE, FIXTURE_REQUEST, fixedInputOf(SHEET, FIXTURE_REQUEST));
    expect(text).toBe(
      [
        'Update the storyboard of your answer above. Carry out each note below and change nothing the notes do not ask for.',
        '',
        'Notes of the author:',
        '- N1 · key frame "p3" (2.1 "To the door"): Show a truck instead of the house.',
        '- N2 · key visual "parcel" (The parcel, element "parcel", in key frames 1.2, 2.1, 2.2): Make the parcel green.',
        '',
        'Fixed: these must look exactly as in the storyboard you are updating. Leave them out of your answer, unless a line below says to send one.',
        '- Key frames: p1 (1.1, approved), p2 (1.2, approved). Same id, the same elements in the same places and sizes, the same contents and looks, the same camera, the same segments. Their hints may change when the key frame before them changed.',
        TAKES_OVER_LINE,
        '- Key visuals: warehouse. Same id, name, role and element, and the element looks the same.',
        '- Your own icons ("icons") and the palette ("palette") are shared by every key frame, so an icon or a tone seen in a fixed key frame cannot change.',
        '- Numbers side by side share one width across the story, and a number keeps the decimals it has anywhere: when a number elsewhere changes and a fault names the "width" and "decimals" a number of a fixed key frame had, set those values on it and send that element.',
        '',
        ...HOW_TO_AND_ANSWER,
      ].join('\n'),
    );
  });

  it('names a story and a scene note, says none when nothing is fixed, and puts a note on one line', () => {
    const request = requestOf([note('N1', 'story', undefined, '  Calmer,\n  please. '), note('N2', 'scene', 'delivery', 'Faster.'), note('N3', 'key-visual', 'warehouse'), note('N4', 'key-visual', 'parcel')]);
    const text = keyFramesUpdateRequest(BASE, request, fixedInputOf(SHEET, request));
    expect(text).toContain('- N1 · the whole story: Calmer, please.\n- N2 · scene 2 "On the road" (key frames 2.1, 2.2): Faster.\n');
    expect(text).toContain('Fixed: these must look exactly as in the storyboard you are updating. Leave them out of your answer, unless a line below says to send one.\n- Key frames: none.\n- Key visuals: none.\n- Your own icons');
    expect(text).not.toContain(TAKES_OVER_LINE);
  });

  it('says what a key frame takes over as soon as one key frame is fixed', () => {
    const request = requestOf([note('N1', 'scene', 'delivery'), note('N2', 'frame', 'p2')]);
    const fixed = fixedInputOf(SHEET, request);
    expect(fixed.frames).toEqual(['p1']);
    expect(keyFramesUpdateRequest(BASE, request, fixed).split('\n')).toContain(TAKES_OVER_LINE);
  });

  it('marks only approved frames as approved', () => {
    const request = requestOf([note('N1', 'frame', 'p4')], ['p1']);
    expect(keyFramesUpdateRequest(BASE, request, fixedInputOf(SHEET, request))).toContain('- Key frames: p1 (1.1, approved), p2 (1.2), p3 (2.1). Same id');
  });
});

describe('splitUpdateAnswer', () => {
  it('takes notApplied off without changing the answer', () => {
    const copy = JSON.parse(JSON.stringify(FIXTURE_ANSWER)) as Json;
    const split = splitUpdateAnswer(FIXTURE_ANSWER, FIXTURE_REQUEST);
    expect(FIXTURE_ANSWER).toEqual(copy);
    expect('notApplied' in (split.answer as Json)).toBe(false);
    expect(split.notApplied).toEqual([{ note: 'N2', partly: false, reason: 'The parcel is in the approved key frame 1.2, so its colour stays as it is.' }]);
    expect(split.faults).toEqual([]);
  });

  it('reads partly null as false and a missing field as none', () => {
    expect(splitUpdateAnswer({ ...parcel.answer, notApplied: [{ note: 'N1', partly: null, reason: 'No room.' }] }, FIXTURE_REQUEST).notApplied).toEqual([{ note: 'N1', partly: false, reason: 'No room.' }]);
    expect(splitUpdateAnswer(parcel.answer, FIXTURE_REQUEST)).toEqual({ answer: parcel.answer, notApplied: [], faults: [] });
  });

  it('gives back a value that is no object as it is', () => {
    expect(splitUpdateAnswer('text', FIXTURE_REQUEST)).toEqual({ answer: 'text', notApplied: [], faults: [] });
  });

  it('faults a list that is no list, entries that do not read, unknown and repeated handles', () => {
    const shape = '"notApplied" is a list of { "note": "N1", "partly": false, "reason": "…" }, [] when every note was carried out.';
    expect(splitUpdateAnswer({ ...parcel.answer, notApplied: 'none' }, FIXTURE_REQUEST).faults).toEqual([shape]);
    const entries = [{ note: 'N1' }, { note: 'N1', partly: true }, { note: 'N9', reason: 'x' }, { note: 'N2', reason: 'a' }, { note: 'N2', reason: 'b' }, { note: 'N2', reason: 'c' }];
    const split = splitUpdateAnswer({ ...parcel.answer, notApplied: entries }, FIXTURE_REQUEST);
    expect(split.faults).toEqual([shape, '"notApplied" names "N9", which is no note.', '"notApplied" names "N2" twice.']);
    expect(split.notApplied).toEqual([{ note: 'N2', partly: false, reason: 'a' }]);
  });
});

describe('updateNoteFaults', () => {
  const update = splitUpdateAnswer(FIXTURE_ANSWER, FIXTURE_REQUEST);
  const UPDATED = sideOf(update.answer);

  it('has none for the fixture, whose answer assembles without faults', () => {
    expect(assembleKeyFrames(update.answer, parcel.segments, 'update').faults).toEqual([]);
    expect(updateNoteFaults(BASE, compareKeyFrames(BASE, UPDATED), FIXTURE_REQUEST, update.notApplied)).toEqual([]);
  });

  it('says only that nothing changed when the base comes back with nothing listed', () => {
    expect(updateNoteFaults(BASE, compareKeyFrames(BASE, sideOf(parcel.answer)), FIXTURE_REQUEST, [])).toEqual([
      'Nothing changed. Carry out each note, or list it in "notApplied" with the reason.',
    ]);
  });

  it('names a frame note whose frame came back the same and is not listed', () => {
    const listed = [{ note: 'N2', partly: false, reason: 'Approved.' }];
    expect(updateNoteFaults(BASE, compareKeyFrames(BASE, sideOf(parcel.answer)), FIXTURE_REQUEST, listed)).toEqual([
      'Note N1 on key frame "p3" (2.1) is not carried out: the frame came back the same. Carry it out, or list N1 in "notApplied" with the reason.',
    ]);
  });

  it('names a scene note whose frames all came back the same', () => {
    const request = requestOf([note('N1', 'frame', 'p3'), note('N2', 'scene', 'warehouse')]);
    expect(updateNoteFaults(BASE, compareKeyFrames(BASE, UPDATED), request, [])).toEqual([
      'Note N2 on scene 1 is not carried out: its key frames came back the same. Carry it out, or list N2 in "notApplied" with the reason.',
    ]);
  });

  it('names a key-visual note only when the key visual and its frames came back the same', () => {
    const request = requestOf([note('N1', 'frame', 'p3'), note('N2', 'key-visual', 'warehouse')]);
    expect(updateNoteFaults(BASE, compareKeyFrames(BASE, UPDATED), request, [])).toEqual([
      'Note N2 on key visual "warehouse" is not carried out: it and its key frames came back the same. Carry it out, or list N2 in "notApplied" with the reason.',
    ]);
    const elements = (parcel.answer.elements as Json[]).map((element) => (element.id === 'warehouse' ? { ...element, tone: 'accent' } : element));
    const recoloured = sideOf({ ...parcel.answer, elements });
    expect(updateNoteFaults(BASE, compareKeyFrames(BASE, recoloured), requestOf([note('N1', 'key-visual', 'warehouse')]), [])).toEqual([]);
  });
});

describe('ignoredNotes and keyFramesChanged', () => {
  const update = splitUpdateAnswer(FIXTURE_ANSWER, FIXTURE_REQUEST);
  const UPDATED = sideOf(update.answer);

  it('gives the handles of the notes it faults, in note order', () => {
    const request = requestOf([note('N1', 'frame', 'p3'), note('N2', 'scene', 'warehouse'), note('N3', 'key-visual', 'warehouse')]);
    const ignored = ignoredNotes(BASE, compareKeyFrames(BASE, UPDATED), request, []);
    expect(ignored.handles).toEqual(['N2', 'N3']);
    expect(ignored.faults).toEqual(updateNoteFaults(BASE, compareKeyFrames(BASE, UPDATED), request, []));
  });

  it('names no handle for "nothing changed", and none for a listed note', () => {
    expect(ignoredNotes(BASE, compareKeyFrames(BASE, sideOf(parcel.answer)), FIXTURE_REQUEST, []).handles).toEqual([]);
    expect(ignoredNotes(BASE, compareKeyFrames(BASE, UPDATED), FIXTURE_REQUEST, update.notApplied)).toEqual({ faults: [], handles: [] });
  });

  it('counts a hint that changed as a change that carries out a frame note', () => {
    const snapshots = (parcel.answer.snapshots as Json[]).map((snapshot) => (snapshot.id === 'p3' ? { ...snapshot, hint: { moves: ['cut'], text: 'We cut straight to the door.', keeps: [] } } : snapshot));
    const comparison = compareKeyFrames(BASE, sideOf({ ...parcel.answer, snapshots }));
    expect(keyFramesChanged(comparison)).toBe(true);
    expect(ignoredNotes(BASE, comparison, requestOf([note('N1', 'frame', 'p3', 'Cut straight to the door.')]), [])).toEqual({ faults: [], handles: [] });
  });

  it('tells a changed answer from the base again', () => {
    expect(keyFramesChanged(compareKeyFrames(BASE, UPDATED))).toBe(true);
    expect(keyFramesChanged(compareKeyFrames(BASE, sideOf(parcel.answer)))).toBe(false);
  });
});

describe('notes on a building block', () => {
  const stepsAssembly = assembleKeyFrames(KEY_FRAMES_BLOCKS_FIXTURE.answer, KEY_FRAMES_BLOCKS_FIXTURE.segments, 'steps');
  const STEPS: KeyFramesSide = { project: stepsAssembly.project as KeyFramesSide['project'], sheet: stepsAssembly.sheet as KeyFramesSide['sheet'] };

  it('frees the frames a noted block reaches, and the key visuals of its elements', () => {
    expect(fixedInputOf(SHEET, requestOf([note('N1', 'block', 'element:parcel')]))).toEqual({ frames: ['p1'], approved: [], keyVisuals: ['warehouse'] });
    expect(fixedInputOf(SHEET, requestOf([note('N1', 'block', 'element:parcel')], ['p2']))).toEqual({ frames: ['p1', 'p2'], approved: ['p2'], keyVisuals: ['warehouse'] });
  });

  it('frees only the ring frame for the ring template, and all frames for the step template', () => {
    expect(fixedInputOf(STEPS.sheet, requestOf([note('N1', 'block', 'template:ring')]))).toEqual({ frames: ['k1', 'k3'], approved: [], keyVisuals: ['brief-step'] });
    expect(fixedInputOf(STEPS.sheet, requestOf([note('N1', 'block', 'template:step')]))).toEqual({ frames: [], approved: [], keyVisuals: [] });
  });

  it('also frees the key visual of an element that uses the block\'s own custom icon', () => {
    const project = JSON.parse(JSON.stringify(STEPS.project)) as KeyFramesSide['project'];
    project.story.elements.push({ id: 'star-2', content: { kind: 'icon', icon: 'custom:star', shape: 'circle' } });
    (project.story.snapshots.find((one) => one.id === 'k1') as { states: Record<string, unknown> }).states['star-2'] = { x: 0, y: 0, width: 100, height: 100, opacity: 1 };
    const answer = { ...KEY_FRAMES_BLOCKS_FIXTURE.answer, keyVisuals: [{ id: 'kv-star2', name: 'Second star', role: 'Another star.', elementId: 'star-2' }] };
    const blocks = buildingBlocks(answer, project);
    const sheet = { ...STEPS.sheet, blocks, keyVisuals: [{ id: 'kv-star2', name: 'Second star', role: 'Another star.', elementId: 'star-2', frames: ['k1'] }] };
    expect(fixedInputOf(sheet, requestOf([note('N1', 'block', 'element:star')]))).toEqual({ frames: ['k2'], approved: [], keyVisuals: [] });
  });

  it('refuses a block that is not in the storyboard and accepts one that is', () => {
    expect(updateRequestFaults(SHEET, requestOf([note('N1', 'block', 'element:nope')]))).toEqual(['A note names building block "element:nope", which is not in this storyboard.']);
    expect(updateRequestFaults(SHEET, requestOf([note('N1', 'block', 'element:parcel')]))).toEqual([]);
  });

  it('names the block in the request', () => {
    const template = requestOf([note('N1', 'block', 'template:step')]);
    expect(keyFramesUpdateRequest(STEPS, template, fixedInputOf(STEPS.sheet, template))).toContain(
      '- N1 · building block "template:step" (template "step", copies brief, call, offer; in key frames 1.1, 1.2, 1.3): Change it.',
    );
    const element = requestOf([note('N1', 'block', 'element:parcel')]);
    expect(keyFramesUpdateRequest(BASE, element, fixedInputOf(SHEET, element))).toContain('- N1 · building block "element:parcel" (element "parcel", in key frames 1.2, 2.1, 2.2): Change it.');
  });

  it('faults a block note whose key frames all came back the same, unless one changed or it is listed', () => {
    const retitled = (parcel.answer.snapshots as Json[]).map((snapshot) => (snapshot.id === 'p1' ? { ...snapshot, title: 'The depot' } : snapshot));
    const first = sideOf({ ...parcel.answer, snapshots: retitled });
    const request = requestOf([note('N1', 'frame', 'p1'), note('N2', 'block', 'element:parcel')]);
    const fault = 'Note N2 on building block "element:parcel" is not carried out: its key frames came back the same. Carry it out, or list N2 in "notApplied" with the reason.';
    expect(updateNoteFaults(BASE, compareKeyFrames(BASE, first), request, [])).toEqual([fault]);
    expect(updateNoteFaults(BASE, compareKeyFrames(BASE, first), request, [{ note: 'N2', partly: false, reason: 'Approved.' }])).toEqual([]);
    const update = splitUpdateAnswer(FIXTURE_ANSWER, FIXTURE_REQUEST);
    expect(updateNoteFaults(BASE, compareKeyFrames(BASE, sideOf(update.answer)), requestOf([note('N2', 'block', 'element:parcel')]), [])).toEqual([]);
  });
});

describe('notes with where they were written', () => {
  const { project, sheet } = assembleKeyFrames(KEY_FRAMES_BLOCKS_FIXTURE.answer, KEY_FRAMES_BLOCKS_FIXTURE.segments, 'steps');
  if (project === null || sheet === null) throw new Error('The answer did not assemble.');
  const STEPS: KeyFramesSide = { project, sheet };
  const LABEL: FramePartRef = { kind: 'element', id: 'brief--label' };
  const BRIEF: FramePartRef = { kind: 'element', id: 'brief' };
  const RAIL: FramePartRef = { kind: 'area', id: 'rail' };
  const PART_LINE =
    '- "on …" after a key frame names the part the note is about. Change that part, and the rest of the key frame only as far as the change needs, such as room for a larger part. To change the look of an element in this key frame only, let this key frame pick a variant.';
  const EXAMPLE_LINE = '- "as an example" names where the author wrote the note: it is about everything like it in the key frames the note is on, not about that one alone.';
  const LAST_LINE = HOW_TO_AND_ANSWER[7] as string;
  const written = (scope: 'story' | 'scene' | 'frame', target: string | undefined, on: NoteOrigin, handle = 'N1', text?: string): UpdateNote => ({ ...note(handle, scope, target, text), on });
  const textOf = (base: KeyFramesSide, ...notes: UpdateNote[]): string => keyFramesUpdateRequest(base, requestOf(notes), fixedInputOf(base.sheet, requestOf(notes)));

  it.each<[string, UpdateNote, string]>([
    ['a frame note on a part of a template copy', written('frame', 'k2', { frameId: 'k2', part: LABEL }), 'key frame "k2" (1.2 "The brief"), on part "label" of element "brief" (template "step")'],
    ['a frame note on an area', written('frame', 'k2', { frameId: 'k2', part: RAIL }), 'key frame "k2" (1.2 "The brief"), on area "rail"'],
    ['a frame note without a part', written('frame', 'k2', { frameId: 'k2' }), 'key frame "k2" (1.2 "The brief")'],
    [
      'a scene note with a part',
      written('scene', 'steps', { frameId: 'k2', part: BRIEF }),
      'scene 1 "Three steps" (key frames 1.1, 1.2, 1.3), written on element "brief" (a copy of the template "step") in key frame "k2" (1.2), as an example',
    ],
    ['a story note with a part', written('story', undefined, { frameId: 'k2', part: RAIL }), 'the whole story, written on area "rail" in key frame "k2" (1.2), as an example'],
    ['a scene note without a part', written('scene', 'steps', { frameId: 'k2' }), 'scene 1 "Three steps" (key frames 1.1, 1.2, 1.3), written on key frame "k2" (1.2), as an example'],
    ['a story note without a part', written('story', undefined, { frameId: 'k2' }), 'the whole story, written on key frame "k2" (1.2), as an example'],
  ])('names the place of %s', (_what, one, place) => {
    expect(textOf(STEPS, one).split('\n')).toContain(`- N1 · ${place}: Change it.`);
  });

  it('names a numbered text by the id the model wrote', () => {
    const snapshots = (parcel.answer.snapshots as Json[]).map((snapshot) =>
      snapshot.id === 'p3' ? { ...snapshot, contents: { header: { ids: ['title'] }, ...(snapshot.contents as Json) }, texts: { title: 'At the door' } } : snapshot,
    );
    const base = sideOf({ ...parcel.answer, snapshots });
    const one = written('frame', 'p3', { frameId: 'p3', part: { kind: 'element', id: 'title--text-2' } });
    expect(noteOriginFaults(base, requestOf([one]))).toEqual([]);
    expect(textOf(base, one)).toContain(', on element "title": Change it.');
  });

  it('adds each line on carrying out notes only when a note needs it, at the end of the list', () => {
    const onPart = written('frame', 'k2', { frameId: 'k2', part: LABEL }, 'N2');
    const example = written('scene', 'steps', { frameId: 'k2' });
    const without = textOf(STEPS, written('frame', 'k2', { frameId: 'k2' }));
    expect(without).toContain(`${LAST_LINE}\n\nAnswer with your changes only: one JSON object`);
    expect(textOf(STEPS, onPart)).toContain(`${LAST_LINE}\n${PART_LINE}\n\nAnswer with your changes only: one JSON object`);
    expect(textOf(STEPS, example)).toContain(`${LAST_LINE}\n${EXAMPLE_LINE}\n\nAnswer with your changes only: one JSON object`);
    expect(textOf(STEPS, example, onPart)).toContain(`${LAST_LINE}\n${PART_LINE}\n${EXAMPLE_LINE}\n\nAnswer with your changes only: one JSON object`);
  });

  it('writes the earlier notes between the notes and what is fixed, each with what became of it', () => {
    const earlierOf = (scope: EarlierNote['scope'], target: string | undefined, text: string, over: Partial<EarlierNote> = {}): EarlierNote => ({
      scope,
      ...(target ? { target } : {}),
      text,
      partly: false,
      ...over,
    });
    const gone: FramePartRef = { kind: 'element', id: 'gone' };
    const earlier = [
      earlierOf('frame', 'k2', 'Plain.'),
      earlierOf('scene', 'steps', 'Partly.', { partly: true }),
      earlierOf('frame', 'k2', 'Gone.', { on: { frameId: 'k2', part: gone } }),
      earlierOf('frame', 'k2', 'Both.', { on: { frameId: 'k2', part: gone }, partly: true }),
      earlierOf('frame', 'k2', 'There.', { on: { frameId: 'k2', part: LABEL } }),
      earlierOf('story', undefined, 'Example.', { on: { frameId: 'k2', part: RAIL } }),
      earlierOf('story', undefined, 'Frame gone.', { on: { frameId: 'k9', part: BRIEF } }),
      earlierOf('block', 'template:step', 'Block.'),
      earlierOf('key-visual', 'brief-step', 'Visual.'),
      earlierOf('story', undefined, '  Calmer,\n  please. '),
    ];
    const request = requestOf([note('N1', 'story')]);
    const fixed = fixedInputOf(STEPS.sheet, request);
    const without = keyFramesUpdateRequest(STEPS, request, fixed);
    const text = keyFramesUpdateRequest(STEPS, { ...request, earlier }, fixed);
    const [head, rest] = text.split('\n\nEarlier notes of the author, ');
    const [section, tail] = (rest ?? '').split('\n\nFixed: ');
    expect(`${head}\n\nFixed: ${tail}`).toBe(without);
    const lines = (section ?? '').split('\n');
    expect(lines[0]).toBe(
      'oldest first. They are already carried out in the storyboard you are updating: do nothing new for them, only keep what they asked for in what you change now. A note with a number wins over them, and a later one of them over an earlier one. Never list them in "notApplied".',
    );
    const frame = 'key frame "k2" (1.2 "The brief")';
    expect(lines.slice(1, 8)).toEqual([
      `- ${frame}: Plain.`,
      '- scene 1 "Three steps" (key frames 1.1, 1.2, 1.3); carried out only in part, leave the rest as it is: Partly.',
      `- ${frame}, on element "gone"; that part is no longer there: Gone.`,
      `- ${frame}, on element "gone"; that part is no longer there; carried out only in part, leave the rest as it is: Both.`,
      `- ${frame}, on part "label" of element "brief" (template "step"): There.`,
      '- the whole story, written on area "rail" in key frame "k2" (1.2), as an example: Example.',
      '- the whole story: Frame gone.',
    ]);
    expect(lines[8]).toMatch(/^- building block "template:step" \(template "step", copies [^;]+; in key frames [^)]+\): Block\.$/);
    expect(lines[9]).toMatch(/^- key visual "brief-step" \(The brief step, element "brief", in key frames [^)]+\): Visual\.$/);
    expect(lines.slice(10)).toEqual(['- the whole story: Calmer, please.']);
  });

  it('finds the text of an earlier note though the engine numbers its words differently now', () => {
    const PARCEL_TITLE: FramePartRef = { kind: 'element', id: 'title--text-2' };
    const withHeader = (over: Record<string, Json>, header = 'title'): KeyFramesSide => {
      const snapshots = (parcel.answer.snapshots as Json[]).map((snapshot) => {
        const texts = over[snapshot.id as string];
        return texts === undefined ? snapshot : { ...snapshot, contents: { header: { ids: [header] }, ...(snapshot.contents as Json) }, ...texts };
      });
      const claim = { id: 'claim', content: { kind: 'text', text: 'At the door', style: 'title', align: 'center' } };
      return sideOf({ ...parcel.answer, elements: [...(parcel.answer.elements as Json[]), ...(header === 'claim' ? [claim] : [])], snapshots });
    };
    const titlesIn = (side: KeyFramesSide): string[] =>
      Object.keys(side.project.story.snapshots.find(({ id }) => id === 'p3')?.states ?? {}).filter((id) => /^(title|claim)/.test(id));
    const lineOf = (side: KeyFramesSide): string | undefined => {
      const earlier: EarlierNote[] = [{ scope: 'frame', target: 'p3', on: { frameId: 'p3', part: PARCEL_TITLE }, text: 'Shorter.', partly: false }];
      const request = { ...requestOf([note('N1', 'story')]), earlier };
      return keyFramesUpdateRequest(side, request, fixedInputOf(side.sheet, request)).split('\n').find((line) => line.endsWith(': Shorter.'));
    };
    const own = { texts: { title: 'At the door' } };
    const plain = withHeader({ p3: {} });
    const renumbered = withHeader({ p2: { texts: { title: 'On the shelf' } }, p3: own });
    const gone = withHeader({ p3: {} }, 'claim');
    expect([withHeader({ p3: own }), plain, renumbered, gone].map(titlesIn)).toEqual([['title--text-2'], ['title'], ['title--text-3'], ['claim']]);
    const there = '- key frame "p3" (2.1 "To the door"), on element "title": Shorter.';
    expect([lineOf(plain), lineOf(renumbered)]).toEqual([there, there]);
    expect(lineOf(gone)).toBe('- key frame "p3" (2.1 "To the door"), on element "title"; that part is no longer there: Shorter.');
  });

  it('writes the same request with an empty list of earlier notes, and fixes the same with and without them', () => {
    const request = requestOf([written('frame', 'k2', { frameId: 'k2' })]);
    const fixed = fixedInputOf(STEPS.sheet, request);
    expect(keyFramesUpdateRequest(STEPS, { ...request, earlier: [] }, fixed)).toBe(keyFramesUpdateRequest(STEPS, request, fixed));
    expect(fixedInputOf(STEPS.sheet, { ...request, earlier: [{ scope: 'story', text: 'All.', partly: false }] })).toEqual(fixed);
  });

  it('gives two notes on one frame in their order', () => {
    const text = textOf(STEPS, written('frame', 'k2', { frameId: 'k2', part: LABEL }, 'N1', 'Larger.'), written('frame', 'k2', { frameId: 'k2', part: RAIL }, 'N2', 'Lower.'));
    expect(text).toContain(
      '- N1 · key frame "k2" (1.2 "The brief"), on part "label" of element "brief" (template "step"): Larger.\n- N2 · key frame "k2" (1.2 "The brief"), on area "rail": Lower.\n',
    );
  });

  it('faults an origin that is not in the storyboard, and none that is', () => {
    const faultsOf = (on: NoteOrigin): string[] => noteOriginFaults(STEPS, requestOf([note('N1', 'story'), written('scene', 'steps', on, 'N2')]));
    const unseen = (part: string, frameId: string): string => `A note was written on ${part} in key frame "${frameId}", which is not seen there. Select the part again or delete the note.`;
    expect(faultsOf({ frameId: 'k9', part: BRIEF })).toEqual(['A note was written on key frame "k9", which is not in this storyboard.']);
    expect(faultsOf({ frameId: 'k2', part: { kind: 'element', id: 'gone' } })).toEqual([unseen('element "gone"', 'k2')]);
    expect(faultsOf({ frameId: 'k1', part: RAIL })).toEqual([unseen('area "rail"', 'k1')]);
    expect(faultsOf({ frameId: 'k3', part: { kind: 'element', id: 'pen' } })).toEqual([unseen('element "pen"', 'k3')]);
    expect(faultsOf({ frameId: 'k2', part: LABEL })).toEqual([]);
    expect(faultsOf({ frameId: 'k2' })).toEqual([]);
  });
});

describe('notesToCheck', () => {
  const stepsWith = (penSize: number, starSize = 0.6): KeyFramesSide => {
    const answer = KEY_FRAMES_BLOCKS_FIXTURE.answer as Json;
    const sizes: Record<string, Json> = { k2: { arrange: 'center', ids: ['pen'], size: penSize }, k3: { arrange: 'center', ids: ['star'], size: starSize } };
    const snapshots = (answer.snapshots as Json[]).map((snapshot) => {
      const main = sizes[snapshot.id as string];
      return main === undefined ? snapshot : { ...snapshot, contents: { ...(snapshot.contents as Json), main } };
    });
    const { project, sheet } = assembleKeyFrames({ ...answer, snapshots }, KEY_FRAMES_BLOCKS_FIXTURE.segments, 'steps');
    if (project === null || sheet === null) throw new Error('The answer did not assemble.');
    return { project, sheet };
  };
  const STEPS = stepsWith(0.8);
  const PEN: FramePartRef = { kind: 'element', id: 'pen' };
  const LABEL: FramePartRef = { kind: 'element', id: 'brief--label' };
  const onFrame = (handle: string, part?: FramePartRef): UpdateNote => ({ ...note(handle, 'frame', 'k2'), on: { frameId: 'k2', ...(part ? { part } : {}) } });
  const onScene = (handle: string): UpdateNote => ({ ...note(handle, 'scene', 'steps'), on: { frameId: 'k2', part: LABEL } });
  const checked = (after: KeyFramesSide, request: UpdateRequest, notApplied: string[] = []): string[] => notesToCheck(STEPS, after, { request, fixed: fixedInputOf(STEPS.sheet, request), notApplied });

  it('names the note whose part came back the same, not the one carried out', () => {
    expect(checked(stepsWith(0.5), requestOf([onFrame('N1', PEN), onFrame('N2', LABEL)]))).toEqual(['N2']);
  });

  it('leaves out a note that is listed, by the model or by code', () => {
    expect(checked(stepsWith(0.5), requestOf([onFrame('N1', PEN), onFrame('N2', LABEL)]), ['N2'])).toEqual([]);
  });

  it('names a scene note whose example stayed while another key frame changed, unless that example is approved', () => {
    const after = stepsWith(0.8, 0.4);
    expect(checked(after, requestOf([onScene('N1')]))).toEqual(['N1']);
    expect(checked(after, requestOf([onScene('N1')], ['k2']))).toEqual([]);
  });

  it('leaves out notes without a part', () => {
    expect(checked(stepsWith(0.8, 0.4), requestOf([onFrame('N1'), note('N2', 'scene', 'steps'), note('N3', 'story')]))).toEqual([]);
  });
});
