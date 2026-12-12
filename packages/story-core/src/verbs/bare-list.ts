import type { Element } from '../types';
import type { CompositeLayout } from './children';

/** A list without paper (`surface: 'none'`): a label and its points below. Not built yet. */
export function bareListLayout(_children: readonly Element[], _titleId: string | undefined, _elements: readonly Element[]): CompositeLayout {
  throw new Error('a list with the surface "none" arrives in KL5');
}
