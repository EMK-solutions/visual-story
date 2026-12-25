'use client';

import { useCallback, useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { StoryFormat } from '@/lib/story-format';
import type { StoryboardDoc, StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { versionKind } from '@/lib/version-kind';
import { createSceneRows, type CreateSceneRow } from './create-scenes';
import { useLoadedBoard, type LoadedBoard } from './loaded-board';
import { canTick, isTickedAtFirst, tickedScenes, withTicks, type TickChoice } from './scene-ticks';
import { useStoryboardVersion } from './use-storyboard-version';

export interface CreateScenesInput extends Pick<StoryboardDoc, 'notes' | 'approvals'> {
  storyboardId: string;
  scenes: readonly StoryboardScene[];
  format: StoryFormat;
  /** The version the run starts from; null: there is none. */
  version: StoryboardVersion | null;
  choice: TickChoice | null;
  onChoice: (change: (choice: TickChoice | null) => TickChoice | null) => void;
}

/** The scenes of *Create* with their ticks and the storyboard behind them, shared by the list and the panel. */
export interface CreateScenesState {
  /** `none`: there is no storyboard. */
  status: 'none' | 'loading' | 'failed' | 'ready';
  /** Why the storyboard cannot be read. */
  message: string | null;
  retry: () => void;
  board: LoadedBoard | null;
  /** The project the stills are drawn from. */
  project: Project | null;
  rows: CreateSceneRow[];
  removed: number;
  /** Its scenes can be told apart: the states are known. False without a storyboard. */
  isKnown: boolean;
  /** In the order of the script; none while the storyboard loads. */
  ticked: CreateSceneRow[];
  onTick: (sceneId: string, isTicked: boolean) => void;
  /** Every scene with words on, or off. */
  tickAll: (isTicked: boolean) => void;
  /** *New and changed*. */
  tickNewAndChanged: () => void;
}

const NO_ROWS: CreateSceneRow[] = [];

export function useCreateScenes({ storyboardId, scenes, format, notes, approvals, version, choice, onChoice }: CreateScenesInput): CreateScenesState {
  const baseId = version?.id ?? null;
  const loaded = useStoryboardVersion(storyboardId, baseId);
  const board = useLoadedBoard(loaded);
  const base = version === null ? 'none' : (board ?? 'unknown');
  const { rows, removed } = useMemo(() => createSceneRows({ scenes, format }, base, { notes, approvals }), [scenes, format, base, notes, approvals]);
  const status = version === null ? 'none' : loaded.status;
  const isDraft = version !== null && versionKind(version) === 'animated';
  const ticked = useMemo(() => (status === 'loading' ? NO_ROWS : tickedScenes(rows, baseId, choice, isDraft)), [status, rows, baseId, choice, isDraft]);
  const onTick = useCallback((sceneId: string, isTicked: boolean) => onChoice((now) => withTicks(now, baseId, { [sceneId]: isTicked })), [onChoice, baseId]);
  const tickAll = (isTicked: boolean) => onChoice((now) => withTicks(now, baseId, Object.fromEntries(rows.filter(canTick).map(({ sceneId }) => [sceneId, isTicked]))));
  return {
    status,
    message: version !== null && loaded.status === 'failed' ? loaded.message : null,
    retry: loaded.retry,
    board,
    project: board?.project ?? null,
    rows,
    removed,
    isKnown: version !== null && rows.length > 0 && rows.every((row) => row.status !== null),
    ticked,
    onTick,
    tickAll,
    tickNewAndChanged: () => onChoice(() => (isDraft ? withTicks(null, baseId, Object.fromEntries(rows.filter(canTick).map((row) => [row.sceneId, isTickedAtFirst(row)]))) : null)),
  };
}
