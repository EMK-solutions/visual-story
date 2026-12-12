import type { SpecialContent } from './spec-special';

/** A stop of a `timeline`: caption, dot and label, whatever the look. Not built yet: it handles nothing (KL5.4). */
export const STOP: SpecialContent = {
  kind: 'stop',
  name: 'a stop of a timeline',
  parts: ['dot'],
  handles: () => false,
  conflicts: () => false,
  fit: () => ({}),
  elements: () => [],
  drawnAs: () => 'stop',
};
