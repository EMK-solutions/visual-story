'use client';

import { wordsOf, type Project } from '@visual-flow/story-core';
import { stepWords } from './text-step-words';
import type { TextEditing } from './use-text-editing';

const BUTTON = 'rounded border border-slate-300 px-2 py-1 text-xs text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';
/** The newest steps shown; the others are counted. */
const SHOWN = 30;

/** *Undo*, *Redo* and what was changed by hand in this version, the newest first. */
export function TextHistory({ project, editing: { history, toOriginal, isFull } }: { project: Project; editing: TextEditing }) {
  const { steps, stale, undo, redo } = history;
  const nameOf = (elementId: string): string | null => {
    const element = project.story.elements.find(({ id }) => id === elementId);
    const [first] = element ? wordsOf(element) : [];
    return first ? String(first.value) : null;
  };
  return (
    <section aria-label="Text edits" className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" disabled={undo === null} onClick={() => undo?.()} title="Ctrl+Z" className={BUTTON}>
          <span aria-hidden>↶ </span>Undo
        </button>
        <button type="button" disabled={redo === null} onClick={() => redo?.()} title="Ctrl+Shift+Z" className={BUTTON}>
          <span aria-hidden>↷ </span>Redo
        </button>
        {steps.length > 0 && (
          <button type="button" disabled={toOriginal === null} onClick={() => toOriginal?.()} title="Takes back every text edit of this version. Undo brings them back." className={BUTTON}>
            Back to the original
          </button>
        )}
      </div>
      {isFull && (
        <p role="alert" className="text-xs text-amber-800">
          This version has as many text edits as it can keep. Undo some, or reset a text.
        </p>
      )}
      {steps.length === 0 ? (
        <p className="text-xs text-slate-600">No text edits in this version.</p>
      ) : (
        <ol aria-label="Steps, newest first" className="space-y-1 text-xs text-slate-700">
          {[...steps]
            .reverse()
            .slice(0, SHOWN)
            .map((step) => (
              <li key={step.id}>
                {stepWords(step, nameOf(step.elementId))}
                {stale.includes(step.id) && <span className="text-amber-800"> · no longer fits, not shown</span>}
              </li>
            ))}
          {steps.length > SHOWN && <li className="text-slate-500">and {steps.length - SHOWN} earlier</li>}
        </ol>
      )}
    </section>
  );
}
