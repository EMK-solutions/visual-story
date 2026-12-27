'use client';

import { useMemo } from 'react';
import type { FramePart, Project } from '@visual-flow/story-core';
import { textNeighbours } from './text-editing';
import { TextBoxHandles } from './TextBoxHandles';
import { TextEditField } from './TextEditField';
import { dragRoom, putBox } from './text-layer';
import { snapLines } from './text-snap';
import type { TextEditing } from './use-text-editing';

export interface TextOnPictureProps {
  project: Project;
  editing: TextEditing;
  /** The selected part, in shares of the view; null: none. */
  box: FramePart['box'] | null;
  /** The part around it: its area or its card. */
  parentBox: FramePart['box'] | null;
  /** The width of the view in pixels of the output. */
  viewWidth: number;
  /** Gives the focus back to the parts. */
  onLeave: () => void;
}

/** On the picture, over the selected text: the field for its words, or the handles of its box. */
export function TextOnPicture({ project, editing, box, parentBox, viewWidth, onLeave }: TextOnPictureProps) {
  const { selected, isTyping, stopTyping, lock } = editing;
  const text = selected?.text;
  const lines = useMemo(() => (text ? snapLines([...(parentBox ? [parentBox] : []), ...textNeighbours(project, text).map(({ view }) => view)]) : null), [project, text, parentBox]);
  if (!selected || !text || !box || !lines) return null;
  const { style, words } = text;
  if (isTyping) {
    const onDone = (byKey: boolean) => {
      stopTyping();
      if (byKey) onLeave();
    };
    return <TextEditField key={text.element.id} project={project} text={text} box={style?.place.view ?? box} viewWidth={viewWidth} onKeep={(typed) => words[0] && selected.write(words[0].field, typed)} onDone={onDone} />;
  }
  if (lock !== null || !style) return null;
  return <TextBoxHandles box={style.place.view} hasBottom={style.isBody} lines={lines} room={dragRoom(project, selected)} onBox={(to) => putBox(selected, to, true)} />;
}
