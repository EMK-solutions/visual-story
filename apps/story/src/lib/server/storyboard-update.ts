import {
  capFaults,
  compareKeyFrames,
  fixedFrameFaults,
  fixedInputOf,
  ignoredNotes,
  inStoryWords,
  keyFramesChanged,
  keyFramesUpdateRequest,
  mergeUpdateAnswer,
  newFaults,
  noteOriginFaults,
  notesToCheck,
  parseAnswer,
  silenceBefore,
  splitUpdateAnswer,
  updateRequestFaults,
  withoutStagings,
  withStagings,
  withoutEngineMoves,
  withThemePreset,
  writtenAlike,
  writtenMoveInto,
  type ChatMessage,
  type FixedInput,
  type FontId,
  type FreeSegment,
  type KeyFramesCompareOptions,
  type KeyFramesComparison,
  type KeyFramesSheet,
  type KeyFramesSide,
  type NotAppliedNote,
  type Project,
  type SceneNote,
  type UpdateRequest,
} from '@visual-flow/story-core';
import type { PromptRecord } from '@/lib/generation-input';
import { MAX_UPDATE_ITEMS, type NewVersion, type StoryboardDoc, type StoryboardNote, type StoryboardSettings, type StoryboardVersion, type VersionNotApplied } from '@/lib/storyboard-doc';
import { earlierNotes, leavesNoFrameFree, updateRequestOf } from '@/lib/storyboard-notes';
import { lookOfVersion, themeFor, type VersionLook } from '@/lib/version-look';
import type { VersionScene } from '@/lib/version-record';
import { versionKind } from '@/lib/version-kind';
import { versionNameIn } from '@/lib/version-names';
import { matchScenes, scenesOfVersion } from '@/lib/version-scenes';
import type { Built, Checked } from './agent-rounds';
import { NO_JSON, readAnswer } from './storyboard-corrections';
import { checkDraftValue, draftSide } from './draft-side';
import { isKnownIcon } from './icons';
import { assembleStoryboard, checkKeyFramesValue } from './key-frames-story';
import { newVersionOf, scenesInProject, storySizeError, type NewVersionArgs, type RunSettings, type StoryboardPrompt, type StoryboardResult, type StoryboardRun } from './storyboard-run';

/**
 * *Update storyboard* (SB P5, ADR-010 Decision 4): the notes of a version sent with its answer as the model's own
 * turn, what stays fixed, the model's changes merged into that answer (ADR-013), the check of the merged storyboard
 * (a fixed frame changed → nothing built), and the version kept. The route `/api/storyboard-agent` (mode `update`)
 * stays thin; everything it decides is here. An animated draft is updated the same way (ADR-022): with the guide it was
 * made with, its moves part of every comparison, and no code-made moves; its two sides come from `draft-side.ts`.
 */

/** The story id of a project based on another version, as a created storyboard's. */
export const STORY_ID = 'key-frames';
const NO_NOTES: UpdateRequest = { notes: [], approved: [] };
/** The page does not offer this run: it got here from a page with older approvals. */
const NOTHING_FREE = 'No frame may change: every frame the notes reach is approved. Reload the page to see the approvals, then take one back.';

/** The base answer assembled again now (unthemed) and its text without `notApplied` (`JSON.stringify` of the parsed answer). */
export interface UpdateBase extends KeyFramesSide {
  answerText: string;
  /** Of a draft only (`draftSide`); omitted: true. */
  requirePanelTypes?: boolean;
}

export interface UpdatePlan {
  /** The words, scenes and layouts of the base version, the rest from the document's settings. Mode `animated`: the base is an animated draft. */
  run: StoryboardRun;
  /** The scenes of the base version, with the document's ids; [] when they cannot be told. */
  scenes: VersionScene[];
  basedOn: string;
  base: UpdateBase;
  /** The doc notes sent, in handle order; `request.notes[i]` is `notes[i]`. */
  notes: StoryboardNote[];
  request: UpdateRequest;
  fixed: FixedInput;
}

export type PlanResult = { ok: true; plan: UpdatePlan } | { ok: false; status: 400 | 404; error: string };

export interface UpdateResult extends StoryboardResult {
  /** The whole storyboard as it is kept: the base with the model's changes merged in, without `notApplied`. */
  answerText: string;
  notApplied: NotAppliedNote[];
  /** Handles of the notes whose part came back the same, though they are not in `notApplied`. */
  toCheck: string[];
}

export const segmentsOf = (run: Pick<StoryboardRun, 'segments'>): FreeSegment[] => run.segments.map((text, index) => ({ id: `s${index + 1}`, text }));
const refuse = (status: 400 | 404, error: string): PlanResult => ({ ok: false, status, error });

/** What a stored answer is assembled with. */
type SideInput = Pick<StoryboardRun, 'segments' | 'font' | 'layout'>;

/** The words and layouts a version was made with, in this font. */
export const baseInput = ({ input: { script, layout } }: Pick<StoryboardVersion, 'input'>, font: FontId): SideInput => ({ segments: script.segments, font, ...(layout === undefined ? {} : { layout }) });

/** The base answer without `notApplied` and without any layout in it, nor what a model wrote on a frame that the speaker fills (it would count for the frames after it), assembled again with these segments, font and layouts; null when it cannot be. */
export function baseSide(run: SideInput, answer: string | null): (KeyFramesSide & { answerText: string }) | null {
  const parsed = answer === null ? null : parseAnswer(answer);
  if (parsed === null) return null;
  const rest = withoutStagings(withStagings(splitUpdateAnswer(parsed, NO_NOTES).answer, run.layout?.scenes ?? []).answer);
  const { project, sheet } = assembleStoryboard(rest, segmentsOf(run), STORY_ID, { font: run.font, ...(run.layout === undefined ? {} : { layout: run.layout }) });
  if (project === null || sheet === null) return null;
  return { project, sheet, answerText: JSON.stringify(rest) };
}

/** What an update starts from, as `readVersion` gives it. The project is needed for a draft only: its elements keep their colours. */
export interface StoredBase {
  version: StoryboardVersion;
  answer: string | null;
  project?: Project | null;
}

/** The base assembled again as what it is; null when it cannot be. */
function updateBase({ version, answer, project = null }: StoredBase, input: SideInput): UpdateBase | null {
  if (versionKind(version) === 'storyboard') return baseSide(input, answer);
  const { font, layout } = input;
  return project === null ? null : draftSide(answer, segmentsOf(input), project, { font, ...(layout === undefined ? {} : { layout }) });
}

const isDraftPlan = ({ run }: Pick<UpdatePlan, 'run'>): boolean => run.mode === 'animated';

/** The scenes of the base; for one from before versions stored them, matched with the document's. */
export function baseScenes(doc: StoryboardDoc, version: StoryboardVersion, project: Project): VersionScene[] {
  const scenes = scenesOfVersion(version, project) ?? [];
  if (version.scenes !== undefined) return scenes;
  const { bySceneId } = matchScenes(doc.scenes, scenes, version.input.script.segments);
  const idOf = new Map([...bySceneId].map(([sceneId, scene]) => [scene, sceneId]));
  return scenes.map((scene) => ({ ...scene, sceneId: idOf.get(scene) ?? null }));
}

/**
 * The scenes whose voice an update takes its seconds from: an id the version does not have is found by its words, as
 * `versionVoice` finds it for *Review*. For the seconds only: what the version stores keeps its ids.
 */
export function spokenScenes(doc: StoryboardDoc, { scenes, run }: Pick<UpdatePlan, 'scenes' | 'run'>): VersionScene[] {
  const { bySceneId } = matchScenes(doc.scenes, scenes, run.segments);
  const idOf = new Map([...bySceneId].map(([sceneId, scene]) => [scene, sceneId]));
  return scenes.map((scene) => ({ ...scene, sceneId: scene.sceneId ?? idOf.get(scene) ?? null }));
}

/** The settings of a run on a stored storyboard: when the model chooses the colours, in the theme its key frames are drawn in. */
export function settingsOn(settings: RunSettings, chosen: Pick<StoryboardSettings, 'themeId'>, look: VersionLook): RunSettings {
  const theme = themeFor(chosen, look);
  const { theme: _theme, ...guide } = settings.guide;
  return { ...settings, theme, guide: theme === null ? guide : { ...guide, theme } };
}

/** The author's scenes as the request and the checks name them. */
const sceneNotesOf = (scenes: readonly VersionScene[]): SceneNote[] => scenes.map(({ title, shows, first, last }) => ({ title, description: shows, first, last }));

/**
 * Pure. An update keeps the words and the layouts of the version it starts from, whatever the script and the format say now. `base`: what
 * `readVersion` gave, null when none. `settings`: `runSettings(doc)`, model override applied by the route.
 */
export function planUpdate(
  doc: StoryboardDoc,
  settings: RunSettings,
  basedOn: string,
  base: StoredBase | null,
): PlanResult {
  if (base === null) return refuse(404, 'No such version.');
  const name = versionNameIn(doc.versions)(basedOn);
  const isDraft = versionKind(base.version) === 'animated';
  const input = baseInput(base.version, settings.font);
  const { segments, layout } = input;
  const side = updateBase(base, input);
  if (side === null) return refuse(400, `Version ${name} can no longer be read as ${isDraft ? 'an animated draft' : 'a storyboard'}, so it cannot be updated.`);
  const scenes = baseScenes(doc, base.version, side.project);
  const tooLarge = storySizeError(segments.length, scenes.length);
  if (tooLarge !== null) return refuse(400, tooLarge);
  const { request, noteIds } = updateRequestOf(doc.notes, doc.approvals, basedOn, side.sheet);
  if (request.notes.length === 0) return refuse(400, `Version ${name} has no notes: write a note first.`);
  // The record of an update keeps at most this many: refused here, before the paid run, not when its version is kept.
  if (request.notes.length > MAX_UPDATE_ITEMS) {
    return refuse(400, `Version ${name} has ${request.notes.length} notes; one update takes at most ${MAX_UPDATE_ITEMS}. Delete some first.`);
  }
  const fault = updateRequestFaults(side.sheet, request)[0] ?? noteOriginFaults(side, request)[0];
  if (fault !== undefined) return refuse(400, fault);
  const notes = noteIds.map((id) => doc.notes.find((note) => note.id === id)).filter((note): note is StoryboardNote => note !== undefined);
  const fixed = fixedInputOf(side.sheet, request);
  if (leavesNoFrameFree(fixed, side.sheet)) return refuse(400, NOTHING_FREE);
  const earlier = earlierNotes(doc.versions, basedOn, side.sheet, { request, fixed });
  const sent = earlier.length > 0 ? { ...request, earlier } : request;
  const run: StoryboardRun = {
    mode: isDraft ? 'animated' : 'key-frames',
    segments,
    scenes: sceneNotesOf(scenes),
    ...(layout === undefined ? {} : { layout }),
    ...settingsOn(settings, doc.settings, lookOfVersion(base.version, side.project)),
  };
  return { ok: true, plan: { run, scenes, basedOn, base: side, notes, request: sent, fixed } };
}

const LAYOUT_LINE =
  'The author sets the layouts in the script, not you: when a note asks for another place or size of the speaker, or none, list it in "notApplied" and say that the layout is set under Script.';

/** The user turn after the base answer. */
export function updateText(plan: UpdatePlan): string {
  const request = keyFramesUpdateRequest(plan.base, plan.request, plan.fixed, { isDraft: isDraftPlan(plan) });
  return plan.run.layout === undefined ? request : `${request}\n\n${LAYOUT_LINE}`;
}

/** [system, user (script request), assistant (base.answerText), user (keyFramesUpdateRequest)]. */
export function updateMessages(plan: UpdatePlan, prompt: StoryboardPrompt): ChatMessage[] {
  return [
    { role: 'system', content: prompt.system },
    { role: 'user', content: prompt.user },
    { role: 'assistant', content: plan.base.answerText },
    { role: 'user', content: updateText(plan) },
  ];
}

const RETRY_LINE =
  'Nothing of your last answer was taken over. Fix the faults and send all your changes to the storyboard you are updating again, also those without a fault: the new and changed entries only, each complete, "remove" when something goes, and "notApplied". A fault can name an entry you did not send: then change what causes it, or send that entry too. Answer with the JSON object, nothing else.';

/** The user turn after an update answer with faults. The server keeps no state: every answer is checked against the base, so all changes are asked for again. */
export const updateRetryNote = (faults: readonly string[], isDraft = false): string => `## Faults of your last answer\n\n${faults.join('\n')}\n\n${isDraft ? inStoryWords(RETRY_LINE) : RETRY_LINE}`;

/** The prompt as the model read it, the two turns after the script request written into `user`. */
export function updatePromptRecord(plan: UpdatePlan, prompt: StoryboardPrompt): PromptRecord {
  const user = `${prompt.user}\n\n--- assistant: the answer of ${plan.basedOn} ---\n${plan.base.answerText}\n\n--- user ---\n${updateText(plan)}`;
  return { guideVersion: prompt.version, system: prompt.system, user };
}

/** The reason kept for a note the model neither carried out nor listed in `notApplied`. */
export const NO_REASON = 'Not carried out, and the model gave no reason.';
/** Why an answer that changed nothing is not kept, when some note is neither carried out nor listed in `notApplied` (with none listed, `ignoredNotes` says it). */
export const NOTHING_TO_KEEP = 'Nothing changed, so there is no update to keep. Carry out the notes that can be carried out.';

/** The model's entries and, for each note it ignored without listing it, one made by code; in note order. */
function notAppliedWith(plan: UpdatePlan, listed: readonly NotAppliedNote[], ignored: readonly string[]): NotAppliedNote[] {
  const made: NotAppliedNote[] = ignored.map((note) => ({ note, partly: false, reason: NO_REASON }));
  const order = (entry: NotAppliedNote): number => plan.request.notes.findIndex((note) => note.handle === entry.note);
  return [...listed, ...made].sort((a, b) => order(a) - order(b));
}

/** An update answer read, merged into the base, assembled and compared with it; or the faults that kept it from being assembled. */
type Reading =
  | { kind: 'unread'; faults: string[] }
  | {
      kind: 'read';
      notApplied: NotAppliedNote[];
      /** Of the field `notApplied`, then of the merge: sent back, but they do not stop the build. */
      answerFaults: string[];
      answerText: string;
      checked: { project: Project; sheet: KeyFramesSheet; faults: string[] };
      fixedFaults: string[];
      ignored: { faults: string[]; handles: string[] };
      toCheck: string[];
      isChanged: boolean;
    };

/**
 * The comparison without the changes a fixed frame may have (its hint and its title): they are allowed, but they do not
 * carry out a note, so an answer whose only changes are those counts as one that changed nothing.
 */
function withoutFreeChanges(comparison: KeyFramesComparison, fixedFrames: readonly string[]): KeyFramesComparison {
  const frames = comparison.frames.map((frame) => {
    if (!fixedFrames.includes(frame.frameId) || frame.change !== 'changed') return frame;
    const differences = frame.differences.filter((difference) => difference.kind !== 'hint' && difference.kind !== 'title');
    return { ...frame, change: differences.length === 0 ? ('same' as const) : frame.change, differences };
  });
  return { ...comparison, frames };
}

/** The merged answer with every check of what it is; the author's scenes stop it. */
function checkMerged({ run, base }: UpdatePlan, answer: unknown): { project: Project | null; sheet: KeyFramesSheet | null; faults: string[] } {
  const options = { scenes: run.scenes, isKnownIcon, font: run.font, theme: run.theme, ...(run.layout === undefined ? {} : { layout: run.layout }) };
  if (run.mode === 'key-frames') return checkKeyFramesValue(answer, segmentsOf(run), STORY_ID, options);
  return checkDraftValue({ ...base, requirePanelTypes: base.requirePanelTypes ?? true }, answer, segmentsOf(run), options);
}

/**
 * The faults an update has to answer for. A draft can be older than some checks: a fault its base has as well would
 * be sent back in every round, also when it is in a frame that must not change, so it is left out. So is a silence
 * before a frame with a note of its own: a slower move into it is what the author can ask for. And one before a frame
 * that came back the same, move and all: the clock's rounding alone can carry it over the limit.
 */
function faultsToSend(plan: UpdatePlan, base: unknown, faults: readonly string[], { frames }: KeyFramesComparison): string[] {
  if (!isDraftPlan(plan) || faults.length === 0) return [...faults];
  const noted = plan.request.notes.flatMap(({ scope, target = '' }) => (scope === 'frame' ? [target] : []));
  const isLeftOut = new Set([...noted, ...frames.filter(({ change }) => change === 'same').map(({ frameId }) => frameId)]);
  const asked = faults.filter((fault) => !isLeftOut.has(silenceBefore(fault)?.replace(/--step-\d+$/, '') ?? ''));
  return capFaults(newFaults(checkMerged(plan, base).faults, asked));
}

/** The model answers with its changes: they are merged into the base (never into an earlier answer of the run), and the checks see the whole storyboard. */
function readUpdate(plan: UpdatePlan, answer: string): Reading {
  const parsed = readAnswer(answer);
  if (parsed === null) return { kind: 'unread', faults: [NO_JSON] };
  const isDraft = isDraftPlan(plan);
  const split = splitUpdateAnswer(parsed, plan.request);
  const base = parseAnswer(plan.base.answerText);
  const merged = mergeUpdateAnswer(base, split.answer, { isDraft });
  const answerFaults = [...split.faults, ...merged.faults];
  if (merged.answer === null) return { kind: 'unread', faults: answerFaults };
  const { run } = plan;
  const checked = checkMerged(plan, merged.answer);
  if (checked.project === null || checked.sheet === null) return { kind: 'unread', faults: [...answerFaults, ...checked.faults] };
  const after: KeyFramesSide = { project: checked.project, sheet: checked.sheet };
  const options: KeyFramesCompareOptions = { palette: run.theme === null, ...(isDraft ? { moves: true, writtenMove: writtenMoveInto(base) } : {}) };
  const compared = compareKeyFrames(plan.base, after, options);
  const comparison = withoutFreeChanges(isDraft ? withoutEngineMoves(compared, base, merged.answer) : compared, plan.fixed.frames);
  const ignored = ignoredNotes(plan.base, comparison, plan.request, split.notApplied);
  const notApplied = [...split.notApplied.map((entry) => entry.note), ...ignored.handles];
  const isWrittenAlike = writtenAlike(base, merged.answer);
  return {
    kind: 'read',
    notApplied: split.notApplied,
    answerFaults,
    answerText: JSON.stringify(merged.answer),
    checked: { project: checked.project, sheet: checked.sheet, faults: faultsToSend(plan, base, checked.faults, compared) },
    fixedFaults: fixedFrameFaults(plan.base, after, plan.fixed, { ...options, isWrittenAlike }),
    ignored,
    toCheck: notesToCheck(plan.base, after, { request: plan.request, fixed: plan.fixed, notApplied }, options),
    isChanged: keyFramesChanged(comparison),
  };
}

/** Product owner, 2026-12-19: an answer that changed nothing and lists every note in a `notApplied` that reads is right; the run stops there and keeps nothing. */
type Read = Extract<Reading, { kind: 'read' }>;
const isStop = (plan: UpdatePlan, reading: Read): boolean =>
  !reading.isChanged &&
  reading.answerFaults.length === 0 &&
  plan.request.notes.every((note) => reading.notApplied.some((entry) => entry.note === note.handle));

/** The notes, by doc id, with the model's reasons, when an answer changed nothing and said why for every note; null otherwise, also for an answer that cannot be checked. */
export function stoppedNotApplied(plan: UpdatePlan, answer: string): VersionNotApplied[] | null {
  try {
    const reading = readUpdate(plan, answer);
    return reading.kind === 'read' && isStop(plan, reading) ? notAppliedOf(plan, reading.notApplied) : null;
  } catch {
    // The round of this answer has the fault already.
    return null;
  }
}

/**
 * One update answer checked: `readAnswer` → `splitUpdateAnswer` → `mergeUpdateAnswer` into the base (its faults are
 * sent back, but do not stop the build) → the author's scenes (stops) and assembly of the merged storyboard
 * (`checkKeyFramesValue`) → `fixedFrameFaults` (any: nothing built; the palette counts when the theme is the model's)
 * → `ignoredNotes`. Nothing is built either when nothing changed; when it also lists every note, there are no faults,
 * so the run stops (`stoppedNotApplied` gives the reasons). A note ignored without a reason is kept as not applied with
 * `NO_REASON`; one whose part came back the same is named in `toCheck`, which is no fault. The value drawn in the theme.
 */
export function checkUpdateAnswer(plan: UpdatePlan, answer: string): Checked<UpdateResult> {
  const reading = readUpdate(plan, answer);
  if (reading.kind === 'unread') return { value: null, faults: reading.faults };
  if (isStop(plan, reading)) return { value: null, faults: [] };
  const { answerFaults, answerText, checked, fixedFaults, ignored, toCheck, isChanged } = reading;
  const nothingToKeep = !isChanged && reading.notApplied.length > 0 ? [NOTHING_TO_KEEP] : [];
  const faults = [...answerFaults, ...checked.faults, ...fixedFaults, ...ignored.faults, ...nothingToKeep];
  if (fixedFaults.length > 0 || !isChanged) return { value: null, faults };
  const notApplied = notAppliedWith(plan, reading.notApplied, ignored.handles);
  const value: UpdateResult = { project: withThemePreset(checked.project, plan.run.theme), sheet: checked.sheet, answerText, notApplied, toCheck };
  return { value, faults };
}

/** The entries of `notApplied` by the doc id of their note. */
export function notAppliedOf(plan: UpdatePlan, notApplied: readonly NotAppliedNote[]): VersionNotApplied[] {
  return notApplied.flatMap((entry) => {
    const index = plan.request.notes.findIndex((note) => note.handle === entry.note);
    const note = plan.notes[index];
    return note === undefined ? [] : [{ noteId: note.id, partly: entry.partly, reason: entry.reason }];
  });
}

/** The doc ids of the notes to check. */
const toCheckOf = (plan: UpdatePlan, handles: readonly string[]): string[] =>
  plan.request.notes.flatMap((note, index) => (handles.includes(note.handle) ? (plan.notes[index]?.id ?? []) : []));

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

/** `Update of <v>: <n> note(s); fixed: <k> key frame(s), <m> key visual(s).` */
function updateNote(plan: UpdatePlan): string {
  const { fixed } = plan;
  return `Update of ${plan.basedOn}: ${plural(plan.notes.length, 'note')}; fixed: ${plural(fixed.frames.length, 'key frame')}, ${plural(fixed.keyVisuals.length, 'key visual')}.`;
}

export interface UpdateVersionArgs extends Omit<NewVersionArgs, 'built' | 'run'> {
  plan: UpdatePlan;
  built: Built<UpdateResult>;
}

/**
 * The version to keep: as a created one's (`newVersionOf`: format 'key-frames', or 'v3' for a draft, which stays one), of mode `update`, with its note,
 * prompt record and `update` record. Its answer is the merged storyboard (`answerText`), not the model's changes: the
 * next update starts from it.
 */
export function newUpdateVersionOf(args: UpdateVersionArgs): NewVersion {
  const { plan, built, ...rest } = args;
  const made = newVersionOf({ ...rest, run: plan.run, built });
  const toCheck = toCheckOf(plan, built.value.toCheck);
  const scenes = scenesInProject(plan.scenes, built.value.project, plan.run.segments.length);
  return {
    ...made,
    mode: 'update',
    basedOn: plan.basedOn,
    answer: built.value.answerText,
    input: { ...made.input, note: updateNote(plan) },
    prompt: updatePromptRecord(plan, args.prompt),
    update: { notes: plan.notes, fixed: plan.fixed, notApplied: notAppliedOf(plan, built.value.notApplied), ...(toCheck.length > 0 ? { toCheck } : {}) },
    ...(scenes !== undefined ? { scenes } : {}),
  };
}
