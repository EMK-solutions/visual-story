'use client';

import { PAGE_BUTTON } from './page-field';
import { placeWords, type ReviewScript, type ScenePlace } from './review-scenes';

export interface ScenePlaceViewProps extends Pick<ReviewScript, 'onEdit'> {
  /** Absent: the scene cannot be made on its own. */
  onCreate?: ReviewScript['onCreate'];
  place: ScenePlace;
  /** The box of a vertical story is narrow: it keeps enough width for its words and buttons, and ends with the room. */
  isPortrait: boolean;
}

const CREATE = 'min-h-[34px] rounded-md border border-slate-900 bg-slate-900 px-3 text-sm font-medium text-white hover:bg-slate-700';

/** The middle and the panel of step 4 for a scene without key frames: its first words, and the ways to make it or to write it. */
export function ScenePlaceView({ place, isPortrait, onCreate, onEdit }: ScenePlaceViewProps) {
  const { sceneId, title, first } = place;
  return (
    <>
      <section aria-label="Scene without key frames" className="flex min-h-0 min-w-0 flex-col gap-2">
        <h2 title={title} className="h-8 shrink-0 truncate text-base leading-8 font-semibold text-slate-900">
          {title}
        </h2>
        <div className="review-room min-h-0 flex-1">
          <div className={`review-picture ${isPortrait ? 'min-w-[min(100cqw,18rem)]' : ''}`}>
            <div className={`still-shape ${isPortrait ? 'max-h-[100cqh]' : ''} flex w-full flex-col items-center justify-center gap-3.5 rounded-md border border-dashed border-slate-500 p-6 text-center`}>
              <p className="text-[22px] leading-tight font-semibold text-slate-900">{placeWords(place)}</p>
              {first === '' ? null : <p className="line-clamp-3 max-w-[460px] text-base text-slate-700">{first}</p>}
              <div className="flex flex-wrap justify-center gap-2.5">
                {first === '' || onCreate === undefined ? null : (
                  <button type="button" onClick={() => onCreate([sceneId])} className={CREATE}>
                    Create this scene
                  </button>
                )}
                <button type="button" onClick={() => onEdit(sceneId)} className={PAGE_BUTTON}>
                  Edit its script
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section aria-label="Details" className="rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-600">
        <p>Notes can be written once the scene has key frames.</p>
      </section>
    </>
  );
}
