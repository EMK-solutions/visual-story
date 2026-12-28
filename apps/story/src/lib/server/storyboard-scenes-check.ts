import { capFaults, fixedFrameFaults, mergeSceneRun, newFaults, settleJoints, silenceBefore, withThemePreset, writtenAlike, writtenMoveInto, type KeyFramesSide } from '@visual-flow/story-core';
import type { Checked } from './agent-rounds';
import { checkDraftValue, type DraftCheck } from './draft-side';
import { isKnownIcon } from './icons';
import { checkKeyFramesValue } from './key-frames-story';
import { NO_JSON, readAnswer } from './storyboard-corrections';
import type { StoryboardResult } from './storyboard-run';
import { withoutUnusedVisuals, type ScenesPlan } from './storyboard-scenes-run';
import { segmentsOf, STORY_ID } from './storyboard-update';

/** One answer of a run of scenes (`storyboard-scenes-run.ts`): merged into the kept scenes, checked as a whole storyboard, and nothing built when a kept key frame changed. */

export interface ScenesResult extends StoryboardResult {
  /** The whole storyboard as it is kept: the kept scenes with the new ones merged in. */
  answerText: string;
  /** Faults the kept key frames had before: counted in the version, never sent to the model, as it must not touch them. */
  keptFaults: readonly string[];
}

interface Whole {
  answer: Record<string, unknown>;
  check: DraftCheck;
}

/** The merged storyboard checked, once more when code gave a kept key frame the hint the model left out. */
function checkWhole({ run, sceneRun, draft }: ScenesPlan, merged: Record<string, unknown>): Whole {
  const options = { scenes: run.scenes, isKnownIcon, font: run.font, theme: run.theme, isUncapped: true, ...(run.layout === undefined ? {} : { layout: run.layout }) };
  if (draft !== null) return { answer: merged, check: checkDraftValue(draft, merged, segmentsOf(run), options) };
  const check = (answer: Record<string, unknown>): DraftCheck => checkKeyFramesValue(answer, segmentsOf(run), STORY_ID, options);
  const first = check(merged);
  const settled = first.project === null ? merged : settleJoints(sceneRun, merged, first.project);
  return { answer: settled, check: settled === merged ? first : check(settled) };
}

/** The storyboard with the palette of the kept scenes or with none, never one of this answer: *Apply new look* goes back to the colours the author has seen. */
function withKeptPalette({ answer: { palette } }: ScenesPlan['sceneRun'], answer: Record<string, unknown>): Record<string, unknown> {
  const { palette: _palette, ...rest } = answer;
  return palette === undefined ? rest : { ...rest, palette };
}

/** Whether the project has exactly the scenes the version will name, in their order. */
const hasScenes = (plan: ScenesPlan, { project }: KeyFramesSide): boolean =>
  project.story.sceneIds.length === plan.scenes.length && plan.scenes.every(({ answerSceneId }, index) => answerSceneId === project.story.sceneIds[index]);

/**
 * The faults of the whole that the kept scenes do not have themselves. Of a draft a longer silence before a kept frame
 * is none either, unless the model wrote the move into it: the clock alone can carry it over the limit.
 */
function faultsToSend({ sceneRun, baseFaults, draft }: ScenesPlan, faults: readonly string[]): string[] {
  if (draft === null) return faults.filter((fault) => !baseFaults.includes(fault));
  const joints = new Set(sceneRun.joints.map(({ frameId }) => frameId));
  const isStill = (fault: string): boolean => {
    const frame = silenceBefore(fault)?.replace(/--step-\d+$/, '') ?? '';
    return sceneRun.fixed.frames.includes(frame) && !joints.has(frame);
  };
  return newFaults(baseFaults, faults.filter((fault) => !isStill(fault)));
}

/**
 * `readAnswer` → `mergeSceneRun` into the kept scenes (never into an earlier answer of the run) → `checkKeyFramesValue`
 * → `settleJoints` → `fixedFrameFaults` against the base as it was (any: nothing built). Nothing is built either when
 * its scenes are not those of the run (the faults of the merge say which). The value drawn in the theme. A draft has the
 * checks of a draft (`checkDraftValue`) and its moves compared; its joints have a move from the merge.
 */
export function checkScenesAnswer(plan: ScenesPlan, answer: string): Checked<ScenesResult> {
  const { run, sceneRun, draft } = plan;
  const parsed = readAnswer(answer);
  if (parsed === null) return { value: null, faults: [NO_JSON] };
  const merged = mergeSceneRun(sceneRun, parsed);
  if (merged.answer === null) return { value: null, faults: merged.faults };
  const { answer: whole, check } = checkWhole(plan, withKeptPalette(sceneRun, withoutUnusedVisuals(sceneRun, merged.answer)));
  const toSend = faultsToSend(plan, check.faults);
  const faults = [...merged.faults, ...capFaults(toSend)];
  if (check.project === null || check.sheet === null) return { value: null, faults };
  const after: KeyFramesSide = { project: check.project, sheet: check.sheet };
  const options = { palette: run.theme === null, labels: sceneRun.labels, fixedBy: 'scenes', isWrittenAlike: writtenAlike(sceneRun.answer, whole), ...(draft === null ? {} : { moves: true, writtenMove: writtenMoveInto(sceneRun.answer) }) } as const;
  const fixedFaults = fixedFrameFaults(sceneRun.held, after, sceneRun.fixed, options);
  if (fixedFaults.length > 0 || !hasScenes(plan, after)) return { value: null, faults: [...faults, ...fixedFaults] };
  const keptFaults = check.faults.filter((fault) => !toSend.includes(fault));
  return { value: { project: withThemePreset(check.project, run.theme), sheet: check.sheet, answerText: JSON.stringify(whole), keptFaults }, faults };
}
