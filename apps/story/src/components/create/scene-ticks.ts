import type { StoryboardSettings, StoryboardVersion } from '@/lib/storyboard-doc';
import type { ShapeChange } from './change-words';
import type { CreateSceneRow } from './create-scenes';

/** Which scenes of the *Create* page are ticked, and what a run with them would do. Pure. */

/** What the author ticked or unticked, on one storyboard. `baseId`: the storyboard the runs start from; null: none yet. */
export interface TickChoice {
  baseId: string | null;
  /** By scene id; a scene that is not here has the tick of its state. */
  ticks: Readonly<Record<string, boolean>>;
}

/** New scenes and scenes with a changed script, layout or shape. Nothing for a scene whose state is not known. */
export function isTickedAtFirst({ status }: CreateSceneRow): boolean {
  return status?.state === 'no-key-frames' || status?.state === 'script-changed';
}

/** It has words. */
export const canTick = (row: CreateSceneRow): boolean => row.first !== '';

/** The scenes ticked, in the order of the script. A choice made on another storyboard does not count. */
export function tickedScenes(rows: readonly CreateSceneRow[], baseId: string | null, choice: TickChoice | null): CreateSceneRow[] {
  const ticks = new Map(Object.entries(choice?.baseId === baseId ? (choice?.ticks ?? {}) : {}));
  return rows.filter((row) => canTick(row) && (ticks.get(row.sceneId) ?? isTickedAtFirst(row)));
}

/** The choice with some ticks set; starts anew when it was made on another storyboard. */
export function withTicks(choice: TickChoice | null, baseId: string | null, ticks: Readonly<Record<string, boolean>>): TickChoice {
  return { baseId, ticks: { ...(choice?.baseId === baseId ? choice.ticks : {}), ...ticks } };
}

/** What a run with the ticked scenes would make, and what of the storyboard stays. */
export interface RunOutlook {
  /** Ids of the scenes to make, in the order of the script. */
  sceneIds: string[];
  segments: number;
  /** The story has another shape than the storyboard: nothing of it can be kept. */
  shape: ShapeChange | null;
  /** Only with another shape: numbers of the scenes with words that are not ticked. */
  notMade: number[];
  /** Scenes that have key frames and are not ticked, whatever their state: the server keeps them. */
  kept: number;
  /** Numbers of kept scenes whose words are not those of the script now. */
  keptOld: number[];
  /** Numbers of kept scenes whose layout is not the one they have now. */
  keptLayout: number[];
  /** Numbers of ticked scenes with approved key frames, and with notes. */
  approved: number[];
  noted: number[];
  /** Scenes of the storyboard that the script no longer has. */
  removed: number;
}

const numbersOf = (rows: readonly CreateSceneRow[]): number[] => rows.map(({ number }) => number);

/** Its words or its description are not those of the script now. */
const hasOldWords = ({ status }: CreateSceneRow): boolean => status?.state === 'no-words' || (status?.changes.some((kind) => kind === 'words' || kind === 'shows') ?? false);

/** `shape`: how the shape of the story differs from that of the storyboard; null: not at all, or there is no storyboard. */
export function runOutlook(rows: readonly CreateSceneRow[], ticked: readonly CreateSceneRow[], removed: number, shape: ShapeChange | null = null): RunOutlook {
  const isMade = new Set(ticked.map(({ sceneId }) => sceneId));
  const others = rows.filter(({ sceneId }) => !isMade.has(sceneId));
  const kept = shape === null ? others.filter(({ status }) => (status?.made ?? null) !== null) : [];
  return {
    sceneIds: ticked.map(({ sceneId }) => sceneId),
    segments: ticked.reduce((sum, { status }) => sum + (status?.segments ?? 0), 0),
    shape,
    notMade: shape === null ? [] : numbersOf(others.filter(canTick)),
    kept: kept.length,
    keptOld: numbersOf(kept.filter(hasOldWords)),
    keptLayout: numbersOf(kept.filter(({ status }) => status?.changes.includes('layout') ?? false)),
    approved: numbersOf(ticked.filter(({ status }) => (status?.approved ?? 0) > 0)),
    noted: numbersOf(ticked.filter(({ status }) => (status?.notes ?? 0) > 0)),
    removed,
  };
}

/** Whether style or pace (preset or own text) differ from those the version was made with; false without a guide record. */
export function isStyleOrPaceNew({ style, pace }: Pick<StoryboardSettings, 'style' | 'pace'>, { input }: StoryboardVersion): boolean {
  const isNew = (name: string, { presetId, text }: { presetId: string; text?: string }): boolean => {
    const made = input.guide?.params.find((param) => param.name === name);
    return made !== undefined && (made.preset !== presetId || (made.text ?? '').trim() !== (text ?? '').trim());
  };
  return isNew('style', style) || isNew('pace', pace);
}
