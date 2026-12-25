import {
  fontOf,
  frameDifferences,
  NO_KEY_VISUAL,
  keptSceneFits,
  newAnswerSceneId,
  parseAnswer,
  sceneRunOf,
  sceneRunRequest,
  settleJoints,
  type ChatMessage,
  type KeyFramesSide,
  type FreeSegment,
  type Project,
  type RunScene,
  type SceneRun,
  type SceneRunRequest,
  type Staging,
} from '@visual-flow/story-core';
import type { PromptRecord } from '@/lib/generation-input';
import { layoutOfVersion, stagingAt, stagingOfScene, storyLayout, type StoryLayout } from '@/lib/story-format';
import type { NewVersion, StoryboardDoc, StoryboardVersion } from '@/lib/storyboard-doc';
import { approvalsOf, storyNotesOf } from '@/lib/storyboard-notes';
import { versionKind } from '@/lib/version-kind';
import { lookOfVersion } from '@/lib/version-look';
import { sceneStats } from '@/lib/storyboard-scenes';
import { fitsSegments, versionKeptSchema, type VersionKept, type VersionScene } from '@/lib/version-record';
import { matchScenes, scenesOfVersion } from '@/lib/version-scenes';
import type { Built } from './agent-rounds';
import { isKnownIcon } from './icons';
import { assembleStoryboard, checkKeyFramesValue } from './key-frames-story';
import { isAllSpeaker, leftOutOf, newVersionOf, NOTHING_TO_DRAW, runFromDoc, storySizeError, titledScenes, wordsToMake, type NewVersionArgs, type RunSettings, type StoryboardPrompt, type StoryboardRun, type WordsToMake } from './storyboard-run';
import type { ScenesResult } from './storyboard-scenes-check';
import { baseInput, baseSide, segmentsOf, settingsOn, STORY_ID } from './storyboard-update';

/**
 * Key frames for chosen scenes (SS P5, ADR-014): the scenes the author ticked are made from the script, those with
 * key frames in the base stay as they are, the others are only named to the model. This file plans the run (every
 * refusal comes before the model is paid), writes its messages and the version kept; the check of an answer is in
 * `storyboard-scenes-check.ts`. The same merge, comparison, rounds and saving as an update (`storyboard-update.ts`).
 */

export interface ScenesPlan {
  /** The words and scenes of the whole new story: kept scenes as they were made, new ones from the script. */
  run: StoryboardRun;
  basedOn: string;
  scenes: VersionScene[];
  sceneRun: SceneRun;
  request: SceneRunRequest;
  /** Faults the kept key frames have already, all of them, as the checks of the new story word them. */
  baseFaults: readonly string[];
  /** Kept key frames the engine draws otherwise now than in the stored project the author saw: their approvals are not copied. */
  redrawn: readonly string[];
}

export type ScenesPlanResult =
  | { ok: true; kind: 'create'; run: StoryboardRun }
  | { ok: true; kind: 'scenes'; plan: ScenesPlan }
  | { ok: false; status: 400 | 404; error: string };

interface Base {
  version: StoryboardVersion;
  answer: string | null;
  /** As it was stored; null when it has none. */
  project: Project | null;
}
/** The base as it reads now: assembled, and the scenes it was made from. */
interface ReadBase {
  version: StoryboardVersion;
  stored: Project | null;
  side: NonNullable<ReturnType<typeof baseSide>>;
  made: readonly VersionScene[];
}

const refuse = (status: 400 | 404, error: string): ScenesPlanResult => ({ ok: false, status, error });
const unreadable = (basedOn: string): ScenesPlanResult => refuse(400, `Version ${basedOn} can no longer be read as a storyboard, so it cannot be updated.`);

/** A scene of the new story with its words. */
interface StoryScene {
  scene: VersionScene;
  words: string[];
  /** A made scene: as the document has it now; a kept one: as it was made. */
  staging: Staging;
  isKept: boolean;
}

/** A title made for a scene without one. */
const NUMBERED = /^Scene \d+$/;

/** The new story in the order of the document: a ticked scene from the script, another with the words, texts and layout it was made from. */
function newStory(doc: StoryboardDoc, words: WordsToMake, { version, made }: ReadBase): StoryScene[] {
  const { segments } = version.input.script;
  const layout = layoutOfVersion(version);
  const { bySceneId } = matchScenes(doc.scenes, made, segments);
  const taken = new Set(made.map(({ answerSceneId }) => answerSceneId));
  const titles = titledScenes(doc.scenes).map((scene) => scene.title);
  const story: StoryScene[] = [];
  const add = (scene: Omit<VersionScene, 'first' | 'last'>, spoken: string[], staging: Staging, isKept: boolean): void => {
    const first = (story.at(-1)?.scene.last ?? 0) + 1;
    story.push({ scene: { ...scene, first, last: first + spoken.length - 1 }, words: spoken, staging, isKept });
  };
  for (const [index, current] of doc.scenes.entries()) {
    const { id, title } = current;
    const note = words.scenes[words.sceneIds.indexOf(id)];
    const old = bySceneId.get(id);
    if (note !== undefined) {
      const answerSceneId = newAnswerSceneId(taken);
      taken.add(answerSceneId);
      add({ sceneId: id, title: note.title, shows: note.description, answerSceneId }, words.segments.slice(note.first - 1, note.last), stagingOfScene(current, doc.settings.format), false);
    } else if (old !== undefined) {
      // Without a title it is numbered anew, or two scenes could be "Scene 2"; one made with a title keeps it.
      add({ sceneId: id, title: title.trim() === '' && NUMBERED.test(old.title) ? (titles[index] ?? old.title) : old.title, shows: old.shows, answerSceneId: old.answerSceneId }, segments.slice(old.first - 1, old.last), stagingAt(layout, old.first), true);
    }
  }
  return story;
}

const runSceneOf = ({ scene, isKept }: StoryScene): RunScene =>
  isKept ? { kind: 'keep', sceneId: scene.answerSceneId, first: scene.first } : { kind: 'make', sceneId: scene.answerSceneId, title: scene.title, first: scene.first, last: scene.last };

/** The layouts of this story. Its kept scenes have the shape of the format: another shape keeps none. */
const layoutOfStory = ({ settings: { format } }: StoryboardDoc, story: readonly StoryScene[]): StoryLayout | undefined =>
  storyLayout(format.shape, story.map(({ scene: { first, last }, staging }) => ({ first, last, staging })));

/** The settings' run for this story, in the theme that leaves the kept key frames their colours. */
function runOfStory(doc: StoryboardDoc, settings: RunSettings, { version, side }: ReadBase, story: readonly StoryScene[]): StoryboardRun {
  const layout = layoutOfStory(doc, story);
  return {
    mode: 'key-frames',
    segments: story.flatMap(({ words }) => words),
    scenes: story.map(({ scene: { title, shows, first, last } }) => ({ title, description: shows, first, last })),
    ...(layout === undefined ? {} : { layout }),
    ...settingsOn(settings, doc.settings, lookOfVersion(version, side.project)),
  };
}

/** What a run took over, by the ids of the answer. */
export const keptOf = ({ scenes, fixed }: SceneRun): VersionKept => ({ scenes: scenes.flatMap((scene) => (scene.kind === 'keep' ? [scene.sceneId] : [])), frames: [...fixed.frames] });

/** The segments of the kept scenes, with their ids in the new story. */
const keptSegments = (run: StoryboardRun, story: readonly StoryScene[]): FreeSegment[] =>
  segmentsOf(run).filter((_segment, index) => story.some(({ scene, isKept }) => isKept && scene.first <= index + 1 && index + 1 <= scene.last));

/** The kept scenes only, assembled; null when they do not stand without the others. */
function reducedSide(run: StoryboardRun, sceneRun: SceneRun, story: readonly StoryScene[]): KeyFramesSide | null {
  const { project, sheet } = assembleStoryboard(sceneRun.answer, keptSegments(run, story), STORY_ID, { font: run.font, ...(run.layout === undefined ? {} : { layout: run.layout }) });
  return project === null || sheet === null ? null : { project, sheet };
}

/** The answer ids of the kept scenes with a key frame that looks different without the scenes that go; all of them when `reduced` is null. */
function driftingScenes(run: SceneRun, reduced: KeyFramesSide | null): string[] {
  if (reduced === null) return keptOf(run).scenes;
  return keptSceneFits(run, reduced).flatMap(({ sceneId, drifting }) => (drifting.length > 0 ? [sceneId] : []));
}

const listed = (names: readonly string[]): string => (names.length === 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** What the author can do: tick the scenes too. One without words cannot be ticked, so it gets words or keeps the scene before it. */
function waysOut(found: readonly { name: string; hasWords: boolean }[]): string[] {
  const silent = found.filter(({ hasWords }) => !hasWords).map(({ name }) => name);
  if (silent.length === 0) return [found.length === 1 ? 'Tick it too.' : 'Tick them too.'];
  const isOne = silent.length === 1;
  const way = isOne ? 'ive it words, or untick the scene before it.' : 'ive them words, or untick the scenes before them.';
  if (silent.length === found.length) return [`G${way}`];
  return ['Tick them too.', `Scene${isOne ? '' : 's'} ${listed(silent)} cannot be ticked without words: g${way}`];
}

/** Why the kept scenes cannot stay exactly, with their number and title in the script; null when they can. */
function driftError(doc: StoryboardDoc, scenes: readonly VersionScene[], drifting: readonly string[]): string | null {
  const found = titledScenes(doc.scenes).flatMap((scene, index) => {
    const answerId = scenes.find(({ sceneId }) => sceneId === scene.id)?.answerSceneId;
    return answerId !== undefined && drifting.includes(answerId) ? [{ name: `${index + 1} "${scene.title}"`, hasWords: sceneStats(scene).segments.length > 0 }] : [];
  });
  if (found.length === 0) return null;
  const names = found.map(({ name }) => name);
  const why =
    names.length === 1
      ? `Scene ${names[0]} takes parts of its picture from the scene before it, which is no longer the same.`
      : `Scenes ${listed(names)} take parts of their pictures from the scenes before them, which are no longer the same.`;
  return [why, ...waysOut(found)].join(' ');
}

/**
 * The storyboard without the former key visuals nothing names any more: they are sent along for the model to show again,
 * and one it did not is in no key frame.
 */
export function withoutUnusedVisuals({ reuse }: SceneRun, answer: Record<string, unknown>): Record<string, unknown> {
  const { elements } = answer;
  if (!Array.isArray(elements)) return answer;
  const idOf = (element: unknown): unknown => (typeof element === 'object' && element !== null && 'id' in element ? element.id : undefined);
  const isUnused = (element: unknown): boolean => {
    const id = idOf(element);
    if (!reuse.some(({ elementId }) => elementId === id)) return false;
    return !JSON.stringify({ ...answer, elements: elements.filter((other) => idOf(other) !== id) }).includes(JSON.stringify(id));
  };
  const used = elements.filter((element) => !isUnused(element));
  return used.length === elements.length ? answer : { ...answer, elements: used };
}

/**
 * The faults of the kept scenes alone, in the new story and under the settings of the run; null when they do not read
 * with their scenes. What the model can put right is none of them: the hints of joints (settled here, as code does it
 * for a model that gives none) and a storyboard left without key visuals.
 */
function faultsOfKept(run: StoryboardRun, sceneRun: SceneRun, reduced: KeyFramesSide, story: readonly StoryScene[]): string[] | null {
  const scenes = run.scenes.filter((_scene, index) => story[index]?.isKept);
  const settled = settleJoints(sceneRun, withoutUnusedVisuals(sceneRun, sceneRun.answer), reduced.project);
  const options = { scenes, isKnownIcon, font: run.font, theme: run.theme, isUncapped: true, ...(run.layout === undefined ? {} : { layout: run.layout }) };
  const { project, faults } = checkKeyFramesValue(settled, keptSegments(run, story), STORY_ID, options);
  return project === null ? null : faults.filter((fault) => fault !== NO_KEY_VISUAL);
}

/**
 * The key frames that an older engine drew otherwise. The base is assembled in the font it was stored in, so a new font
 * or theme is no difference; what the run makes of these frames is held to the base by `fixedFrameFaults`.
 */
function redrawnFrames({ version, side, stored }: ReadBase, frames: readonly string[]): string[] {
  if (stored === null) return [];
  const now = baseSide(baseInput(version, fontOf(stored.theme).id), side.answerText) ?? side;
  return frames.filter((id) => frameDifferences({ project: stored, sheet: now.sheet }, now, id).length > 0);
}

/** The plan of a run that keeps scenes, or why they cannot stay as they are; null when they cannot be read. */
function keepingPlan(doc: StoryboardDoc, settings: RunSettings, base: ReadBase, story: readonly StoryScene[]): ScenesPlanResult | null {
  const { version, side } = base;
  const run = runOfStory(doc, settings, base, story);
  const approved = approvalsOf(doc.approvals, version.id).map(({ frameId }) => frameId);
  const sceneRun = sceneRunOf({ side, answer: parseAnswer(side.answerText) }, story.map(runSceneOf), approved);
  const scenes = story.map(({ scene }) => scene);
  const kept = keptOf(sceneRun);
  // What the version will say of itself is known now: it must be fit to keep before anything is paid.
  const isWhole = kept.scenes.every((id) => side.sheet.rows.some((row) => row.sceneId === id));
  if (!isWhole || !fitsSegments(scenes, run.segments.length) || !versionKeptSchema.safeParse(kept).success) return null;
  const reduced = reducedSide(run, sceneRun, story);
  const drift = driftError(doc, scenes, driftingScenes(sceneRun, reduced));
  if (drift !== null) return refuse(400, drift);
  const baseFaults = reduced === null ? null : faultsOfKept(run, sceneRun, reduced, story);
  if (baseFaults === null) return null;
  const inRun = new Set(scenes.map(({ sceneId }) => sceneId));
  const leftOut = leftOutOf(titledScenes(doc.scenes), ({ id }) => inRun.has(id));
  const request: SceneRunRequest = { leftOut, storyNotes: storyNotesOf(doc.versions, version.id) };
  return { ok: true, kind: 'scenes', plan: { run, basedOn: version.id, scenes, sceneRun, request, baseFaults, redrawn: redrawnFrames(base, kept.frames) } };
}

/** The first run, or one that keeps nothing: an ordinary storyboard of the ticked scenes. */
function createRun(doc: StoryboardDoc, settings: RunSettings, sceneIds: readonly string[]): ScenesPlanResult {
  const made = runFromDoc(doc, 'key-frames', sceneIds);
  return made.ok ? { ok: true, kind: 'create', run: { ...made.run, ...settings } } : refuse(400, made.error);
}

/**
 * Pure. What a run of the ticked scenes makes, keeps and leaves out, or why it cannot run. `settings`:
 * `runSettings(doc)`, model override applied by the route. `basedOn`: the version shown, null when there is none;
 * `base`: what `readVersion` gave for it, null when none. A kept scene that cannot stay exactly is refused, never sent
 * to the model. The number of versions, and the room for copied notes and approvals, are the route's to check.
 */
export function planScenes(doc: StoryboardDoc, settings: RunSettings, sceneIds: readonly string[], basedOn: string | null, base: Base | null): ScenesPlanResult {
  const made = wordsToMake(doc, sceneIds);
  if (!made.ok) return refuse(400, made.error);
  if (basedOn === null) {
    if (doc.versions.some((version) => versionKind(version) !== 'animated')) return refuse(400, 'This storyboard has key frames by now. Reload the page.');
    return createRun(doc, settings, sceneIds);
  }
  if (base === null) return refuse(404, 'No such version.');
  const { version } = base;
  // The pictures of a draft are no key frames to keep (ADR-022): a new storyboard of the ticked scenes.
  if (versionKind(version) === 'animated') return createRun(doc, settings, sceneIds);
  // Every picture is laid out for the shape of its story, so none can stay in another one.
  if (layoutOfVersion(version).shape !== doc.settings.format.shape) return createRun(doc, settings, sceneIds);
  if (doc.scenes.every(({ id }) => sceneIds.includes(id))) return createRun(doc, settings, sceneIds);
  // Only scenes without words are left: they stay when they can be read, and never keep the others from being made.
  const isAllWords = doc.scenes.every((scene) => sceneIds.includes(scene.id) || sceneStats(scene).segments.length === 0);
  const cannotRead = (): ScenesPlanResult => (isAllWords ? createRun(doc, settings, sceneIds) : unreadable(basedOn));
  const side = baseSide(baseInput(version, settings.font), base.answer);
  const scenes = side === null ? null : scenesOfVersion(version, side.project);
  if (side === null || scenes === null) return cannotRead();
  const read: ReadBase = { version, stored: base.project, side, made: scenes };
  const story = newStory(doc, made.words, read);
  if (!story.some(({ isKept }) => isKept)) return createRun(doc, settings, sceneIds);
  const tooLarge = storySizeError(story.at(-1)?.scene.last ?? 0, story.length);
  if (tooLarge !== null) return refuse(400, tooLarge);
  if (isAllSpeaker(layoutOfStory(doc, story))) return refuse(400, NOTHING_TO_DRAW);
  return keepingPlan(doc, settings, read, story) ?? cannotRead();
}

/** The user turn after the kept storyboard. */
export const scenesText = (plan: ScenesPlan): string => sceneRunRequest(plan.sceneRun, plan.request);
const keptText = (plan: ScenesPlan): string => JSON.stringify(plan.sceneRun.answer);

/** [system, user (the script of the whole new story), assistant (the kept scenes), user (`sceneRunRequest`)]. */
export function scenesMessages(plan: ScenesPlan, prompt: StoryboardPrompt): ChatMessage[] {
  return [
    { role: 'system', content: prompt.system },
    { role: 'user', content: prompt.user },
    { role: 'assistant', content: keptText(plan) },
    { role: 'user', content: scenesText(plan) },
  ];
}

/** The prompt as the model read it, the two turns after the script request written into `user`. */
export function scenesPromptRecord(plan: ScenesPlan, prompt: StoryboardPrompt): PromptRecord {
  const user = `${prompt.user}\n\n--- assistant: the kept scenes of ${plan.basedOn} ---\n${keptText(plan)}\n\n--- user ---\n${scenesText(plan)}`;
  return { guideVersion: prompt.version, system: prompt.system, user };
}

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

/** `New key frames for 2 scenes on v3; kept: 1 scene, 4 key frames.` */
function scenesNote(plan: ScenesPlan, kept: VersionKept): string {
  return `New key frames for ${plural(plan.scenes.length - kept.scenes.length, 'scene')} on ${plan.basedOn}; kept: ${plural(kept.scenes.length, 'scene')}, ${plural(kept.frames.length, 'key frame')}.`;
}

export interface ScenesVersionArgs extends Omit<NewVersionArgs, 'built' | 'run'> {
  plan: ScenesPlan;
  built: Built<ScenesResult>;
}

/** The version to keep, of mode `scenes`: its answer is the whole merged storyboard, its faults count those the kept key frames had. */
export function newScenesVersionOf(args: ScenesVersionArgs): NewVersion {
  const { plan, built, ...rest } = args;
  const made = newVersionOf({ ...rest, run: plan.run, built });
  const { run } = made.input;
  const kept = keptOf(plan.sceneRun);
  return {
    ...made,
    mode: 'scenes',
    basedOn: plan.basedOn,
    answer: built.value.answerText,
    input: { ...made.input, ...(run !== undefined ? { run: { ...run, faults: run.faults + built.value.keptFaults.length } } : {}), note: scenesNote(plan, kept) },
    prompt: scenesPromptRecord(plan, args.prompt),
    scenes: plan.scenes,
    kept,
  };
}
