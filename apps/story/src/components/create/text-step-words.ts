import { letterPartOf, statText, wordsOf, type Element, type TextChange, type TextStep, type TextTone } from '@visual-flow/story-core';
import { quoted } from './text-editing';

/** The author's text edits in words (TE). Pure. */

export const TONE_NAMES: Readonly<Record<TextTone, string>> = { primary: 'Main colour', accent: 'Accent', positive: 'Good (positive)', warning: 'Warning', negative: 'Bad (negative)' };

const whole = (size: number): number => Math.round(size);

/** 'Size 48 → 56', 'Words "Brief" → "Role brief"', 'Bold'. */
export function changeWords(change: TextChange): string {
  switch (change.kind) {
    case 'words':
      return `Words ${quoted(String(change.from))} → ${quoted(String(change.to))}`;
    case 'size':
      return `Size ${whole(change.from)} → ${whole(change.to)}`;
    case 'weight':
      return change.to === 'bold' ? 'Bold' : 'Not bold';
    case 'italic':
      return change.to ? 'Italic' : 'Not italic';
    case 'align':
      return change.to === 'center' ? 'Centred' : `Aligned ${change.to}`;
    case 'tone':
      return change.to === null ? 'Its own colour' : `Colour: ${TONE_NAMES[change.to]}`;
    case 'lines':
      return change.to === 2 ? 'Two lines' : 'One line';
    case 'box':
      return Math.abs(change.from.width - change.to.width) > Math.abs(change.from.width) * 0.001 ? 'Another width' : Math.abs(change.from.height - change.to.height) > Math.abs(change.from.height) * 0.001 ? 'Another height' : 'Moved';
  }
}

/** What a step is named after: the words it changed the look of. Null: the text is gone. */
export function stepName(element: Element | undefined, change: TextChange): string | null {
  if (element === undefined) return null;
  const { content } = element;
  if (content.kind === 'stat') return letterPartOf(change) === 'label' ? content.label : statText(content);
  const [first] = wordsOf(element);
  return first ? String(first.value) : null;
}

/** A step for the list; `name`: the words of its text now, null when it is gone. A step on words names them itself. */
export const stepWords = ({ change, isOwn }: Pick<TextStep, 'change' | 'isOwn'>, name: string | null): string =>
  `${change.kind === 'words' || name === null ? changeWords(change) : `${changeWords(change)}, ${quoted(name)}`}${isOwn ? ' · only this one' : ''}`;
