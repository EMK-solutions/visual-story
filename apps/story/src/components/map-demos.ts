import { compileScript, type Project } from '@visual-flow/story-core';
import map001 from '../../scripts/uc-map-001.script.json';
import map002 from '../../scripts/uc-map-002.script.json';
import map003 from '../../scripts/uc-map-003.script.json';
import map004 from '../../scripts/uc-map-004.script.json';
import map006 from '../../scripts/uc-map-006.script.json';
import map007 from '../../scripts/uc-map-007.script.json';
import map008 from '../../scripts/uc-map-008.script.json';
import map009 from '../../scripts/uc-map-009.script.json';
import map010 from '../../scripts/uc-map-010.script.json';
import map011 from '../../scripts/uc-map-011.script.json';
import map014 from '../../scripts/uc-map-014.script.json';
import map015 from '../../scripts/uc-map-015.script.json';
import map016 from '../../scripts/uc-map-016.script.json';

/**
 * The map use cases of the catalogue (`use-cases/maps.md`) as player demos, compiled when opened.
 * UC-MAP-005 and UC-MAP-012 are the verb demos `verb-swap` and `verb-mark`. Labels are the catalogue titles.
 */
export const MAP_DEMOS = {
  'uc-map-001': { label: 'Countries light up one by one', script: map001 },
  'uc-map-002': { label: 'One country in focus, the others step back', script: map002 },
  'uc-map-003': { label: 'Zoom from the map into a country and show its numbers', script: map003 },
  'uc-map-004': { label: 'A country leaves the map and becomes the legend', script: map004 },
  'uc-map-006': { label: 'From continent to country', script: map006 },
  'uc-map-007': { label: 'A country opens into its regions', script: map007 },
  'uc-map-008': { label: 'A photo inside the country', script: map008 },
  'uc-map-009': { label: 'The map tips back', script: map009 },
  'uc-map-010': { label: 'Countries rise out of the map', script: map010 },
  'uc-map-011': { label: 'Regions coloured by value, with a legend', script: map011 },
  'uc-map-014': { label: 'Map on one side, a ranking on the other', script: map014 },
  'uc-map-015': { label: 'Map and key figures, country by country', script: map015 },
  'uc-map-016': { label: 'Map beside the card of each country', script: map016 },
} as const;

export type MapDemoFixtureId = keyof typeof MAP_DEMOS;

export function mapDemoStory(id: MapDemoFixtureId): Project {
  return compileScript(MAP_DEMOS[id].script);
}
