import type { Size } from '../arrange';

/** `main` is this much larger than the items, in the layouts `tree` and `sides`. */
export const MAIN_RATIO = 1.3;
/** Items that fill their cell can be larger than that: `main` then grows beyond its ratio, up to this one, until it covers so much more than one of them. */
const MAIN_RATIO_MAX = 1.6;
const MAIN_COVERS = 1.5;

/**
 * The scale at which `main` is clearly larger than an item, which is drawn `peer` large
 * at `peerScale`. `room`: the largest that fits, which only limits what goes beyond the
 * ratio. `own`: how much larger the picture makes it on top (`bigger`).
 */
export function mainScale(natural: Size, peer: Size, peerScale: number, room: number, own = 1): number {
  const covering = Math.sqrt((MAIN_COVERS * peer.width * peer.height) / (natural.width * natural.height));
  return Math.max(MAIN_RATIO * own * peerScale, Math.min(covering, MAIN_RATIO_MAX * peerScale, room));
}
