'use client';

import { useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import type { BoardStates } from './frame-states';
import { sceneApproval, sceneApprovalLine } from './scene-approval';
import type { SceneView, StoryboardView } from './storyboard-view';

export interface SceneMenuProps {
  view: StoryboardView;
  scene: SceneView;
  states: BoardStates;
  /** A run is under way. */
  isLocked: boolean;
  onApprove: (sceneId: string, approved: boolean) => void;
  /** To Create with only this scene ticked; absent: the script has no words for it. */
  onMakeAgain?: () => void;
  /** *Esc* inside. */
  onClose: () => void;
}

const BUTTON = 'rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

/** A press that switches off its own button hands the focus to the other one, when that one is on. */
function useFocusPassedOn() {
  const approve = useRef<HTMLButtonElement>(null);
  const takeBack = useRef<HTMLButtonElement>(null);
  const pressed = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    const button = pressed.current;
    pressed.current = null;
    if (!button?.disabled) return;
    const other = button === approve.current ? takeBack.current : approve.current;
    if (other && !other.disabled) other.focus();
  });
  // Only a press on the button that has the focus moves it on.
  const press = (event: MouseEvent<HTMLButtonElement>) => {
    pressed.current = document.activeElement === event.currentTarget ? event.currentTarget : null;
  };
  return { approve, takeBack, press };
}

/** The approvals of one scene and the way to make it again, under its title in the band. */
export function SceneMenu({ view, scene, states, isLocked, onApprove, onMakeAgain, onClose }: SceneMenuProps) {
  const focus = useFocusPassedOn();
  const approval = sceneApproval(scene, states);
  const onPress = (event: MouseEvent<HTMLButtonElement>, approved: boolean) => {
    focus.press(event);
    onApprove(scene.sceneId, approved);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    // Else the page's *Esc* would also go out of the selection.
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };
  return (
    <div role="group" aria-label={`Scene ${scene.number}`} onKeyDown={onKeyDown} className="flex flex-col gap-2 rounded-md border border-slate-200 bg-slate-50 p-2 text-xs">
      <div role="group" aria-label={`Approvals of scene ${scene.number}`} className="flex flex-col gap-1">
        <button ref={focus.approve} type="button" disabled={isLocked || approval.open.length === 0} onClick={(event) => onPress(event, true)} className={BUTTON}>
          Approve all frames
        </button>
        <button ref={focus.takeBack} type="button" disabled={isLocked || approval.approved.length === 0} onClick={(event) => onPress(event, false)} className={BUTTON}>
          Take back approvals
        </button>
        <p role="status" className="text-slate-600">
          {sceneApprovalLine(view, approval)}
        </p>
      </div>
      {onMakeAgain && (
        <button type="button" onClick={onMakeAgain} className={BUTTON}>
          Make this scene again
        </button>
      )}
    </div>
  );
}
