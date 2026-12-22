'use client';

import { useDeferredValue, useMemo, useRef } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardDoc, StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { createSceneRows } from './create-scenes';
import { CreateSceneItem } from './CreateSceneItem';
import { useLoadedBoard } from './loaded-board';
import { PAGE_BUTTON } from './page-field';
import { useStoryboardVersion } from './use-storyboard-version';

export interface CreateScenesProps extends Pick<StoryboardDoc, 'notes' | 'approvals'> {
  storyboardId: string;
  scenes: StoryboardScene[];
  /** The storyboard whose pictures are shown; null: there is none. */
  version: StoryboardVersion | null;
  onScript: () => void;
}

/** The scenes of the script in order, each with what the storyboard has of it. */
export function CreateScenes({ storyboardId, scenes, notes, approvals, version, onScript }: CreateScenesProps) {
  const loaded = useStoryboardVersion(storyboardId, version?.id ?? null);
  const board = useLoadedBoard(loaded);
  const base = version === null ? 'none' : (board ?? 'unknown');
  const { rows } = useMemo(() => createSceneRows(scenes, base, { notes, approvals }), [scenes, base, notes, approvals]);
  // The stills are drawn after the page.
  const still = useDeferredValue<Project | null>(board?.project ?? null, null);
  const heading = useRef<HTMLHeadingElement>(null);
  // The button goes away while the version is read again.
  const tryAgain = () => {
    heading.current?.focus();
    loaded.retry();
  };
  const status = version === null ? 'none' : loaded.status;

  return (
    <div className="flex flex-col gap-3">
      <h2 ref={heading} tabIndex={-1} className="rounded outline-none focus-visible:ring-2 focus-visible:ring-slate-500 text-[22px] leading-tight font-semibold text-slate-900">Every scene gets key frames</h2>
      {version !== null && loaded.status === 'failed' ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-amber-800">
            {loaded.message}
          </p>
          <button type="button" onClick={tryAgain} className={PAGE_BUTTON}>
            Try again
          </button>
        </div>
      ) : null}
      {rows.length === 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-300 bg-white px-5 py-4">
          <p className="text-sm text-slate-600">No scenes yet.</p>
          <button type="button" onClick={onScript} className={PAGE_BUTTON}>
            Go to Script
          </button>
        </div>
      ) : (
        <ol aria-label="Scenes" className="divide-y divide-slate-300 overflow-hidden rounded-lg border border-slate-300 bg-white">
          {rows.map((row) => (
            <CreateSceneItem key={row.sceneId} row={row} still={still} status={status} />
          ))}
        </ol>
      )}
    </div>
  );
}
