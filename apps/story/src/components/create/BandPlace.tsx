'use client';

import { frameGrid } from './frame-grid';
import { sceneCard } from './scene-card';
import { UNTITLED, placeWords, type ScenePlace } from './review-scenes';

export interface BandPlaceProps {
  place: ScenePlace;
  isCurrent: boolean;
  /** In the grid of all frames; else in the band. */
  isInGrid?: boolean;
  /** The story is vertical. */
  isPortrait: boolean;
  onOpen: (sceneId: string) => void;
}

/** A scene of the script without key frames: its title and one dashed tile that opens its place. */
export function BandPlace({ place, isCurrent, isInGrid = false, isPortrait, onOpen }: BandPlaceProps) {
  const { sceneId, title } = place;
  const words = placeWords(place);
  const name = `${title === UNTITLED ? title : `Scene ${title}`}, ${words.charAt(0).toLowerCase()}${words.slice(1)}`;
  const tile = (
    <button
      type="button"
      aria-label={name}
      aria-current={isCurrent ? 'true' : undefined}
      onClick={() => onOpen(sceneId)}
      className={`flex w-full flex-col gap-1 rounded-md bg-white p-1 text-left focus-visible:outline-2 ${isCurrent ? 'ring-2 ring-slate-900' : 'ring-1 ring-slate-200 hover:ring-slate-400'}`}
    >
      <span className={`still-shape block ${isPortrait && !isInGrid ? 'mx-auto w-2/3' : 'w-full'} rounded border border-dashed border-slate-500`} />
      <span className="px-1 text-xs text-slate-700">{words}</span>
    </button>
  );
  if (isInGrid) {
    return (
      <div className={`space-y-2 p-3 ${sceneCard(false)}`}>
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <div className={frameGrid(isPortrait)}>{tile}</div>
      </div>
    );
  }
  return (
    <section aria-label={title} data-current={isCurrent ? '' : undefined} className={`w-40 shrink-0 space-y-2 p-2 review-wide:w-auto ${sceneCard(isCurrent)}`}>
      <p className="px-1 text-sm font-semibold break-words text-slate-900">
        {title}
      </p>
      {tile}
    </section>
  );
}
