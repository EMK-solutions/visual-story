'use client';

import { useCallback, useMemo, useState } from 'react';
import { fontOf, measuringFor, wordsOf, type FramePart, type Measuring, type Project, type TextChange, type WordField } from '@visual-flow/story-core';
import { useTextMeasurer } from '@/lib/measure/use-text-measurer';
import type { BoardReview } from './board-review';
import type { LoadedBoard } from './loaded-board';
import type { ReviewActions } from './review-actions';
import { flatParts } from './selection';
import { cutElsewhere, differingCopies, editableText, editReach, ownReach, placeWarnings, textFit, withoutOwnSteps, withoutTextSteps, type EditableText, type EditReach, type TextFit } from './text-editing';
import type { SelectionState } from './use-selection';
import { useTextSteps, useUndoKeys, type TextSteps } from './use-text-steps';

/** Whether a change of a template's copy is for all copies. */
export interface CopyScope {
  copies: number;
  /** For this copy alone. */
  isOwn: boolean;
  /** The other copies with a change of their own, which they keep. */
  differing: number;
  setOwn(isOwn: boolean): void;
}

/** The text that is selected on the frame shown, and what can be done with it. */
export interface SelectedText {
  text: EditableText;
  reach: EditReach;
  /** Null: it is no copy, or only its words can be changed, which are its own. */
  scope: CopyScope | null;
  fit: TextFit;
  /** Other key frames where it or a copy is cut off since the edits. */
  cutElsewhere: readonly string[];
  warnings: readonly string[];
  /** `isApart`: a step of its own, however soon it follows. */
  change(change: TextChange, isApart?: boolean): void;
  /** Writes new words; blank or the same ones change nothing. */
  write(field: WordField, words: string): void;
  /** Takes back what was changed of it; for this copy alone: what it has of its own. Null: nothing. */
  reset: (() => void) | null;
}

export interface TextEditing {
  /** Null: no text is selected. */
  selected: SelectedText | null;
  history: TextSteps;
  /** Null: there are no edits. */
  toOriginal: (() => void) | null;
  /** The last change found no room among the steps. */
  isFull: boolean;
  /** Why nothing can be changed now; null: it can. */
  lock: string | null;
  /** The words of the selected text are being typed on the picture. */
  isTyping: boolean;
  /** Selects a text of the frame shown, when it is not, and starts typing in it; false when the part holds no words. */
  startTyping(part: FramePart): boolean;
  stopTyping(): void;
  /** The text under a point (shares of the view): the smallest one. */
  textAt(point: { x: number; y: number }): FramePart | null;
}

interface TextEditingInput {
  board: LoadedBoard;
  actions: ReviewActions | undefined;
  review: BoardReview | undefined;
  selection: SelectionState;
  parts: readonly FramePart[];
  frameId: string;
  isStill: boolean;
}

/** New words as the field holds them; null when they change nothing or cannot stand there. */
export function wordsTyped(value: string | number, typed: string): string | number | null {
  const words = typed.trim();
  if (words === '' || words === String(value)) return null;
  if (typeof value === 'string') return words;
  const number = Number(words.replace(/[\s,']/g, ''));
  return Number.isFinite(number) && number !== value ? number : null;
}

/** All words of a story, so that the letters they need are loaded before they are measured. */
const allWords = (project: Project): string => project.story.elements.flatMap((element) => wordsOf(element).map(({ value }) => String(value))).join(' ');

function useMeasuring(project: Project): Measuring {
  const { theme } = project;
  const sample = useMemo(() => allWords(project), [project]);
  const measurer = useTextMeasurer(fontOf(theme).id, sample);
  return useMemo(() => measuringFor(theme, measurer), [theme, measurer]);
}

const contains = ({ box }: FramePart, { x, y }: { x: number; y: number }): boolean => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;

const RUNNING = 'Texts cannot be changed while a run is on.';
const MOVING = 'Pause the story to change its texts.';

/** What is known of the selected text; null for any other part. */
function useSelectedText(board: LoadedBoard, frameId: string, elementId: string | null, history: TextSteps, onFull: (isFull: boolean) => void): SelectedText | null {
  const { project, answer, hand } = board;
  const measuring = useMeasuring(project);
  const text = useMemo(() => (elementId === null ? null : editableText(project, frameId, elementId)), [project, frameId, elementId]);
  const shared = useMemo(() => text && editReach(project, answer, text), [project, answer, text]);
  const { add, replace, steps } = history;
  // Chosen for the text selected now. Unless chosen, a copy that differs already goes on by itself.
  const [chosen, setChosen] = useState<{ elementId: string; isOwn: boolean } | null>(null);
  if (chosen !== null && chosen.elementId !== elementId) setChosen(null);
  const hasScope = text !== null && shared !== null && shared.copies > 1 && (text.style !== null || !shared.hasOwnWords);
  const isOwn = hasScope && (chosen?.elementId === elementId ? chosen.isOwn : steps.some((step) => step.isOwn && step.elementId === elementId));
  return useMemo(() => {
    if (!text || !shared || !hand) return null;
    const { id } = text.element;
    const { original } = hand;
    // Words that are its own already need no mark.
    const change = (one: TextChange, isApart = false) => onFull(!add(id, frameId, one, { isApart, isOwn: isOwn && !(one.kind === 'words' && shared.hasOwnWords) }));
    const rest = steps.length === 0 ? steps : isOwn ? withoutOwnSteps(steps, id) : withoutTextSteps(original, steps, id);
    return {
      text,
      reach: isOwn ? ownReach(project, text) : shared,
      scope: hasScope ? { copies: shared.copies, isOwn, differing: differingCopies(project, steps, text), setOwn: (next) => setChosen({ elementId: id, isOwn: next }) } : null,
      fit: textFit(measuring, project, text),
      cutElsewhere: cutElsewhere(measuring, original.project, project, text),
      warnings: placeWarnings(original.project, project, text),
      change,
      write: (field, typed) => {
        const from = text.words.find((one) => one.field === field)?.value;
        const to = from === undefined ? null : wordsTyped(from, typed);
        if (from !== undefined && to !== null) change({ kind: 'words', field, from, to });
      },
      reset: rest.length === steps.length ? null : () => replace(rest),
    };
  }, [text, shared, hasScope, isOwn, hand, project, measuring, frameId, add, replace, steps, onFull]);
}

const NO_STEPS: TextSteps['steps'] = [];

/** Changing texts by hand on the frame shown (TE). Null: this page only shows the version. */
export function useTextEditing({ board, actions, review, selection, parts, frameId, isStill }: TextEditingInput): TextEditing | null {
  const { hand, version } = board;
  const setTextSteps = actions?.setTextSteps;
  const canEdit = setTextSteps !== undefined && hand != null;
  const lock = review?.isLocked ? RUNNING : isStill ? null : MOVING;
  const versionId = version.id;
  const write = canEdit && lock === null ? (steps: TextSteps['steps']) => setTextSteps(versionId, steps) : null;
  const history = useTextSteps(hand?.steps ?? NO_STEPS, hand?.stale ?? [], write);
  useUndoKeys(history, canEdit && lock === null);

  const [isFull, setFull] = useState(false);
  const { target } = selection.selection;
  const elementId = target.kind === 'part' && target.part.kind === 'element' ? target.part.id : null;
  const selected = useSelectedText(board, frameId, elementId, history, setFull);

  const [typing, setTyping] = useState<{ frameId: string; elementId: string } | null>(null);
  const isTyping = lock === null && selected !== null && typing?.elementId === elementId && typing?.frameId === frameId;
  // Selected something else, or locked: typing is over for good.
  if (typing !== null && !isTyping) setTyping(null);
  const { project } = board;
  const { select } = selection;
  const startTyping = useCallback(
    (part: FramePart) => {
      if (lock !== null || part.kind !== 'element' || editableText(project, frameId, part.id) === null) return false;
      select({ kind: 'part', part });
      setTyping({ frameId, elementId: part.id });
      return true;
    },
    [lock, project, frameId, select],
  );
  const stopTyping = useCallback(() => setTyping(null), []);
  const textAt = useCallback(
    (point: { x: number; y: number }) => {
      const texts = flatParts(parts).filter((part) => part.kind === 'element' && contains(part, point) && editableText(project, frameId, part.id) !== null);
      return texts.sort((a, b) => a.box.width * a.box.height - b.box.width * b.box.height)[0] ?? null;
    },
    [parts, project, frameId],
  );
  const { replace, steps } = history;
  return useMemo(
    () => (canEdit ? { selected, history, toOriginal: steps.length > 0 && lock === null ? () => replace([]) : null, isFull, lock, isTyping, startTyping, stopTyping, textAt } : null),
    [canEdit, selected, history, steps, replace, isFull, lock, isTyping, startTyping, stopTyping, textAt],
  );
}
