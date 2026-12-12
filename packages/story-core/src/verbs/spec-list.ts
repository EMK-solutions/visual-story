import type { SpecialContent } from './spec-special';

/** An item with smaller points under it: the look `list`, which the cast asks for once this handles it. Not built yet: it handles nothing (KL5.6). */
export const LIST: SpecialContent = {
  kind: 'list',
  name: 'a text with points',
  formOf: () => 'container',
  handles: () => false,
  conflicts: () => false,
  fit: () => ({}),
  elements: () => [],
  drawnAs: () => 'list',
};
