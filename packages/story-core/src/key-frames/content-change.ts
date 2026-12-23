import { isPlaceholderId } from '../areas/checks';
import { isBackdropId } from '../areas/drawn';
import { textVersionBase } from '../areas/texts';
import type { Element, ElementState, Project, Snapshot } from '../types';
import { SEEN_OPACITY } from './sheet';

/**
 * What of a key frame's content changed when its layout did (RS P3.9). In a new room everything has another place, size
 * and often another look, so only what is said and shown counts: which elements there are, their kind, words and numbers.
 * Pure.
 */

export interface ContentChange {
  kind: 'shown' | 'hidden' | 'element';
  elementId: string;
}

/** The fields of a content that hold its words, its icon or picture, and its numbers; a drawing has its words in `text`. */
const CONTENT_FIELDS: ReadonlySet<string> = new Set(['kind', 'text', 'title', 'label', 'body', 'prefix', 'suffix', 'icon', 'value', 'map', 'region', 'photo']);

/** Those fields of a value at any depth, in written order. */
function contentFields(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flatMap(contentFields);
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => (CONTENT_FIELDS.has(key) && typeof inner !== 'object' ? [[key, inner]] : contentFields(inner)));
}

/** What an element says in a still: a number as the still sets it. The order of a content's fields does not count. */
function contentText({ content }: Element, { value }: ElementState): string {
  const shown = content.kind === 'stat' && value !== undefined ? { ...content, value } : content;
  if (shown.kind === 'drawing') return JSON.stringify([shown.kind, contentFields(shown.parts)]);
  return JSON.stringify(contentFields(shown).map((field) => JSON.stringify(field)).sort());
}

/** What each seen element of a still says, by what it is matched by: its id, or for a wording of a changed text (`<id>--text-2`) its base and its words. What the engine draws itself, grounds and empty slots, is left out. */
function seenContent({ story }: Project, still: Snapshot): Map<string, { elementId: string; text: string }> {
  const elements = new Map(story.elements.map((element) => [element.id, element]));
  const seen = Object.entries(still.states).flatMap(([elementId, state]): Array<[string, { elementId: string; text: string }]> => {
    const element = elements.get(elementId);
    if (element === undefined || state.opacity <= SEEN_OPACITY || isBackdropId(elementId) || isPlaceholderId(elementId)) return [];
    const text = contentText(element, state);
    const base = textVersionBase(elementId);
    return [[base === null ? elementId : `${base}#${text}`, { elementId, text }]];
  });
  return new Map(seen);
}

/** The changes of content from one still to the other, in the order of the matched ids. */
export function contentChanges(before: Project, after: Project, was: Snapshot, is: Snapshot): ContentChange[] {
  const old = seenContent(before, was);
  const now = seenContent(after, is);
  return [...new Set([...old.keys(), ...now.keys()])].sort().flatMap((key): ContentChange[] => {
    const [a, b] = [old.get(key), now.get(key)];
    if (b === undefined) return a === undefined ? [] : [{ kind: 'hidden', elementId: a.elementId }];
    if (a === undefined) return [{ kind: 'shown', elementId: b.elementId }];
    return a.text === b.text ? [] : [{ kind: 'element', elementId: b.elementId }];
  });
}
