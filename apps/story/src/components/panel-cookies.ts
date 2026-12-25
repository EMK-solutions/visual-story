import type { SidebarPreferences } from '@emk/app-nav';

/** Goes before the names of the cookies that keep the layout of the left panel. The server reads them too. */
export const PANEL_COOKIES = 'story';

/**
 * The layout for a person who has chosen none: the panel is closed, and opens over the page from the menu button.
 * The pages keep their width for their own columns.
 */
export const PANEL_DEFAULTS: SidebarPreferences = {
  layout: 'expanded',
  visible: false,
  edgeReveal: false,
  floatOverPage: true,
  hideOnItemSelect: false,
};
