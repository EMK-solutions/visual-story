import type { SpecialContent } from './spec-special';

/** A label that is a number, large, with its caption below (`look: stat`). Not built yet: it handles nothing (KL4.10). */
export const STAT: SpecialContent = {
  kind: 'stat',
  name: 'stat',
  handles: () => false,
  conflicts: () => false,
  fit: () => ({}),
  elements: () => [],
  drawnAs: () => 'stat',
};
