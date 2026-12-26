import { outputLayers } from '../staging/speaker';
import { DRAFT_RUN_WORDS } from './draft-words';
import type { RunJoint, RunScene, SceneRun } from './scene-run';
import { segmentRange } from './scene-run-merge';
import { KEY_FRAME_LIMITS, type KeyVisual } from './types';
import { changesAnswerLines, FIXED_LINE, fixedLines, inStoryWords, oneLine, type FixedHintWords } from './update';

/**
 * The request of a run of scenes (SS P5): the user turn after the reduced storyboard (`scene-run.ts`). It names the
 * scenes to make, what stays fixed, the key visuals to go on with and the kept key frames that need a new hint.
 * The lines about fixed input and the form of the answer are those of an update. Pure and deterministic.
 */

export interface LeftOutScene {
  title: string;
  /** Scenes of this story before it. */
  after: number;
}

export interface SceneRunRequest {
  leftOut: readonly LeftOutScene[];
  /** Carried-out notes on the whole story, oldest first. */
  storyNotes: readonly string[];
}

const LEAD =
  'The JSON above is the storyboard so far: the scenes of the script that keep their key frames. The other scenes of the script have none yet. Make key frames for these, and for no others:';
const HOW =
  'The new scenes belong to the same story: the same look, the same kinds of areas, the same things drawn by the same elements. Reuse elements, templates and icons of the storyboard by their ids. New key frames and elements get ids that the JSON above does not have.';
const REUSE_HOW = 'When you show one again, so that it is in at least two key frames, send it in "keyVisuals" with the same id, name, role and element.';
const HINTS = 'These kept key frames now come after another key frame. Give each a new hint in "hints", which fits what is seen before it:';
const NOTES = 'Earlier notes of the author on the whole story. Follow them in the new scenes:';
const HINTS_EXAMPLE = ', "hints": { "<key frame id>": { "moves": ["move"], "text": "…", "keeps": [] } }';
const BEATS_LINE = '- Each scene to make needs its beats in "scenes", with every one of its segments exactly once.';

/** The scenes to make, by their number in the story. */
const makeLines = (scenes: readonly RunScene[]): string[] =>
  scenes.flatMap((scene, index) =>
    scene.kind === 'make'
      ? [`- Scene ${index + 1} "${oneLine(scene.title)}", segment${scene.first === scene.last ? '' : 's'} ${segmentRange(scene)}. Its id in "scenes" is "${scene.sceneId}".`]
      : [],
  );

/** The scenes of the author that this run leaves out; '' without any. Also for a first run with only some scenes. */
export function leftOutLine(scenes: readonly LeftOutScene[]): string {
  if (scenes.length === 0) return '';
  const places = scenes.map(({ title, after }) => `"${oneLine(title)}" (${after === 0 ? 'before scene 1' : `after scene ${after}`})`);
  return `The author has more scenes, which get their key frames later. Do not draw them: ${places.join(', ')}.`;
}

const visualWords = ({ id, name, elementId }: KeyVisual): string => `"${id}" (${oneLine(name)}, element "${elementId}")`;
const reuseWords = ({ id, name, role, elementId }: KeyVisual): string => `"${id}" (name "${oneLine(name)}", role "${oneLine(role)}", element "${elementId}")`;

/** The key visuals to go on with, those that recurred before, and how many more there may be. */
function visualLines({ held, fixed, reuse }: SceneRun): string[] {
  const going = held.sheet.keyVisuals.filter(({ id }) => fixed.keyVisuals.includes(id));
  return [
    ...(going.length > 0 ? [`Key visuals to go on with: ${going.map(visualWords).join(', ')}.`] : []),
    ...(reuse.length > 0 ? [`These recurred before and are no longer in "keyVisuals": ${reuse.map(reuseWords).join(', ')}. ${REUSE_HOW}`] : []),
    `At most ${KEY_FRAME_LIMITS.keyVisuals} key visuals in all, so ${Math.max(0, KEY_FRAME_LIMITS.keyVisuals - going.length)} more.`,
  ];
}

/** A kept key frame that needs a new hint, and what it comes after. */
function jointLine({ held, labels, scenes }: SceneRun, { frameId, before, sceneId: opened }: RunJoint): string {
  const row = held.sheet.rows.find(({ snapshotId }) => snapshotId === frameId);
  const sceneNumber = scenes.findIndex(({ sceneId }) => sceneId === (opened ?? row?.sceneId)) + 1;
  const place = before === null ? `after scene ${sceneNumber - 1}` : `after key frame ${before}`;
  return `- ${frameId} (${labels.get(frameId) ?? '?'} "${oneLine(row?.title ?? frameId)}"), ${place}`;
}

/** A heading with its lines; nothing without lines. */
const listed = (heading: string, lines: readonly string[]): string[] => (lines.length === 0 ? [] : [heading, ...lines]);

/** What is said about the hints of kept key frames: only the joints get a new one. */
const hintWords = ({ joints }: SceneRun): FixedHintWords =>
  joints.length > 0
    ? { frames: 'Their hints stay, but for the key frames listed below.', takesOver: 'Leave its hint out; only the key frames listed below need one, in "hints".' }
    : { frames: 'Their hints stay.', takesOver: 'Leave its hint out.' };

/** The answer's fields; `hints` only when a kept key frame needs one. */
const example = ({ joints }: SceneRun): string =>
  `{ "elements": [ … ], "snapshots": [ … ], "keyVisuals": [ … ], "scenes": [ … ], "remove": { "snapshots": [], "elements": [], "keyVisuals": [] }${joints.length > 0 ? HINTS_EXAMPLE : ''} }`;

/** What is said about the moves of kept key frames of a draft: only the joints get a new one. */
const moveWords = ({ joints }: SceneRun): FixedHintWords =>
  joints.length > 0 ? { frames: DRAFT_RUN_WORDS.framesButJoints, takesOver: DRAFT_RUN_WORDS.takesOverButJoints } : { frames: DRAFT_RUN_WORDS.frames, takesOver: DRAFT_RUN_WORDS.takesOver };

/** The parts of the request on an animated draft (ADR-022): moves in place of hints, and no key visuals. */
function draftParts(run: SceneRun, request: SceneRunRequest): string[][] {
  return [
    [DRAFT_RUN_WORDS.lead, ...makeLines(run.scenes)],
    [leftOutLine(request.leftOut).replace('key frames later', 'pictures later')].filter((line) => line !== ''),
    [DRAFT_RUN_WORDS.how, DRAFT_RUN_WORDS.moves],
    [inStoryWords(FIXED_LINE), ...fixedLines(run.fixed, run.labels, moveWords(run), outputLayers(run.held.project).includes('speaker'), false)],
    listed(DRAFT_RUN_WORDS.joints, run.joints.map((joint) => jointLine(run, joint))),
    listed(NOTES, request.storyNotes.map((note) => `- ${oneLine(note)}`)),
    [...changesAnswerLines(DRAFT_RUN_WORDS.example).map((line) => inStoryWords(line).replace('"keyVisuals" and "scenes"', '"scenes" and "transitions"')), BEATS_LINE],
  ];
}

/** The user turn after the reduced storyboard. Parts without content are left out. */
export function sceneRunRequest(run: SceneRun, request: SceneRunRequest): string {
  const parts: string[][] = run.isDraft === true ? draftParts(run, request) : [
    [LEAD, ...makeLines(run.scenes)],
    [leftOutLine(request.leftOut)].filter((line) => line !== ''),
    [HOW],
    visualLines(run),
    [FIXED_LINE, ...fixedLines(run.fixed, run.labels, hintWords(run), outputLayers(run.held.project).includes('speaker'))],
    listed(HINTS, run.joints.map((joint) => jointLine(run, joint))),
    listed(NOTES, request.storyNotes.map((note) => `- ${oneLine(note)}`)),
    [...changesAnswerLines(example(run)), BEATS_LINE],
  ];
  return parts
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.join('\n'))
    .join('\n\n');
}

/** As the retry line of an update (`apps/story`, `storyboard-update.ts`), with "hints". */
const RETRY_LINE =
  'Nothing of your last answer was taken over. Fix the faults and send all your changes to the storyboard you are updating again, also those without a fault: the new and changed entries only, each complete, "remove" when something goes, and "hints". A fault can name an entry you did not send: then change what causes it, or send that entry too. Answer with the JSON object, nothing else.';

/** The user turn after an answer with faults. Every answer is checked against the same reduced storyboard, so all changes are asked for again. */
export const sceneRunRetryNote = (faults: readonly string[], isDraft = false): string =>
  `## Faults of your last answer\n\n${faults.join('\n')}\n\n${isDraft ? inStoryWords(RETRY_LINE).replace('"remove" when something goes, and "hints"', 'and "remove" when something goes') : RETRY_LINE}`;
