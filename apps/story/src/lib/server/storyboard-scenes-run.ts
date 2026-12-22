import {
  assembleKeyFrames,
  keptSceneFits,
  newAnswerSceneId,
  parseAnswer,
  sceneRunOf,
  sceneRunRequest,
  type ChatMessage,
  type KeyFramesSheet,
  type KeyFramesSide,
  type RunScene,
  type SceneRun,
  type SceneRunRequest,
} from '@visual-flow/story-core';
import type { PromptRecord } from '@/lib/generation-input';
import type { NewVersion, StoryboardDoc, StoryboardVersion } from '@/lib/storyboard-doc';
import { approvalsOf, storyNotesOf } from '@/lib/storyboard-notes';
import { hasOwnPalette, lookOfVersion, themeFor } from '@/lib/version-look';
import { sceneStats } from '@/lib/storyboard-scenes';
import { fitsSegments, versionKeptSchema, type VersionKept, type VersionScene } from '@/lib/version-record';
import { matchScenes, scenesOfVersion } from '@/lib/version-scenes';
import type { Built } from './agent-rounds';
import { isKnownIcon } from './icons';
import { checkKeyFramesValue } from './key-frames-story';
import { leftOutOf, newVersionOf, runFromDoc, storySizeError, titledScenes, wordsToMake, type NewVersionArgs, type RunSettings, type StoryboardPrompt, type StoryboardRun, type WordsToMake } from './storyboard-run';
import type { ScenesResult } from './storyboard-scenes-check';
import { baseSide, segmentsOf, STORY_ID } from './storyboard-update';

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
  /** Faults the kept key frames have already. */
  baseFaults: readonly string[];
}

export type ScenesPlanResult =
  | { ok: true; kind: 'create'; run: StoryboardRun }
  | { ok: true; kind: 'scenes'; plan: ScenesPlan }
  | { ok: false; status: 400 | 404; error: string };

interface Base {
  version: StoryboardVersion;
  answer: string | null;
}
/** The base as it reads now: assembled, and the scenes it was made from. */
interface ReadBase {
  version: StoryboardVersion;
  side: NonNullable<ReturnType<typeof baseSide>>;
  made: readonly VersionScene[];
}

const refuse = (status: 400 | 404, error: string): ScenesPlanResult => ({ ok: false, status, error });
const unreadable = (basedOn: string): ScenesPlanResult => refuse(400, `Version ${basedOn} can no longer be read as a storyboard, so it cannot be updated.`);

/** A scene of the new story with its words. */
interface StoryScene {
  scene: VersionScene;
  words: string[];
  isKept: boolean;
}

/** The new story in the order of the document: a ticked scene from the script, another with the words and texts it was made from. */
function newStory(doc: StoryboardDoc, words: WordsToMake, { version, made }: ReadBase): StoryScene[] {
  const { segments } = version.input.script;
  const { bySceneId } = matchScenes(doc.scenes, made, segments);
  const taken = new Set(made.map(({ answerSceneId }) => answerSceneId));
  const story: StoryScene[] = [];
  const add = (scene: Omit<VersionScene, 'first' | 'last'>, spoken: string[], isKept: boolean): void => {
    const first = (story.at(-1)?.scene.last ?? 0) + 1;
    story.push({ scene: { ...scene, first, last: first + spoken.length - 1 }, words: spoken, isKept });
  };
  for (const { id } of doc.scenes) {
    const note = words.scenes[words.sceneIds.indexOf(id)];
    const old = bySceneId.get(id);
    if (note !== undefined) {
      const answerSceneId = newAnswerSceneId(taken);
      taken.add(answerSceneId);
      add({ sceneId: id, title: note.title, shows: note.description, answerSceneId }, words.segments.slice(note.first - 1, note.last), false);
    } else if (old !== undefined) {
      add({ sceneId: id, title: old.title, shows: old.shows, answerSceneId: old.answerSceneId }, segments.slice(old.first - 1, old.last), true);
    }
  }
  return story;
}

const runSceneOf = ({ scene, isKept }: StoryScene): RunScene =>
  isKept ? { kind: 'keep', sceneId: scene.answerSceneId, first: scene.first } : { kind: 'make', sceneId: scene.answerSceneId, title: scene.title, first: scene.first, last: scene.last };

/** The settings' run for this story, in the theme that leaves the kept key frames their colours. */
function runOfStory(doc: StoryboardDoc, settings: RunSettings, { version, side }: ReadBase, story: readonly StoryScene[]): StoryboardRun {
  const theme = themeFor(doc.settings, lookOfVersion(version, side.project), hasOwnPalette(side.answerText));
  const { theme: _theme, ...guide } = settings.guide;
  return {
    mode: 'key-frames',
    segments: story.flatMap(({ words }) => words),
    scenes: story.map(({ scene: { title, shows, first, last } }) => ({ title, description: shows, first, last })),
    ...settings,
    guide: theme === null ? guide : { ...guide, theme },
    theme,
  };
}

/** What a run took over, by the ids of the answer. */
export const keptOf = ({ scenes, fixed }: SceneRun): VersionKept => ({ scenes: scenes.flatMap((scene) => (scene.kind === 'keep' ? [scene.sceneId] : [])), frames: [...fixed.frames] });

/** The kept scenes only, assembled; null when they do not stand without the others. */
function reducedSide(run: StoryboardRun, sceneRun: SceneRun, story: readonly StoryScene[]): KeyFramesSide | null {
  const kept = segmentsOf(run).filter((_segment, index) => story.some(({ scene, isKept }) => isKept && scene.first <= index + 1 && index + 1 <= scene.last));
  const { project, sheet } = assembleKeyFrames(sceneRun.answer, kept, STORY_ID, { font: run.font });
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

/** The base's own faults under the settings of the run; null when it does not read with its scenes. */
function faultsOfBase(run: StoryboardRun, { version, side, made }: ReadBase): string[] | null {
  const scenes = made.map(({ title, shows, first, last }) => ({ title, description: shows, first, last }));
  const { project, faults } = checkKeyFramesValue(parseAnswer(side.answerText), segmentsOf(version.input.script), STORY_ID, { scenes, isKnownIcon, font: run.font, theme: run.theme });
  return project === null ? null : faults;
}

/** The base's faults that may still be there after the run: none of a key frame that goes, as a new one may have its name. */
function lastingFaults(faults: readonly string[], sheet: KeyFramesSheet, kept: readonly string[]): string[] {
  const namesOf = (isKept: boolean): string[] => sheet.rows.filter((row) => kept.includes(row.snapshotId) === isKept).flatMap((row) => [row.snapshotId, row.title]);
  const staying = namesOf(true);
  const gone = namesOf(false).filter((name) => !staying.includes(name));
  return faults.filter((fault) => !gone.some((name) => fault.includes(`icture "${name}"`) || fault.startsWith(`Key frame "${name}"`)));
}

/** The plan of a run that keeps scenes, or why they cannot be kept. */
function keepingPlan(doc: StoryboardDoc, settings: RunSettings, base: ReadBase, story: readonly StoryScene[]): ScenesPlanResult {
  const { version, side } = base;
  const run = runOfStory(doc, settings, base, story);
  const approved = approvalsOf(doc.approvals, version.id).map(({ frameId }) => frameId);
  const sceneRun = sceneRunOf({ side, answer: parseAnswer(side.answerText) }, story.map(runSceneOf), approved);
  const scenes = story.map(({ scene }) => scene);
  const kept = keptOf(sceneRun);
  const faults = faultsOfBase(run, base);
  // What the version will say of itself is known now: it must be fit to keep before anything is paid.
  const isWhole = kept.scenes.every((id) => side.sheet.rows.some((row) => row.sceneId === id));
  if (faults === null || !isWhole || !fitsSegments(scenes, run.segments.length) || !versionKeptSchema.safeParse(kept).success) return unreadable(version.id);
  const drift = driftError(doc, scenes, driftingScenes(sceneRun, reducedSide(run, sceneRun, story)));
  if (drift !== null) return refuse(400, drift);
  const inRun = new Set(scenes.map(({ sceneId }) => sceneId));
  const leftOut = leftOutOf(titledScenes(doc.scenes), ({ id }) => inRun.has(id));
  const request: SceneRunRequest = { leftOut, storyNotes: storyNotesOf(doc.versions, version.id) };
  return { ok: true, kind: 'scenes', plan: { run, basedOn: version.id, scenes, sceneRun, request, baseFaults: lastingFaults(faults, side.sheet, kept.frames) } };
}

/** The first run, or one that keeps nothing: an ordinary storyboard of the ticked scenes. */
function createRun(doc: StoryboardDoc, settings: RunSettings, sceneIds: readonly string[]): ScenesPlanResult {
  const made = runFromDoc(doc, 'key-frames', sceneIds);
  return made.ok ? { ok: true, kind: 'create', run: { ...made.run, ...settings } } : refuse(400, made.error);
}

/**
 * Pure. What a run of the ticked scenes makes, keeps and leaves out, or why it cannot run. `settings`:
 * `runSettings(doc)`, model override applied by the route. `basedOn`: the storyboard shown, null when there is none;
 * `base`: what `readVersion` gave for it, null when none. A kept scene that cannot stay exactly is refused, never sent
 * to the model. The number of versions, and the room for copied notes and approvals, are the route's to check.
 */
export function planScenes(doc: StoryboardDoc, settings: RunSettings, sceneIds: readonly string[], basedOn: string | null, base: Base | null): ScenesPlanResult {
  const made = wordsToMake(doc, sceneIds);
  if (!made.ok) return refuse(400, made.error);
  if (basedOn === null) {
    if (doc.versions.some(({ mode }) => mode !== 'animated')) return refuse(400, 'This storyboard has key frames by now. Reload the page.');
    return createRun(doc, settings, sceneIds);
  }
  if (base === null) return refuse(404, 'No such version.');
  const { version } = base;
  if (version.mode === 'animated') return refuse(400, `Only a storyboard can be updated; version ${basedOn} is an animated draft.`);
  const side = baseSide({ segments: version.input.script.segments, font: settings.font }, base.answer);
  const scenes = side === null ? null : scenesOfVersion(version, side.project);
  if (side === null || scenes === null) return unreadable(basedOn);
  const read: ReadBase = { version, side, made: scenes };
  const story = newStory(doc, made.words, read);
  if (!story.some(({ isKept }) => isKept)) return createRun(doc, settings, sceneIds);
  const tooLarge = storySizeError(story.at(-1)?.scene.last ?? 0, story.length);
  return tooLarge === null ? keepingPlan(doc, settings, read, story) : refuse(400, tooLarge);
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
