/** Marks the player's part of a page that has other controls beside it, such as the left panel. */
export const PLAYER_PART = { 'data-player-part': '' };

/**
 * Whether Space belongs to this control and not to the player: a button, link or menu entry outside the marked part.
 * Inside it, Space plays also after a click on a story of the list. A page without a marked part has no such controls.
 */
export function isControlBesidePlayer(target: EventTarget | null): boolean {
  if (!(target instanceof Element) || target.closest('button, a, [role^="menuitem"]') === null) return false;
  const part = document.querySelector('[data-player-part]');
  return part !== null && !part.contains(target);
}
