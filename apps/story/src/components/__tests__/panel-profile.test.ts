import { expect, it } from 'vitest';
import { STORY_PANEL } from '../panel-profile';
import { SITE_AREAS } from '../site-areas';

it('the left panel holds every page of the areas, each with an icon', () => {
  const destinations = STORY_PANEL.sections.flatMap((section) => section.destinations);
  expect(destinations.map(({ href }) => href)).toEqual(SITE_AREAS.flatMap((area) => area.pages.map(({ href }) => href)));
  expect(destinations.filter(({ icon }) => icon === undefined)).toEqual([]);
});
