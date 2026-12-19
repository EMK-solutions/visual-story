import type { Element, Project, ToneRole } from '../types';

/**
 * A tone for every coloured element of a storyboard (SB P5, review round 3). The player colours an element without a
 * tone by its position in `story.elements`, and the engine puts its own elements (backdrops, dividers) first, so a
 * change in one key frame could recolour an element of another. A storyboard and its updates therefore give each
 * coloured element without a tone one at assembly: its parent's (resolved) tone when nested, else `primary`, as
 * `Element.tone` promises. Animated drafts and existing stories keep their colours. Pure.
 */

/**
 * The kinds the player paints in the element's own colour (its paper, its glyph, its figure; a light panel's `plate` in its
 * outline, glow and look). Words, maps, markers, legends, lines and drawings have their own rules, and the engine's
 * backdrops carry a tone already.
 */
const COLOURED_KINDS: ReadonlySet<string> = new Set(['icon', 'icon-label', 'detail', 'chapter', 'shape', 'chip', 'card', 'group', 'stat', 'list', 'plate']);

/** The tone of an element: its own, else its parent's (resolved), else `primary`. */
function resolvedTone(byId: ReadonlyMap<string, Element>, element: Element): ToneRole {
  let current: Element | undefined = element;
  for (let depth = 0; current !== undefined && depth <= byId.size; depth += 1) {
    if (current.tone !== undefined) return current.tone;
    current = current.parentId == null ? undefined : byId.get(current.parentId);
  }
  return 'primary';
}

/** A row of a list: words whose parent is a list. The player draws its bullet in the row's colour. */
const isListRow = (byId: ReadonlyMap<string, Element>, element: Element): boolean =>
  element.content.kind === 'text' && element.parentId != null && byId.get(element.parentId)?.content.kind === 'list';

/** The project with a tone on every coloured element (and every list row, the list's) that had none; the same project when there was none to give. */
export function withElementTones(project: Project): Project {
  const { elements } = project.story;
  const byId = new Map(elements.map((element) => [element.id, element]));
  const needs = (element: Element): boolean => element.tone === undefined && (COLOURED_KINDS.has(element.content.kind) || isListRow(byId, element));
  if (!elements.some(needs)) return project;
  const toned = elements.map((element) => (needs(element) ? { ...element, tone: resolvedTone(byId, element) } : element));
  return { ...project, story: { ...project.story, elements: toned } };
}
