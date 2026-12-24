'use client';

import { useDeferredValue, useMemo, useRef } from 'react';
import { draftReport, type DraftScene } from '@/lib/scene-draft';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { beforeMakeWords, draftTotalsWords, makeWords, MAKING } from './draft-words';
import { PRIMARY_BUTTON } from './page-field';
import { useAfterPress } from './use-after-press';
import type { SceneDraftState } from './use-scene-draft';
import { useLostFocus } from './use-lost-focus';

export interface DraftFooterProps {
  /** With the words that are being typed: what they lead to is said before the field is left. */
  drafted: readonly DraftScene[];
  /** The scenes of the story, which stay. */
  existing: readonly StoryboardScene[];
  sceneDraft: Pick<SceneDraftState, 'isMaking' | 'message' | 'notKept'>;
  /** What is shown is being read again. */
  isOutdated: boolean;
  onMake: () => void;
}

/** Always in sight under the new scenes: how much they are, what is wrong with them, and the button that makes them. */
export function DraftFooter({ drafted, existing, sceneDraft, isOutdated, onMake }: DraftFooterProps) {
  const { isMaking, message } = sceneDraft;
  const notKept = useAfterPress(sceneDraft.notKept);
  const box = useRef<HTMLDivElement>(null);
  const onFocus = useLostFocus(box);
  // It cuts all words again, so it may come a little after a letter in a title.
  const reported = useDeferredValue(drafted);
  const { faults, hints } = useMemo(() => draftReport(reported, existing), [reported, existing]);
  if (drafted.length === 0) return null;
  const problems = message === null || faults.includes(message) ? faults : [...faults, message];
  return (
    <div ref={box} role="group" aria-label="Make scenes" tabIndex={-1} onFocus={onFocus} className="sticky bottom-0 z-10 review-wide:-bottom-7 flex flex-col gap-1.5 border-t border-slate-300 bg-white py-3 outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
      {problems.map((problem) => (
        <p key={problem} role="alert" className="text-sm text-amber-800">
          {problem}
        </p>
      ))}
      {notKept === null ? null : (
        <p role="status" className="text-sm text-amber-800">
          {notKept}
        </p>
      )}
      {hints.map((hint) => (
        <p key={hint} className="text-sm text-slate-700">
          {hint}
        </p>
      ))}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-sm text-slate-700 tabular-nums">{draftTotalsWords(drafted)}</span>
        <button type="button" disabled={isMaking || isOutdated || faults.length > 0} onClick={onMake} className={PRIMARY_BUTTON}>
          {isMaking ? MAKING : makeWords(drafted.length)}
        </button>
      </div>
      <p className="text-[13px] text-slate-600">{beforeMakeWords(drafted.length, existing.length)}</p>
    </div>
  );
}
