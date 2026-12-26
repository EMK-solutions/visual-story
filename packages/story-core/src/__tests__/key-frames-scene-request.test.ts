import { describe, expect, it } from 'vitest';
import * as storyCore from '../index';
import { KEY_FRAMES_SCENES_FIXTURE } from '../fixtures/key-frames-scenes';
import { assembleKeyFrames } from '../key-frames/assemble';
import { sceneRunOf, type RunScene, type SceneRun } from '../key-frames/scene-run';
import { leftOutLine, sceneRunRequest, sceneRunRetryNote, type SceneRunRequest } from '../key-frames/scene-run-request';

const { base, run: RUN_SCENES } = KEY_FRAMES_SCENES_FIXTURE;
const NOTHING: SceneRunRequest = { leftOut: [], storyNotes: [] };

function runOf(scenes: readonly RunScene[], approved: string[] = []): SceneRun {
  const { project, sheet } = assembleKeyFrames(base.answer, base.segments, 'request');
  if (project === null || sheet === null) throw new Error('The base did not assemble.');
  return sceneRunOf({ side: { project, sheet }, answer: base.answer }, scenes, approved);
}

const keep = (sceneId: string, first: number): RunScene => ({ kind: 'keep', sceneId, first });
const make = (sceneId: string, title: string, first: number, last: number): RunScene => ({ kind: 'make', sceneId, title, first, last });

describe('the layout of a kept key frame', () => {
  it('is named when a picture of the story has a speaker', () => {
    const [first, ...rest] = base.answer.snapshots as Array<Record<string, unknown>>;
    const answer = { ...base.answer, snapshots: [{ ...first, staging: { kind: 'beside', side: 'left' } }, ...rest] };
    const { project, sheet } = assembleKeyFrames(answer, base.segments, 'request');
    if (project === null || sheet === null) throw new Error('The base did not assemble.');
    expect(sceneRunRequest(sceneRunOf({ side: { project, sheet }, answer }, RUN_SCENES, []), NOTHING)).toContain('the same layout and camera, the same segments.');
    expect(sceneRunRequest(runOf(RUN_SCENES), NOTHING)).not.toContain('layout and camera');
  });
});

describe('sceneRunRequest', () => {
  it('is exported from the package index', () => {
    expect(storyCore.sceneRunRequest).toBe(sceneRunRequest);
    expect(storyCore.leftOutLine).toBe(leftOutLine);
    expect(storyCore.sceneRunRetryNote).toBe(sceneRunRetryNote);
  });

  it('is the whole text for the fixture', () => {
    expect(sceneRunRequest(runOf(RUN_SCENES, ['p1']), { leftOut: [{ title: 'Returns', after: 3 }], storyNotes: ['Fewer words.'] })).toMatchInlineSnapshot(`
      "The JSON above is the storyboard so far: the scenes of the script that keep their key frames. The other scenes of the script have none yet. Make key frames for these, and for no others:
      - Scene 2 "At the sorting hall", segments s3 to s4. Its id in "scenes" is "scene-1".

      The author has more scenes, which get their key frames later. Do not draw them: "Returns" (after scene 3).

      The new scenes belong to the same story: the same look, the same kinds of areas, the same things drawn by the same elements. Reuse elements, templates and icons of the storyboard by their ids. New key frames and elements get ids that the JSON above does not have.

      Key visuals to go on with: "warehouse" (The warehouse, element "warehouse"), "parcel" (The parcel, element "parcel").
      At most 12 key visuals in all, so 10 more.

      Fixed: these must look exactly as in the storyboard you are updating. Leave them out of your answer, unless a line below says to send one.
      - Key frames: p1 (1.1, approved), p2 (1.2), p3 (3.1), p4 (3.2). Same id, the same elements in the same places and sizes, the same contents and looks, the same camera, the same segments. Their hints stay, but for the key frames listed below.
      - A key frame also shows what it takes over from the key frames before it: a header or footer it does not write itself, a pinned element, a changed text. So a change in one key frame can show in a later fixed one. Then send that fixed key frame too, complete, with what keeps it looking the same written in it, such as its own "header" in "contents". Leave its hint out; only the key frames listed below need one, in "hints".
      - Key visuals: warehouse, parcel. Same id, name, role and element, and the element looks the same.
      - Your own icons ("icons") and the palette ("palette") are shared by every key frame, so an icon or a tone seen in a fixed key frame cannot change.
      - Numbers side by side share one width across the story, and a number keeps the decimals it has anywhere: when a number elsewhere changes and a fault names the "width" and "decimals" a number of a fixed key frame had, set those values on it and send that element.

      These kept key frames now come after another key frame. Give each a new hint in "hints", which fits what is seen before it:
      - p3 (3.1 "To the door"), after scene 2

      Earlier notes of the author on the whole story. Follow them in the new scenes:
      - Fewer words.

      Answer with your changes only: one JSON object with the fields of a storyboard, holding just the entries that are new or changed. Everything you leave out stays as it is in the storyboard you are updating. A correction is again all your changes to that storyboard, not only what you corrected, and never the whole JSON, whatever is said above.
      { "elements": [ … ], "snapshots": [ … ], "keyVisuals": [ … ], "scenes": [ … ], "remove": { "snapshots": [], "elements": [], "keyVisuals": [] }, "hints": { "<key frame id>": { "moves": ["move"], "text": "…", "keeps": [] } } }
      - "elements", "snapshots", "keyVisuals" and "scenes" are lists of complete entries: send the whole entry even when one field changes, a panel with all its children, a scene with all its beats.
      - "templates", "icons" and "palette" are objects: send only the names that are new or changed, each complete. Send "title" only when it changes.
      - "remove" lists the ids to take out, such as elements that no key frame shows any more. Leaving an entry out does not take it out. Leave "remove" out when nothing goes.
      - Each scene to make needs its beats in "scenes", with every one of its segments exactly once."
    `);
  });

  it('names two scenes to make, one with one segment, and joints after a made scene and after a kept frame', () => {
    const text = sceneRunRequest(runOf([make('scene-1', 'Before', 1, 1), keep('delivery', 2), keep('warehouse', 4), make('scene-2', 'Sorting', 6, 7)]), NOTHING);
    expect(text).toContain('- Scene 1 "Before", segment s1. Its id in "scenes" is "scene-1".\n- Scene 4 "Sorting", segments s6 to s7. Its id in "scenes" is "scene-2".');
    expect(text).toContain('- p3 (2.1 "To the door"), after scene 1\n- p1 (3.1 "The warehouse"), after key frame p4');
    expect(text).toContain('- Key frames: p3 (2.1), p4 (2.2), p1 (3.1), p2 (3.2).');
  });

  it('leaves parts without content out', () => {
    const text = sceneRunRequest(runOf([keep('warehouse', 1), keep('delivery', 3), make('scene-1', 'Last', 5, 5)]), NOTHING);
    expect(text).not.toMatch(/\n{3}/);
    expect(text).not.toMatch(/The author has more scenes|recurred before|"hints"|Give each a new hint|Earlier notes/);
    expect(text.split('\n\n')).toHaveLength(5);
  });

  it('gives the key visuals to use again with their role', () => {
    const text = sceneRunRequest(runOf([make('scene-1', 'New', 1, 2), keep('delivery', 3)]), NOTHING);
    expect(text).toContain('Key visuals to go on with: "parcel" (The parcel, element "parcel").\n');
    expect(text).toContain('These recurred before and are no longer in "keyVisuals": "warehouse" (name "The warehouse", role "Where every order starts.", element "warehouse"). When you show one again');
    expect(text).toContain('At most 12 key visuals in all, so 11 more.');
  });

  it('allows no more key visuals beside twelve', () => {
    const run = runOf(RUN_SCENES);
    const keyVisuals = Array.from({ length: 12 }, (_, index) => ({ ...run.held.sheet.keyVisuals[0], id: `v${index + 1}` }));
    const full: SceneRun = { ...run, held: { ...run.held, sheet: { ...run.held.sheet, keyVisuals } }, fixed: { ...run.fixed, keyVisuals: keyVisuals.map(({ id }) => id) } };
    expect(sceneRunRequest(full, NOTHING)).toContain('At most 12 key visuals in all, so 0 more.');
  });

  it('keeps titles and notes on one line', () => {
    const text = sceneRunRequest(runOf([keep('warehouse', 1), make('scene-1', ' The "big"\r\n hall ', 3, 4)]), { ...NOTHING, leftOut: [{ title: 'Two\nlines', after: 0 }], storyNotes: ['Calm.\n\nQuiet.'] });
    expect(text).toContain('- Scene 2 "The "big" hall", segments s3 to s4.');
    expect(text).toContain('"Two lines" (before scene 1).');
    expect(text).toContain('- Calm. Quiet.');
  });

  it('asks for hints of the joints only, and shows the field only then', () => {
    const joined = sceneRunRequest(runOf(RUN_SCENES), NOTHING);
    expect(joined).toContain('Leave its hint out; only the key frames listed below need one, in "hints".');
    expect(joined).toContain('"hints": { "<key frame id>"');
    const last = sceneRunRequest(runOf([keep('warehouse', 1), keep('delivery', 3), make('scene-1', 'Last', 5, 5)]), NOTHING);
    expect(last).toContain('Leave its hint out.\n');
    expect(last).toContain('"remove": { "snapshots": [], "elements": [], "keyVisuals": [] } }\n');
  });

  it('shows the scenes and key visuals in the example, and asks for the beats', () => {
    const text = sceneRunRequest(runOf(RUN_SCENES), NOTHING);
    expect(text).toContain('{ "elements": [ … ], "snapshots": [ … ], "keyVisuals": [ … ], "scenes": [ … ], "remove"');
    expect(text).toContain('with every one of its segments exactly once.');
  });

  it('never speaks of notApplied', () => {
    expect(sceneRunRequest(runOf(RUN_SCENES), NOTHING)).not.toContain('notApplied');
    expect(sceneRunRetryNote(['A fault.'])).not.toContain('notApplied');
  });
});

describe('leftOutLine', () => {
  it('names the scenes by their place, and is empty without any', () => {
    expect(leftOutLine([])).toBe('');
    expect(leftOutLine([{ title: 'Hello', after: 0 }, { title: 'Middle', after: 1 }, { title: 'Returns', after: 3 }])).toBe(
      'The author has more scenes, which get their key frames later. Do not draw them: "Hello" (before scene 1), "Middle" (after scene 1), "Returns" (after scene 3).',
    );
  });
});

describe('sceneRunRetryNote', () => {
  it('lists the faults and asks for all changes again', () => {
    expect(sceneRunRetryNote(['One.', 'Two.'])).toMatch(/^## Faults of your last answer\n\nOne\.\nTwo\.\n\nNothing of your last answer was taken over\..*"remove" when something goes, and "hints"\./);
  });
});
