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

/**
 * The scenes ticked, in the order of the script. A choice made on another storyboard does not count. `isDraft`: the base
 * is an animated draft, of which a run keeps nothing, so one new or changed scene ticks them all at first.
 */
export function tickedScenes(rows: readonly CreateSceneRow[], baseId: string | null, choice: TickChoice | null, isDraft = false): CreateSceneRow[] {
  const isAll = isDraft && rows.some((row) => canTick(row) && isTickedAtFirst(row));
  const ticks = new Map(Object.entries(choice?.baseId === baseId ? (choice?.ticks ?? {}) : {}));
  return rows.filter((row) => canTick(row) && (ticks.get(row.sceneId) ?? (isAll || isTickedAtFirst(row))));
}

/** The choice with some ticks set; starts anew when it was made on another storyboard. */
export function withTicks(choice: TickChoice | null, baseId: string | null, ticks: Readonly<Record<string, boolean>>): TickChoice {
  return { baseId, ticks: { ...(choice?.baseId === baseId ? choice.ticks : {}), ...ticks } };
}

/** An animated draft a run starts from. */
export interface DraftBase {
  id: string;
  /** The newest storyboard whose key frames a run for single scenes can keep; null: there is none. */
  keepsInstead: string | null;
}

/** What a run with the ticked scenes would make, and what of the storyboard stays. */
export interface RunOutlook {
  /** Ids of the scenes to make, in the order of the script. */
  sceneIds: string[];
  segments: number;
  /** The story has another shape than the storyboard: nothing of it can be kept. */
  shape: ShapeChange | null;
  /** The base when it is an animated draft: its pictures are no key frames to keep (ADR-022). Null: it is none. */
  draft: DraftBase | null;
  /** Only when nothing can be kept, with another shape or on a draft: numbers of the scenes with words that are not ticked. */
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

/** `shape`: how the shape of the story differs from that of the storyboard; null: not at all, or there is no storyboard. `draft`: the base, when it is an animated draft. */
export function runOutlook(rows: readonly CreateSceneRow[], ticked: readonly CreateSceneRow[], removed: number, shape: ShapeChange | null = null, draft: DraftBase | null = null): RunOutlook {
  const canKeep = shape === null && draft === null;
  const isMade = new Set(ticked.map(({ sceneId }) => sceneId));
  const others = rows.filter(({ sceneId }) => !isMade.has(sceneId));
  const kept = canKeep ? others.filter(({ status }) => (status?.made ?? null) !== null) : [];
  return {
    sceneIds: ticked.map(({ sceneId }) => sceneId),
    segments: ticked.reduce((sum, { status }) => sum + (status?.segments ?? 0), 0),
    shape,
    draft,
    notMade: canKeep ? [] : numbersOf(others.filter(canTick)),
    kept: kept.length,
    keptOld: numbersOf(kept.filter(hasOldWords)),
    keptLayout: numbersOf(kept.filter(({ status }) => status?.changes.includes('layout') ?? false)),
    approved: numbersOf(ticked.filter(({ status }) => (status?.approved ?? 0) > 0)),
    noted: numbersOf(ticked.filter(({ status }) => (status?.notes ?? 0) > 0)),
    removed,
  };
}
