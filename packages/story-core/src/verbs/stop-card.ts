import type { Element } from '../types';
import type { CompositeLayout } from './children';

/** A stop of a timeline (card variant `stop`): caption above, dot in the middle, label below. Not built yet. `width`: what its own parent gives it. */
export function stopLayout(card: Element, _children: readonly Element[], _width?: number): CompositeLayout {
  throw new Error(`"${card.id}": the card variant "stop" arrives in KL5`);
}
