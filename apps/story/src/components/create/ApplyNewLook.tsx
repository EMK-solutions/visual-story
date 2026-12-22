'use client';

import { useEffect, useRef } from 'react';
import type { NewLookOffer } from './new-look';
import { PAGE_BUTTON } from './page-field';
import { plural } from './scene-list';
import type { NewLook, NewLookState } from './use-new-look';

export interface ApplyNewLookProps {
  /** Null: the version shown has the look of the Brief, or cannot get it. */
  offer: NewLookOffer | null;
  newLook: NewLook;
  /** The version shown. */
  shownId: string | null;
  /** A run is under way. */
  isOff: boolean;
}

/** The pressed button is switched off, then goes away: when it had the focus, the result gets it, or after a failure the button again. Never away from another place. */
function useResultFocus(kind: NewLookState['kind']) {
  const button = useRef<HTMLButtonElement>(null);
  const result = useRef<HTMLParagraphElement>(null);
  const isWaiting = useRef(false);
  useEffect(() => {
    if (kind === 'applying' || !isWaiting.current) return;
    const next = result.current ?? button.current;
    isWaiting.current = false;
    // On the body, or on the box of a menu around it, the focus was only parked.
    if (next !== null && document.activeElement?.contains(next)) next.focus();
  }, [kind]);
  const onPress = () => {
    isWaiting.current = document.activeElement === button.current;
  };
  return { button, result, onPress };
}

function doneWords(newFaults: number): string {
  if (newFaults === 0) return 'New look applied.';
  return `New look applied. The checks found ${plural(newFaults, 'new fault')}: look at the key frames.`;
}

/** The version shown in the colours and the font of the Brief, as a new version and without a model: the offer, how it goes, and the result. */
export function ApplyNewLook({ offer, newLook, shownId, isOff }: ApplyNewLookProps) {
  const { state, apply } = newLook;
  const { button, result, onPress } = useResultFocus(state.kind);
  if (offer === null) {
    if (state.kind !== 'done' || state.versionId !== shownId) return null;
    return (
      <p ref={result} role="status" tabIndex={-1} className="text-sm text-slate-800">
        {doneWords(state.newFaults)}
      </p>
    );
  }
  const isApplying = state.kind === 'applying';
  const press = () => {
    onPress();
    void apply(offer.versionId);
  };
  return (
    <div className="space-y-2 text-sm text-slate-800">
      <p>The key frames are in {offer.from}.</p>
      <button ref={button} type="button" disabled={isApplying || isOff} onClick={press} className={`${PAGE_BUTTON} disabled:cursor-not-allowed`}>
        {isApplying ? 'Applying…' : 'Apply new look'}
      </button>
      {isOff && <p>Wait until the run is over.</p>}
      {state.kind === 'failed' && state.versionId === offer.versionId && (
        <p role="alert" className="text-amber-800">
          {state.message}
        </p>
      )}
      <p className="text-[13px] text-slate-600">Makes a new version in {offer.to}. No model is asked, so it costs nothing. Notes and approvals are copied.</p>
    </div>
  );
}
