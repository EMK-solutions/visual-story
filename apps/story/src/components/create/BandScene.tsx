'use client';

import { useRef, type KeyboardEvent } from 'react';
import type { Project } from '@visual-flow/story-core';
import { sceneLabel } from './create-outcome';
import { FrameTile } from './FrameTile';
import { sceneSummary, summaryWords, type BoardStates } from './frame-states';
import type { SceneMark } from './review-scenes';
import { sceneCard } from './scene-card';
import { SceneMarkLine } from './SceneMarkLine';
import { SceneMenu, type SceneMenuProps } from './SceneMenu';
import type { SceneView, StoryboardView } from './storyboard-view';

export interface BandSceneProps {
  project: Project | null;
  view: StoryboardView;
  scene: SceneView;
  /** How it stands against the script; null: nothing to say. */
  mark: SceneMark | null;
  states: BoardStates;
  frameId: string | null;
  isFolded: boolean;
  isSelected: boolean;
  isMenuOpen: boolean;
  isLocked: boolean;
  onFold: (sceneId: string) => void;
  /** Opens the scene's menu, or closes it when it is open. */
  onMenu: (sceneId: string) => void;
  onOpen: (frameId: string) => void;
  /** Absent: view only. */
  onScene?: (sceneId: string) => void;
  /** Absent: view only, no menu. */
  onApproveScene?: SceneMenuProps['onApprove'];
  onMakeAgain?: SceneMenuProps['onMakeAgain'];
  /** The story is vertical. */
  isPortrait: boolean;
}

const NO_STATE = { isApproved: false, notes: 0 };

/** The title of a scene, which selects the scene for a note about no part; with the scene's own notes. */
function SceneTitle({ scene, notes, isSelected, onScene }: Pick<BandSceneProps, 'scene' | 'isSelected' | 'onScene'> & { notes: number }) {
  const title = `${scene.number} ${scene.title}`;
  if (!onScene) {
    return (
      <span className="min-w-0 flex-1 px-1 break-words">
        {title}
      </span>
    );
  }
  return (
    <button
      type="button"
      title="Write a note on this scene"
      aria-pressed={isSelected}
      onClick={() => onScene(scene.sceneId)}
      className={`flex min-w-0 flex-1 items-start gap-1 rounded px-1 text-left ${isSelected ? 'bg-teal-400 text-slate-950 ring-2 ring-slate-900' : 'hover:bg-slate-100'}`}
    >
      <span className="min-w-0 break-words">{title}</span>
      {notes > 0 && (
        <>
          <span aria-hidden className="ml-auto shrink-0 font-normal">
            {notes} ✎
          </span>
          <span className="sr-only">, {notes === 1 ? '1 note' : `${notes} notes`}</span>
        </>
      )}
    </button>
  );
}

/** One scene of the band as a card: its fold button, title and menu, one line about its frames, and unfolded their tiles. The card is not positioned: the band measures its tiles from the list. */
export function BandScene(props: BandSceneProps) {
  const { project, view, scene, mark, states, frameId, isFolded, isSelected, isMenuOpen, isLocked, onFold, onMenu, onOpen, onScene, onApproveScene, onMakeAgain, isPortrait } = props;
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeMenu = () => {
    onMenu(scene.sceneId);
    menuButton.current?.focus();
  };
  const isCurrent = scene.frames.some(({ snapshotId }) => snapshotId === frameId);
  // The focus is still on the button right after it opened the menu.
  const onMenuKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !isMenuOpen) return;
    // Else the page's *Esc* would also go out of the selection.
    event.preventDefault();
    event.stopPropagation();
    closeMenu();
  };
  return (
    <section aria-label={sceneLabel(scene.number, scene.title)} data-current={isCurrent ? '' : undefined} className={`w-min min-w-40 shrink-0 space-y-2 p-2 review-wide:w-auto ${sceneCard(isCurrent)}`}>
      <div className="flex items-start gap-1 text-sm font-semibold text-slate-900">
        <button type="button" aria-expanded={!isFolded} aria-label={`${isFolded ? 'Unfold' : 'Fold'} scene ${scene.number}`} onClick={() => onFold(scene.sceneId)} className="shrink-0 rounded px-1 hover:bg-slate-100">
          <span aria-hidden>{isFolded ? '▸' : '▾'}</span>
        </button>
        <SceneTitle scene={scene} notes={states.sceneNotes.get(scene.sceneId) ?? 0} isSelected={isSelected} onScene={onScene} />
        {onApproveScene && (
          <button ref={menuButton} type="button" aria-label={`Menu of scene ${scene.number}`} aria-expanded={isMenuOpen} onClick={() => onMenu(scene.sceneId)} onKeyDown={onMenuKeyDown} className="ml-auto shrink-0 rounded px-1 hover:bg-slate-100">
            <span aria-hidden>⋯</span>
          </button>
        )}
      </div>
      <div>
        <p className="px-1 text-xs text-slate-600">{summaryWords(sceneSummary(scene, states))}</p>
        <SceneMarkLine mark={mark} />
      </div>
      {onApproveScene && isMenuOpen && <SceneMenu view={view} scene={scene} states={states} isLocked={isLocked} onApprove={onApproveScene} onMakeAgain={onMakeAgain} onClose={closeMenu} />}
      {isFolded ? null : (
        <ol className="flex gap-2 review-wide:flex-col">
          {scene.frames.map((frame) => (
            <li key={frame.snapshotId} className="w-36 shrink-0 review-wide:w-auto">
              <FrameTile project={project} frame={frame} state={states.frames.get(frame.snapshotId) ?? NO_STATE} isCurrent={frame.snapshotId === frameId} hasTitle={false} isNarrow={isPortrait} onOpen={onOpen} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
