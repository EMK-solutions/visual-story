import type { AppPanelIcon, AppPanelProfile } from '@emk/app-nav';
import { Clapperboard, FlaskConical, Images, LayoutGrid, Play, Table2 } from 'lucide-react';
import { SITE_AREAS } from './site-areas';

/** An icon per page: with icons only, the panel shows nothing else. A test checks that none is missing. */
const PAGE_ICONS: Readonly<Record<string, AppPanelIcon>> = {
  '/': Play,
  '/create': Clapperboard,
  '/lab': FlaskConical,
  '/lab/storyboard': Table2,
  '/review/frames': Images,
  '/lab/gallery': LayoutGrid,
};

/** The areas of the app as the sections of the left panel. */
export const STORY_PANEL: AppPanelProfile = {
  id: 'story',
  label: 'Visual Story',
  sections: SITE_AREAS.map((area) => ({
    id: area.label.toLowerCase(),
    label: area.label,
    defaultExpanded: true,
    destinations: area.pages.map(({ href, label }) => ({
      id: href,
      label,
      href,
      icon: PAGE_ICONS[href],
      match: href === '/' ? ('exact' as const) : undefined,
    })),
  })),
};
