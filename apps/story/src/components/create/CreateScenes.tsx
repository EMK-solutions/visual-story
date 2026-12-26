'use client';

import { useDeferredValue, useRef } from 'react';
import type { Project } from '@visual-flow/story-core';
import { CreateSceneItem } from './CreateSceneItem';
import { TEXT_BUTTON } from './option-card';
import { PAGE_BUTTON } from './page-field';
import { canTick } from './scene-ticks';
import type { CreateScenesState } from './use-create-scenes';

export interface CreateScenesProps {
  list: CreateScenesState;
  onScript: () => void;
}

/** *New and changed*, *All* and *None*: only those that make sense here. */
function TickButtons({ list }: Pick<CreateScenesProps, 'list'>) {
  const isLoading = list.status === 'loading';
  const hasSeveral = list.rows.filter(canTick).length > 1;
  const buttons = [
    ...(list.isKnown ? [{ label: 'New and changed', onClick: list.tickNewAndChanged }] : []),
    ...(hasSeveral ? [{ label: 'All', onClick: () => list.tickAll(true) }, { label: 'None', onClick: () => list.tickAll(false) }] : []),
  ];
  return (
    <div className="flex flex-wrap gap-x-4">
      {buttons.map(({ label, onClick }) => (
        <button key={label} type="button" disabled={isLoading} onClick={onClick} className={`${TEXT_BUTTON} disabled:cursor-not-allowed disabled:opacity-50`}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** The scenes of the script in order, each with what the storyboard has of it, and a tick for the next run. */
export function CreateScenes({ list, onScript }: CreateScenesProps) {
  const { rows, status, message, retry } = list;
  // The stills are drawn after the page.
  const still = useDeferredValue<Project | null>(list.project, null);
  const tickedIds = new Set(list.ticked.map(({ sceneId }) => sceneId));
  const heading = useRef<HTMLHeadingElement>(null);
  // The button goes away while the version is read again.
  const tryAgain = () => {
    heading.current?.focus();
    retry();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 ref={heading} tabIndex={-1} className="rounded outline-none focus-visible:ring-2 focus-visible:ring-slate-500 text-[22px] leading-tight font-semibold text-slate-900">
          Which scenes need key frames?
        </h2>
        <TickButtons list={list} />
      </div>
      {message === null ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-amber-800">
            {message}
          </p>
          <button type="button" onClick={tryAgain} className={PAGE_BUTTON}>
            Try again
          </button>
        </div>
      )}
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
            <CreateSceneItem key={row.sceneId} row={row} still={still} status={status} isTicked={tickedIds.has(row.sceneId)} onTick={list.onTick} />
          ))}
        </ol>
      )}
    </div>
  );
}
