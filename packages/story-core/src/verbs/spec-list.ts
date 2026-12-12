import type { CastLook } from './spec-content';
import type { SpecialContent } from './spec-special';

/** A text that stands alone, as a title or before it gets its points, shows as the label of the list. */
const LIST_LOOKS: ReadonlySet<CastLook> = new Set<CastLook>(['list', 'text']);

/**
 * An item with smaller points under it: the look `list`, which the cast asks for where
 * `look: text` meets sub-items in a layout that is a list. It has no surface; its points
 * are elements of their own, as the sub-items of a box are, and come in through `inside`.
 */
export const LIST: SpecialContent = {
  kind: 'list',
  name: 'a text with points',
  formOf: (look) => (look === 'text' ? 'title' : 'container'),
  handles: (uses) => uses.some(({ look }) => look === 'list'),
  conflicts: (uses) => uses.some(({ look }) => !LIST_LOOKS.has(look)),
  // Its size follows from its words (`bareListLayout`), so its type is that of the texts beside it.
  fit: () => ({}),
  elements: ({ id, item, parentId }) => {
    const titleId = `${id}-title`;
    const tone = item.tone ? { tone: item.tone } : {};
    return [
      { id, content: { kind: 'list', titleId, surface: 'none' }, ...tone, ...(parentId ? { parentId } : {}) },
      ...(item.icon ? [{ id: `${id}-icon`, parentId: id, content: { kind: 'icon' as const, icon: item.icon }, ...tone }] : []),
      { id: titleId, parentId: id, content: { kind: 'text', text: item.label, style: 'title' }, ...tone },
    ];
  },
  // Its label alone looks as a text of a list does, so points that come later change no earlier picture.
  drawnAs: (form) => (form === 'title' ? 'text, large' : 'list'),
};
