import { frameParts, type FramePart } from '../key-frames/parts';
import type { Project } from '../types';
import { textFamily } from './apply';

/** Where a text and the copies that change with it are seen (TE): what the author is told before an edit. Pure. */

export interface TextReach {
  /** The key frames that show it or a copy, in story order. */
  frameIds: string[];
  /** The copies that change with it, itself included; 1 when it is no copy of a template. */
  copies: number;
  template?: string;
}

const holds = (parts: readonly FramePart[], ids: ReadonlySet<string>): boolean => parts.some((part) => (part.kind === 'element' && ids.has(part.id)) || holds(part.children, ids));

/**
 * What an edit of this text's look or place reaches; `isOwnWords`: of its words where each copy has its own. Interim
 * pictures are no frames of their own.
 */
export function textReach(project: Project, elementId: string, isOwnWords = false): TextReach {
  const { elements, snapshots } = project.story;
  const element = elements.find(({ id }) => id === elementId);
  if (element === undefined) return { frameIds: [], copies: 0 };
  const family = isOwnWords ? [element] : textFamily(elements, element);
  const ids = new Set(family.map(({ id }) => id));
  const frameIds = snapshots
    .filter(({ kind }) => kind !== 'interim')
    .filter(({ id }) => holds(frameParts({ project, sheet: { keyVisuals: [] } }, id), ids))
    .map(({ id }) => id);
  return { frameIds, copies: family.length, ...(element.template ? { template: element.template.id } : {}) };
}

/** Whether words of a text are written in its template, so that every copy shows the new ones. */
export function wordsAreShared(before: Project, after: Project, elementId: string): boolean {
  const old = new Map(before.story.elements.map((element) => [element.id, element.content]));
  return after.story.elements.some(({ id, content }) => id !== elementId && old.get(id) !== content);
}
