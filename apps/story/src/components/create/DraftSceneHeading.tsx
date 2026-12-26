import { memo } from 'react';
import { SCENE_LIMITS } from '@/lib/storyboard-doc';
import { joinWords, sceneLengthWords } from './draft-words';
import { LimitedField } from './LimitedField';
import { TEXT_BUTTON } from './option-card';
import { PAGE_FIELD } from './page-field';
import type { DraftActions } from './use-draft-actions';
import { draftTarget } from './use-draft-focus';

export interface DraftSceneHeadingProps {
  sceneId: string;
  /** On this page, from 1. */
  number: number;
  title: string;
  seconds: number;
  words: number;
  /** It has a sound. */
  canPlay: boolean;
  isPlaying: boolean;
  isLocked: boolean;
  /** Always the same object. */
  actions: DraftActions;
}

/** The top of a new scene: hear it, its title, how long it is, and *Join* with the one before. Remembered, so that a letter in a title draws one of them. */
export const DraftSceneHeading = memo(function DraftSceneHeading({ sceneId, number, title, seconds, words, canPlay, isPlaying, isLocked, actions }: DraftSceneHeadingProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {canPlay ? (
        <button type="button" aria-label={`${isPlaying ? 'Stop' : 'Play'} scene ${number}`} onClick={() => actions.playScene(sceneId)} className="size-[34px] rounded-md text-sm text-slate-700 hover:bg-slate-100">
          <span aria-hidden>{isPlaying ? '■' : '▶'}</span>
        </button>
      ) : null}
      <h3 className="text-sm font-semibold whitespace-nowrap text-slate-900">{`Scene ${number}`}</h3>
      <div className="relative flex min-w-40 flex-1 flex-col">
        <LimitedField
          kind="input"
          label={`Title of scene ${number}`}
          data-draft={draftTarget.title(sceneId)}
          className={`${PAGE_FIELD} min-h-9 w-full text-[15px] font-semibold`}
          limit={SCENE_LIMITS.title}
          placeholder="Title"
          disabled={isLocked}
          value={title}
          onChange={(next) => actions.setTitle(sceneId, next)}
        />
      </div>
      <span className="text-[13px] text-slate-600 tabular-nums">{sceneLengthWords(seconds, words)}</span>
      {number === 1 ? null : (
        <button type="button" disabled={isLocked} onClick={() => actions.join(sceneId)} className={`${TEXT_BUTTON} disabled:cursor-not-allowed disabled:opacity-40`}>
          {joinWords(number)}
        </button>
      )}
    </div>
  );
});
