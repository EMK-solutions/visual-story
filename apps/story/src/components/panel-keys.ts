/** Keys that belong to the app's left panel, so that a page's window shortcuts leave them alone. */

/** The panel itself; on a narrow screen it is a sheet. */
const PANEL = '[data-sidebar="sidebar"]';
/** The panel while it lies over the page: floating on a wide screen, or the sheet. */
const PANEL_OVER_PAGE = '[data-peek="true"][data-panel-visible="true"], [data-sidebar="sidebar"][data-mobile="true"]';

const escapes = new WeakSet<Event>();

// Noted on the way in: by the time a page's handler runs, the panel may already have closed.
if (typeof window !== 'undefined') {
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && document.querySelector(PANEL_OVER_PAGE) !== null) escapes.add(event);
    },
    true,
  );
}

/** Whether a key was pressed in the panel, or is the Escape that closes it. */
export const isPanelKey = (event: KeyboardEvent): boolean =>
  escapes.has(event) || (event.target instanceof Element && event.target.closest(PANEL) !== null);
