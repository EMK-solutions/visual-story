'use client';

import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { FramePart, FramePartRef, Project, WordField } from '@visual-flow/story-core';
import { BeforePicture } from './BeforePicture';
import type { BoardReview } from './board-review';
import { HoldBeforeButton } from './HoldBeforeButton';
import { notePins, type NoteGroup } from './note-list';
import { NotePins } from './NotePins';
import { NotePopup } from './NotePopup';
import { picturePlace } from './picture-place';
import { ReviewFrame, type ReviewFrameProps } from './ReviewFrame';
import { ReviewPanel } from './ReviewPanel';
import type { ReviewTab } from './review-view';
import { SCENE_CHANGE_HEADING } from './SceneChangePart';
import { ScriptChangedBar } from './ScriptChangedBar';
import { SelectionLayer } from './SelectionLayer';
import { TextOnPicture } from './TextOnPicture';
import { TextToolbar, TextTools, type TextToolsProps } from './TextToolbar';
import { layerTexts } from './text-layer';
import type { FrameView, SceneView, StoryboardView } from './storyboard-view';
import type { UpdateTabInfo } from './update-report';
import type { BaseVersion } from './use-base-version';
import type { HoldBefore } from './use-hold-before';
import type { OpenNote } from './use-open-note';
import type { ReviewPlayback } from './use-review-playback';
import type { ScriptChange } from './use-script-change';
import type { SelectionState } from './use-selection';
import type { TextEditing } from './use-text-editing';

export interface OneFrameProps {
  project: Project;
  view: StoryboardView;
  /** All key frames in story order. */
  frames: readonly FrameView[];
  scene: SceneView;
  frame: FrameView;
  /** The parts of the frame shown. */
  parts: readonly FramePart[];
  selection: SelectionState;
  /** The note in the field; null without a review. */
  note: OpenNote | null;
  /** Texts changed by hand; null: this page only shows the version. */
  texts: TextEditing | null;
  /** The notes that reach the frame shown. */
  groups: readonly NoteGroup[];
  /** Absent: view only. */
  review?: BoardReview;
  playback: ReviewPlayback;
  isEnlarged: boolean;
  onEnlarge: (isEnlarged: boolean) => void;
  tab: ReviewTab;
  onTab: (tab: ReviewTab) => void;
  onOpen: (frameId: string) => void;
  /** The *Update* tab of the panel; null: none. */
  update: UpdateTabInfo | null;
  /** The version this one was made from; null: it is no update. */
  base: BaseVersion | null;
  hold: HoldBefore;
  /** What changed in the script; null: no scene of the version did. */
  scriptChange: ScriptChange | null;
  /** The version shown. */
  versionId: string;
  /** Its moves are its own, not simulated, and its scenes cannot be made again. */
  isAnimated?: boolean;
  /** One line about its voice, below the controls. */
  voiceNotice?: ReactNode;
}

/** The tools of the selected text, on a frame at rest; null: none is selected. */
function textTools({ project, view, texts, selection, review, playback, onOpen }: OneFrameProps): TextToolsProps | null {
  if (!texts?.selected || !review || playback.status !== 'still') return null;
  const { startTyping, selected, lock } = texts;
  const onEditWords = (field: WordField) => {
    const part = selection.path.at(-1);
    if (part) startTyping(part, field);
  };
  return { project, view, selected, isLocked: lock !== null, isApproved: review.isApproved, onOpen, onEditWords };
}

/** Enlarged, the note is in a pop-up beside the part. Nothing selected shows none; the button in the head is for a note on the frame. */
function enlargedNote({ view, scene, frame, selection, note, review, playback, isEnlarged }: OneFrameProps, tools: TextToolsProps | null, onLeave: () => void): Pick<ReviewFrameProps, 'headAction' | 'popup'> {
  if (!isEnlarged || playback.status !== 'still' || !review || !note) return {};
  const { selection: selected, path, select } = selection;
  const onFrameNote = () => {
    select({ kind: 'frame' });
    note.askField();
  };
  const onDone = () => {
    select(null);
    onLeave();
  };
  return {
    headAction: (
      <button type="button" onClick={onFrameNote} className="rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-700 hover:bg-slate-50">
        Note on this frame
      </button>
    ),
    popup: selected.isChosen && (
      <NotePopup view={view} scene={scene} frame={frame} selection={selection} note={note} review={review} onLeave={onLeave} box={path.at(-1)?.box ?? null} onDone={onDone} tools={tools && <TextTools key={tools.selected.text.element.id} {...tools} />} />
    ),
  };
}

/** *Hold to see before* on an update, enlarged too, then what the enlarged note puts in the head. */
function frameExtras(props: OneFrameProps, onLeave: () => void): Pick<ReviewFrameProps, 'headAction' | 'popup'> {
  const { base, hold, playback } = props;
  const tools = textTools(props);
  const box = props.selection.path.at(-1)?.box;
  const enlarged = enlargedNote(props, tools, onLeave);
  // Enlarged, the tools are in the pop-up of the note.
  // With the *Text* tab open they are there, and the picture stays free.
  const isInPanel = props.tab === 'text' && !props.isEnlarged;
  const note = enlarged.popup || !tools || !box || isInPanel ? enlarged : { ...enlarged, popup: <TextToolbar key={tools.selected.text.element.id} box={box} {...tools} /> };
  if (!base) return note;
  const button = <HoldBeforeButton base={base} isStill={playback.status === 'still'} hold={hold} />;
  return {
    ...note,
    headAction: (
      <>
        {button}
        {note.headAction}
      </>
    ),
  };
}

/** The bar of a changed scene, or of a story in another shape; on the other scenes of the version only its room. None enlarged. */
function changedBar({ scriptChange, isEnlarged, onTab }: OneFrameProps) {
  if (scriptChange === null || isEnlarged) return undefined;
  const onShowChange = () => {
    // The heading is there only once the tab is open.
    flushSync(() => onTab('script'));
    document.getElementById(SCENE_CHANGE_HEADING)?.focus();
  };
  return <ScriptChangedBar isShown={scriptChange.isShown} words={scriptChange.words} onShowChange={scriptChange.isNewShape ? undefined : onShowChange} onCreateAgain={scriptChange.onCreateAgain} />;
}

/** The parts of the picture, and a way back to the one the Tab key reaches. */
function useLayerFocus() {
  const layer = useRef<HTMLDivElement>(null);
  const onLeave = useCallback(() => {
    const part = layer.current?.querySelector<HTMLElement>('[data-part][tabindex="0"]');
    if (part) part.focus({ preventScroll: true });
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, []);
  return { layer, onLeave };
}

/** *One frame*: the frame that plays, whose parts can be selected while it rests, and its panel. */
export function OneFrame(props: OneFrameProps) {
  const { frames, parts, playback, isEnlarged, onEnlarge, onTab, base, hold, scriptChange, versionId, voiceNotice, isAnimated = false, ...shown } = props;
  const { project, frame, selection, note, groups, review, texts } = shown;
  const place = useMemo(() => picturePlace(project, frame.snapshotId), [project, frame.snapshotId]);
  const pins = useMemo(() => notePins(groups, frame.snapshotId, parts), [groups, frame.snapshotId, parts]);
  const { layer, onLeave } = useLayerFocus();
  const { target } = selection.selection;
  const onWriteNote = () => {
    onTab('notes');
    note?.askField();
  };
  const isTextFirst = props.tab === 'text' && !isEnlarged;
  const textKeys = useMemo(() => (texts ? layerTexts(texts, project, isTextFirst) : undefined), [texts, project, isTextFirst]);
  const onSelect = (part: FramePartRef | null) => selection.select(part && { kind: 'part', part });
  return (
    <>
      <ReviewFrame isAnimated={isAnimated} frames={frames} playback={playback} isEnlarged={isEnlarged} onEnlarge={onEnlarge} bar={changedBar(props)} voiceNotice={voiceNotice} {...frameExtras(props, onLeave)}>
        {review && playback.status === 'still' && (
          <SelectionLayer
            ref={layer}
            frameId={frame.snapshotId}
            label={frame.label}
            parts={parts}
            place={place}
            selected={target.kind === 'part' ? target.part : null}
            onSelect={onSelect}
            onWriteNote={onWriteNote}
            texts={textKeys}
          >
            {texts && <TextOnPicture project={project} editing={texts} box={selection.path.at(-1)?.box ?? null} parentBox={selection.path.at(-2)?.box ?? null} viewWidth={place.viewport.width * project.frame.designWidth} onLeave={onLeave} />}
            {note && <NotePins pins={pins} note={note} />}
          </SelectionLayer>
        )}
        {hold.isOn && base?.status === 'ready' && <BeforePicture base={base} frameId={frame.snapshotId} shownId={versionId} />}
      </ReviewFrame>
      <ReviewPanel {...shown} isAnimated={isAnimated} change={scriptChange?.change ?? null} status={playback.status} onTab={onTab} onLeave={onLeave} hasEditor={!isEnlarged} onPlayMove={playback.playMove} />
    </>
  );
}
