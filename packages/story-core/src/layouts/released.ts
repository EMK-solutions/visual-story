import type { SpecLayout, SpecLook, SpecOthers } from '../storyboard-spec';
import type { SpecFieldKey } from './types';

/**
 * What a model may see of the spec: the JSON schemas it answers in, the layout
 * catalogue and the guide show these words and no others. The text parser and the
 * JSON reader take every word. A phase adds its words here in its last step,
 * together with the guide.
 */

export const RELEASED_LAYOUTS: readonly SpecLayout[] = ['center', 'row', 'column', 'columns', 'grid', 'sidebar', 'ring', 'sequence'];

export const RELEASED_LOOKS: readonly SpecLook[] = ['icon', 'icon-label', 'icon-top', 'icon-top-circle', 'icon-top-outline', 'icon-bare', 'text', 'box', 'container', 'stat'];

export const RELEASED_OTHERS: readonly SpecOthers[] = ['leave', 'keep', 'dim'];

/** A field of a key snapshot, or `caption` or `status` of an item. */
export type ReleasableField = SpecFieldKey | 'caption' | 'status';

export const RELEASED_FIELDS: readonly ReleasableField[] = [
  'title',
  'titleLayout',
  'main',
  'mainLook',
  'items',
  'columns',
  'rows',
  'headers',
  'gridColumns',
  'widths',
  'heights',
  'at',
  'direction',
  'numbers',
  'others',
  'look',
  'size',
  'bigger',
  'reveal',
  'lines',
  'say',
  'caption',
  'status',
];

export const isReleasedField = (field: ReleasableField): boolean => RELEASED_FIELDS.includes(field);
