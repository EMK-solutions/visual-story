/**
 * The look a still stores for a variant its picture picks (TT P5, ADR-011 decision 4). A variant is written on a template or
 * an element of a free answer and read while the answer is assembled (`free/variants.ts`); the project stores only the picked
 * look, on the state (`ElementState.look`). Imports types only.
 */
import type { ElementVariant, StateLook } from './types';

/** The fields of a look a variant may change, in this order. */
export const VARIANT_LOOK_FIELDS = ['border', 'fill', 'corners', 'shadow'] as const;

/** A variant's name: a letter, then letters, digits, `-` or `_`; at most 40. */
export const VARIANT_NAME = /^[A-Za-z][\w-]{0,39}$/;

/** The look a still stores for a picked variant: its name, its tone when it has one, and each field of its look it sets. */
export function stateLookOf(name: string, variant: ElementVariant): StateLook {
  const look = variant.look ?? {};
  return {
    variant: name,
    ...(variant.tone === undefined ? {} : { tone: variant.tone }),
    ...(look.border === undefined ? {} : { border: { ...look.border } }),
    ...(look.fill === undefined ? {} : { fill: { ...look.fill } }),
    ...(look.corners === undefined ? {} : { corners: look.corners }),
    ...(look.shadow === undefined ? {} : { shadow: look.shadow }),
  };
}

/** Whether two still looks are the same (both missing counts as the same), field by field, key order ignored. */
export function sameLook(a: StateLook | null | undefined, b: StateLook | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  return (
    a.variant === b.variant &&
    a.tone === b.tone &&
    a.corners === b.corners &&
    a.shadow === b.shadow &&
    a.border?.width === b.border?.width &&
    a.border?.tone === b.border?.tone &&
    a.fill?.tone === b.fill?.tone &&
    a.fill?.strength === b.fill?.strength
  );
}
