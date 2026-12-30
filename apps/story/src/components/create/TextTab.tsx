'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import { MAX_STEP_WORDS, type FramePart, type Project, type WordField } from '@visual-flow/story-core';
import { TextControls } from './TextControls';
import { TextHistory } from './TextHistory';
import { FitHelp, ReachWarning, type TextNoticesProps } from './TextNotices';
import { TextScope } from './TextScope';
import type { SelectedText, TextEditing } from './use-text-editing';

export interface TextTabProps extends Omit<TextNoticesProps, 'selected' | 'isLocked'> {
  project: Project;
  editing: TextEditing;
  /** The selected part; undefined: none. */
  part: FramePart | undefined;
}

const FIELD_NAMES: Readonly<Record<WordField, string>> = { text: 'Words', title: 'Title', label: 'Label', value: 'Number', prefix: 'Before the number', suffix: 'After the number' };

/** One field of words: kept when it is left or with Ctrl+Enter, dropped with *Esc*. */
function WordsField({ field, value, isLocked, onWrite }: { field: WordField; value: string | number; isLocked: boolean; onWrite: SelectedText['write'] }) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const keep = () => {
    if (typed !== null) onWrite(field, typed);
    setTyped(null);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) keep();
    else if (event.key === 'Escape' && typed !== null) setTyped(null);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  return (
    <div>
      <label htmlFor={id} className="block text-xs text-slate-600">
        {FIELD_NAMES[field]}
      </label>
      <textarea
        id={id}
        rows={field === 'text' ? 2 : 1}
        maxLength={MAX_STEP_WORDS}
        value={typed ?? String(value)}
        disabled={isLocked}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={keep}
        onKeyDown={onKeyDown}
        className="mt-0.5 field-sizing-content w-full rounded border border-slate-300 px-2 py-1 text-sm text-slate-900 disabled:opacity-60"
      />
    </div>
  );
}

function SelectedTextPart({ project, selected, isLocked, ...notices }: TextNoticesProps & { project: Project }) {
  const { text, write } = selected;
  return (
    <div role="group" aria-label="Text tools" className="space-y-2.5">
      <TextScope scope={selected.scope} />
      <ReachWarning selected={selected} {...notices} />
      {text.words.map(({ field, value }) => (
        <WordsField key={`${text.element.id}/${field}`} field={field} value={value} isLocked={isLocked} onWrite={write} />
      ))}
      <TextControls project={project} selected={selected} isLocked={isLocked} />
      {text.style === null && <p className="text-xs text-slate-600">Of this text only the words can be changed.</p>}
      <FitHelp view={notices.view} selected={selected} isLocked={isLocked} />
    </div>
  );
}

/** Why there is nothing to change on what is selected. */
function NoText({ project, part }: Pick<TextTabProps, 'project' | 'part'>) {
  const element = part?.kind === 'element' ? project.story.elements.find(({ id }) => id === part.id) : undefined;
  if (element?.content.kind === 'drawing') return <p className="text-sm text-slate-700">Words inside a drawing cannot be changed by hand. Write a note on it instead.</p>;
  return <p className="text-sm text-slate-700">Select a text on the frame to change it. A double click on a text opens its words.</p>;
}

/** The *Text* tab: the words and the look of the selected text, and the history of text edits. */
export function TextTab({ project, editing, part, view, isApproved, onOpen }: TextTabProps) {
  const { selected, lock } = editing;
  return (
    <div className="space-y-4">
      {lock !== null && <p className="text-sm text-slate-700">{lock}</p>}
      {selected ? (
        <SelectedTextPart project={project} selected={selected} isLocked={lock !== null} view={view} isApproved={isApproved} onOpen={onOpen} />
      ) : (
        lock === null && <NoText project={project} part={part} />
      )}
      <TextHistory project={project} editing={editing} />
    </div>
  );
}
