import { compileScript, type Project } from '@visual-flow/story-core';
import boxes from '../../scripts/verb-boxes.script.json';
import regroup from '../../scripts/verb-regroup.script.json';
import grow from '../../scripts/uc-list-003.script.json';
import count from '../../scripts/uc-data-001.script.json';
import connect from '../../scripts/uc-struct-005.script.json';
import place from '../../scripts/place-layouts.script.json';
import explain from '../../scripts/explain-layouts.script.json';
import focus from '../../scripts/focus-child.script.json';
import decompose from '../../scripts/uc-struct-006.script.json';
import zoom from '../../scripts/order-flow.script.json';
import travel from '../../scripts/card-styles.script.json';
import highlight from '../../scripts/map-light.script.json';
import mark from '../../scripts/uc-map-012.script.json';
import zoomRegion from '../../scripts/map-zoom.script.json';
import open from '../../scripts/map-states.script.json';
import swap from '../../scripts/uc-map-005.script.json';
import raise from '../../scripts/map-top-markets.script.json';
import corner from '../../scripts/map-corner.script.json';

/**
 * The verb demos of the player, in the sections *Patterns* and *Maps*: one script per verb of the story script (`motion-verbs.md`),
 * compiled when it is opened. Its label names the verbs it shows first.
 */
export const VERB_DEMOS = {
  'verb-grow': { label: 'grow: a list builds row by row', script: grow },
  'verb-count': { label: 'count: a number counts up', script: count },
  'verb-connect': { label: 'connect, reshape: titled containers', script: connect },
  'verb-boxes': { label: 'boxes: containers that fill', script: boxes },
  'verb-place': { label: 'place: one whole picture at a time', script: place },
  'verb-explain': { label: 'explain: a thing and its parts', script: explain },
  'verb-focus': { label: 'focus: into one part', script: focus },
  'verb-decompose': { label: 'decompose, recompose: an icon becomes the header', script: decompose },
  'verb-regroup': { label: 'regroup: cards gather around a hub', script: regroup },
  'verb-zoom': { label: 'zoom: into one step', script: zoom },
  'verb-travel': { label: 'travel: on to new space', script: travel },
  'verb-highlight': { label: 'highlight: countries by value', script: highlight },
  'verb-mark': { label: 'mark: offices drop onto the map', script: mark },
  'verb-zoom-region': { label: 'zoom, back: close to a country', script: zoomRegion },
  'verb-open': { label: 'open: a country into its states', script: open },
  'verb-swap': { label: 'swap: the next country in the corner', script: swap },
  'verb-raise': { label: 'tilt, raise: the map tips back, markets rise', script: raise },
  'verb-corner': { label: 'decompose into a corner, recompose', script: corner },
} as const;

export type VerbDemoFixtureId = keyof typeof VERB_DEMOS;

export function verbDemoStory(id: VerbDemoFixtureId): Project {
  return compileScript(VERB_DEMOS[id].script);
}
