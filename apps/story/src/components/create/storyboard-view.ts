import { keyFramesSheet, parseAnswer, readKeyFramesAnswer, stopTime, storylineOutline } from '@visual-flow/story-core';
import type { BlockCopy, BuildingBlock, KeyFrameHint, KeyFramesSheet, KeyVisualUse, Project } from '@visual-flow/story-core';
import { madeBy } from '@/lib/generation-input';
import type { StoryboardVersion } from '@/lib/storyboard-doc';

/** A kept storyboard in the words step 4 shows: scenes with their key frames, and the key visuals. Pure. */

export interface FrameSegmentView {
  number: number;
  text: string;
}

export interface FrameView {
  snapshotId: string;
  /** `<scene>.<frame>`, both from 1: '1.2'. */
  label: string;
  title: string;
  /** The still's time: `stopTime` of the outline beat that shows it. */
  seconds: number;
  segments: FrameSegmentView[];
  isFirst: boolean;
  hint: KeyFrameHint | null;
  /** The hint's `keeps`, each as its key visual's name when it is one's element, else the id. */
  keeps: string[];
}

export interface SceneView {
  sceneId: string;
  number: number;
  title: string;
  frames: FrameView[];
}

export interface KeyVisualView extends KeyVisualUse {
  frameLabels: string[];
}

export interface BlockCopyView extends BlockCopy {
  frameLabels: string[];
}

export interface BlockView {
  block: BuildingBlock;
  /** `block.frames` as labels ('1.2'). */
  frameLabels: string[];
  /** A template block's copies with their frames as labels; [] for an element block. */
  copies: BlockCopyView[];
  /** The `seconds` of the frame of `block.still`; null without a still. */
  stillSeconds: number | null;
}

export interface StoryboardView {
  scenes: SceneView[];
  keyVisuals: KeyVisualView[];
  /** The building blocks in `sheet.blocks` order. */
  blocks: BlockView[];
}

/** The sheet of a saved version: its answer read again, its project's beats. A missing or unreadable answer gives rows without hints and no key visuals. */
export function sheetOfVersion(project: Project, answer: string | null): KeyFramesSheet {
  const parsed = answer === null ? {} : (parseAnswer(answer) ?? {});
  return keyFramesSheet(project, readKeyFramesAnswer(parsed));
}

function segmentViews(project: Project, ids: readonly string[]): FrameSegmentView[] {
  const all = project.speech.segments;
  return ids.flatMap((id) => {
    const position = all.findIndex((segment) => segment.id === id);
    if (position < 0) return [];
    const match = /^s(\d+)$/.exec(id);
    return [{ number: match ? Number(match[1]) : position + 1, text: all[position]?.text ?? '' }];
  });
}

function stopTimes(project: Project): Map<string, number> {
  const times = new Map<string, number>();
  for (const scene of storylineOutline(project).scenes) {
    for (const beat of scene.beats) if (!times.has(beat.snapshotId)) times.set(beat.snapshotId, stopTime(beat));
  }
  return times;
}

export function storyboardView(project: Project, sheet: KeyFramesSheet): StoryboardView {
  const times = stopTimes(project);
  const nameOf = new Map(sheet.keyVisuals.map((visual) => [visual.elementId, visual.name]));
  const scenes: SceneView[] = [];
  sheet.rows.forEach((row, index) => {
    let scene = scenes.find((one) => one.sceneId === row.sceneId);
    if (!scene) {
      scene = { sceneId: row.sceneId, number: scenes.length + 1, title: project.story.scenes[row.sceneId]?.title ?? '', frames: [] };
      scenes.push(scene);
    }
    scene.frames.push({
      snapshotId: row.snapshotId,
      label: `${scene.number}.${scene.frames.length + 1}`,
      title: row.title,
      seconds: times.get(row.snapshotId) ?? 0,
      segments: segmentViews(project, row.segmentIds),
      isFirst: index === 0,
      hint: row.hint,
      keeps: (row.hint?.keeps ?? []).map((id) => nameOf.get(id) ?? id),
    });
  });
  const labelOf = new Map(scenes.flatMap((scene) => scene.frames.map((frame) => [frame.snapshotId, frame.label] as const)));
  const keyVisuals = sheet.keyVisuals.map((visual) => ({ ...visual, frameLabels: visual.frames.flatMap((id) => labelOf.get(id) ?? []) }));
  const labels = (ids: readonly string[]): string[] => ids.flatMap((id) => labelOf.get(id) ?? []);
  const blocks = sheet.blocks.map((block): BlockView => ({
    block,
    frameLabels: labels(block.frames),
    copies: block.kind === 'template' ? block.copies.map((copy) => ({ ...copy, frameLabels: labels(copy.frames) })) : [],
    stillSeconds: block.still === null ? null : (times.get(block.still.snapshotId) ?? 0),
  }));
  return { scenes, keyVisuals, blocks };
}

/** The key frames of an animated draft, which stores no sheet: without its interim pictures, and a picture that comes back stands once, where it is first seen. */
export function draftView(project: Project): StoryboardView {
  const sheet = sheetOfVersion(project, null);
  const seen = new Set(project.story.snapshots.filter((snapshot) => snapshot.kind === 'interim').map(({ id }) => id));
  const rows = sheet.rows.filter(({ snapshotId }) => {
    if (seen.has(snapshotId)) return false;
    seen.add(snapshotId);
    return true;
  });
  return storyboardView(project, { ...sheet, rows });
}

/** 'move + count'. */
export function hintWords(hint: KeyFrameHint): string {
  return hint.moves.join(' + ');
}

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

/** The contrast warnings of a version: words in a meaning colour that show little, for the author's review (none for versions made before they were kept). */
export const contrastWarnings = (version: StoryboardVersion): readonly string[] => version.input.run?.warnings ?? [];

/** 'GPT-6.2 Sol · 2 answers · 41 s · $0.04 · no faults left'; 'GPT-6.2 Sol · new look without a model · no faults left'. */
export function versionMeta(version: StoryboardVersion): string {
  const run = version.input.run;
  const parts = [madeBy(version.input)];
  if (version.mode === 'look') parts.push('new look without a model');
  else if (version.mode === 'copy') parts.push('copied without a model');
  else {
    if (run) parts.push(plural(run.attempts, 'answer', 'answers'));
    parts.push(`${Math.round(version.seconds)} s`);
    if (version.costUsd !== null) parts.push(`$${version.costUsd.toFixed(2)}`);
  }
  if (run) parts.push(run.faults === 0 ? 'no faults left' : `${plural(run.faults, 'fault', 'faults')} left`);
  return parts.join(' · ');
}
