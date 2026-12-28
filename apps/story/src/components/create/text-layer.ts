import type { FramePart, Project, TextBox } from '@visual-flow/story-core';
import type { LayerTexts } from './SelectionLayer';
import { boxChange, roomOf } from './text-editing';
import { snappedDrag, type DragKind, type SnapLines } from './text-snap';
import type { SelectedText, TextEditing } from './use-text-editing';

/** What the parts of the frame do with its texts (TE). Pure. */

const NO_LINES: SnapLines = { x: [], y: [] };

/** A text in a card stays in the card; null: it can go anywhere. */
export const dragRoom = (project: Project, { text }: SelectedText): TextBox | null => (text.style?.place.isInPanel ? roomOf(project, text) : null);

/** Writes the box as a change, when it is another one. `isApart`: a drag, which is one step. */
export function putBox({ text, change }: SelectedText, to: TextBox, isApart = false): void {
  const made = text.style && boxChange(text.style, to);
  if (made) change(made, isApart);
}

/** `isFirst`: whoever clicks is there for the texts. */
export function layerTexts({ selected, lock, startTyping, textAt, rowsOf, row, pickRow }: TextEditing, project: Project, isFirst: boolean): LayerTexts {
  return {
    edit: startTyping,
    at: textAt,
    isFirst,
    rowsOf,
    row,
    pickRow,
    nudge: (part: FramePart, by) => {
      if (lock !== null || !selected?.text.style || part.kind !== 'element' || part.id !== selected.text.element.id) return false;
      const kind: DragKind = 'move';
      putBox(selected, snappedDrag(selected.text.style.place.view, kind, by, NO_LINES, { x: 0, y: 0 }, dragRoom(project, selected)).box);
      return true;
    },
  };
}
