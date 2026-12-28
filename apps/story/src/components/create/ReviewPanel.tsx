'use client';

import { memo, useId, type KeyboardEvent } from 'react';
import type { Project } from '@visual-flow/story-core';
import { BlocksTab } from './BlocksTab';
import type { BoardReview } from './board-review';
import { MotionTab } from './MotionTab';
import type { NoteGroup } from './note-list';
import { NotesTab } from './NotesTab';
import { REVIEW_TABS, type ReviewTab } from './review-view';
import { ScriptTab } from './ScriptTab';
import type { SceneChange } from './scene-change';
import { TextTab } from './TextTab';
import type { UpdateTabInfo } from './update-report';
import { UpdateTab } from './UpdateTab';
import type { FrameView, SceneView, StoryboardView } from './storyboard-view';
import type { OpenNote } from './use-open-note';
import type { ReviewPlayStatus } from './use-review-playback';
import type { SelectionState } from './use-selection';
import type { TextEditing } from './use-text-editing';

export interface ReviewPanelProps {
  project: Project;
  view: StoryboardView;
  scene: SceneView;
  frame: FrameView;
  /** Absent: view only. */
  review?: BoardReview;
  selection: SelectionState;
  /** The note in the field; null without a review. */
  note: OpenNote | null;
  /** Absent or null: texts cannot be changed here, and there is no *Text* tab. */
  texts?: TextEditing | null;
  /** The notes that reach the frame shown. */
  groups: readonly NoteGroup[];
  /** *Esc* in the note field. */
  onLeave: () => void;
  /** False while the note is written elsewhere, so that there is one field at a time. */
  hasEditor: boolean;
  /** What changed in the script of the scene shown; null: nothing. */
  change: SceneChange | null;
  status: ReviewPlayStatus;
  tab: ReviewTab;
  onTab: (tab: ReviewTab) => void;
  onOpen: (frameId: string) => void;
  onPlayMove: () => void;
  /** An animated draft: its moves have no hints. */
  isAnimated?: boolean;
  /** The *Update* tab; null: the version shows none. */
  update: UpdateTabInfo | null;
}

/** The position an arrow key, Home or End leads to; null for any other key. */
function tabAt(key: string, index: number, count: number): number | null {
  if (key === 'ArrowRight') return (index + 1) % count;
  if (key === 'ArrowLeft') return (index + count - 1) % count;
  if (key === 'Home') return 0;
  return key === 'End' ? count - 1 : null;
}

/** The tab row: only the chosen tab is in the Tab order, the arrow keys choose another. */
function TabList({ tabs, tab, onTab, idOf, panelId }: { tabs: readonly (typeof REVIEW_TABS)[number][]; tab: ReviewTab; onTab: (tab: ReviewTab) => void; idOf: (tab: ReviewTab) => string; panelId: string }) {
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = tabs[tabAt(event.key, index, tabs.length) ?? -1];
    if (!next) return;
    // Handled here, so that the player does not step.
    event.preventDefault();
    onTab(next.id);
    document.getElementById(idOf(next.id))?.focus();
  };
  return (
    <div role="tablist" aria-label="Review" className="flex shrink-0 gap-0.5 border-b border-slate-200 px-2 pt-2">
      {tabs.map(({ id, label }, index) => (
        <button
          key={id}
          id={idOf(id)}
          type="button"
          role="tab"
          aria-selected={tab === id}
          aria-controls={panelId}
          tabIndex={tab === id ? 0 : -1}
          onClick={() => onTab(id)}
          onKeyDown={(event) => onKeyDown(event, index)}
          className={`rounded-t-md px-2 py-1 text-sm ${tab === id ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function TabBody({ project, view, scene, frame, review, selection, note, groups, onLeave, hasEditor, change, status, tab, onOpen, onPlayMove, isAnimated, update, texts, onGotIt }: Omit<ReviewPanelProps, 'onTab'> & { onGotIt: () => void }) {
  const isStill = status === 'still';
  switch (tab) {
    case 'notes':
      return <NotesTab view={view} scene={scene} frame={frame} review={review} selection={selection} note={note} groups={groups} onLeave={onLeave} hasEditor={hasEditor} isStill={isStill} />;
    case 'text':
      return texts ? <TextTab project={project} editing={texts} part={selection.path.at(-1)} view={view} isApproved={(frameId) => review?.isApproved(frameId) === true} onOpen={onOpen} /> : null;
    case 'script':
      return <ScriptTab frames={view.scenes.flatMap((one) => one.frames)} frame={frame} change={change} />;
    case 'motion':
      return <MotionTab frame={frame} onPlayMove={onPlayMove} isAnimated={isAnimated} />;
    case 'blocks':
      // No note shows while the story plays.
      return <BlocksTab project={project} view={view} frame={frame} review={isStill ? review : undefined} onOpen={onOpen} />;
    case 'update':
      return update && <UpdateTab basedOn={update.basedOn} report={update.report} base={update.base} view={view} isStill={isStill} onOpen={onOpen} onClose={onGotIt} />;
  }
}

/** The panel at the right of step 4: notes, script, motion and building blocks of the frame shown, and what an update did. */
export const ReviewPanel = memo(function ReviewPanel({ onTab, ...props }: ReviewPanelProps) {
  const id = useId();
  const idOf = (tab: ReviewTab) => `${id}-tab-${tab}`;
  const panelId = `${id}-panel`;
  const tabs = REVIEW_TABS.filter(({ id: one }) => (one !== 'update' || props.update !== null) && (one !== 'text' || props.texts != null));
  // A version can be left on a tab that it no longer has.
  const tab = tabs.some((one) => one.id === props.tab) ? props.tab : 'notes';
  const onGotIt = () => {
    // Its button goes with the tab.
    document.getElementById(idOf('notes'))?.focus();
    props.update?.onClose();
  };
  return (
    <section aria-label="Details" className="flex min-h-0 flex-col rounded-md border border-slate-200 bg-white">
      <TabList tabs={tabs} tab={tab} onTab={onTab} idOf={idOf} panelId={panelId} />
      <div role="tabpanel" id={panelId} aria-labelledby={idOf(tab)} tabIndex={0} className="min-h-0 flex-1 overflow-y-auto p-3">
        <TabBody {...props} tab={tab} onGotIt={onGotIt} />
      </div>
    </section>
  );
});
