import type { ContentOf } from '../kinds';
import { MAP_FOCUS } from '../maps/colors';
import { childrenOf } from '../nesting';
import type { Element, TransitionEase } from '../types';
import type { Box } from './arrange';
import { commitStill, fullStates, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { assertDistinct, stillTitle } from './common';
import { assertCounted } from './count';
import { exchanged, type ExchangeFields } from './exchange';
import { cornerBox, legendSize, type Corner } from './map-layout';
import { halfNow, viewOfMap } from './map-side';
import { mergedLooks, type MapLook } from './map-look';
import { raiseLooks, type RaiseChoice } from './raise-regions';
import { faintElsewhere, isMarker, markerLooks, markersOn, type Marker } from './highlight-markers';

/**
 * Regions of a map light up in their own colour, and markers get larger, together, while the
 * map, its parts and the camera stay where they are. `others` says what those that were
 * lit or shown before do.
 */
export interface HighlightStep extends ExchangeFields {
  /** Regions and markers of one map, or the map itself: all its regions. A marker must show already (`mark`). */
  on: string[];
  /**
   * `keep`: regions lit and markers shown before are at full strength, and the map looks normal.
   * `dim`: they step back, with fainter names and without figures, and the map dims.
   * Omitted: `keep`.
   */
  others?: 'keep' | 'dim';
  /** The labels that appear: `figure` is name and figure. Labels already shown on these regions stay. Omitted: `name`. */
  label?: 'none' | 'name' | 'figure';
  /**
   * Out of a map that is tipped back by 20 degrees or more: the named regions rise (`even`), all to the
   * height that their map names (`raiseHeight`), or go down (`none`). At most five stand raised at
   * once. Omitted: heights stay as they are.
   */
  raise?: RaiseChoice;
  /** A legend of this map that appears with the step, by fading in place. */
  legend?: string;
  /** The corner of the view, or of the half in which the map stands, for the legend. Omitted: `bottom-left`. */
  legendAt?: Corner;
  /** New values of numbers on screen, as in `count`: they count while the region lights up. Omitted: none change. */
  values?: Record<string, number>;
  line: string;
  title?: string;
  seconds?: number;
  ease?: TransitionEase;
}

const VISIBLE = 0.01;
/** With numbers that count to new values, so that the eye can follow both. */
const COUNTING_SECONDS = 1.6;

interface MapRegionElement {
  id: string;
  content: ContentOf<'map-region'>;
}

export function highlight(draft: StoryDraft, step: HighlightStep): StoryDraft {
  const still = requireStill(draft, 'highlight');
  assertDistinct(step.on, 'highlight');
  const { mapId, named, markers } = namedParts(draft, step.on);
  if (!isVisible(still, mapId)) throw new Error(`"highlight": the map "${mapId}" is not on screen`);
  const states = fullStates(draft);
  const namedIds = new Set(named.map(({ id }) => id));
  const lit = regionsOf(draft, mapId).filter(({ id }) => !namedIds.has(id) && (states[id]?.highlight ?? 0) > 0);
  const isDimmed = step.others === 'dim';
  const onMarkers = markerLooks(draft, mapId, markers, step);
  const shown = [...named.flatMap((region) => labelsToShow(region, step.label ?? 'name')), ...onMarkers.shown];
  const hidden = [...(isDimmed ? lit.flatMap(({ content }) => content.figureId ?? []) : []), ...onMarkers.hidden];
  const held = new Set([...draft.held, ...hidden].filter((id) => !shown.includes(id)));
  /** Opacity for the labels of a region that show in this still. */
  const labelLooks = ({ content }: MapRegionElement, opacity: number): Array<[string, MapLook]> =>
    [content.nameId, content.figureId].flatMap((id): Array<[string, MapLook]> => (id !== undefined && !held.has(id) && (shown.includes(id) || (states[id]?.opacity ?? 0) > VISIBLE) ? [[id, { opacity }]] : []));
  const looks: Record<string, MapLook> = {
    [mapId]: { dim: isDimmed ? MAP_FOCUS.dim : 0 },
    ...Object.fromEntries(lit.flatMap((region) => [[region.id, { highlight: isDimmed ? MAP_FOCUS.steppedBack : 1 }], ...labelLooks(region, isDimmed ? MAP_FOCUS.labelOpacity : 1)])),
    ...Object.fromEntries(named.flatMap((region) => [[region.id, { highlight: 1 }], ...labelLooks(region, 1)])),
    ...onMarkers.looks,
  };
  assertCounted(draft, step.values ?? {}, 'highlight');
  const isCounting = Object.keys(step.values ?? {}).length > 0;
  const exchange = exchanged(draft, step.replace, 'highlight');
  const legend = legendBox(draft, step, mapId);
  const entering = (opacity: number) => (legend && step.legend !== undefined ? { [step.legend]: { ...legend, opacity } } : {});
  return commitStill(
    { ...draft, held, values: { ...draft.values, ...step.values }, faint: { ...faintElsewhere(draft, mapId), ...onMarkers.faint } },
    {
      title: stillTitle(draft, step.on, draft.title, step.title),
      line: step.line,
      states: { ...still.states, ...entering(1), ...exchange.states },
      park: { ...entering(0), ...exchange.park },
      timing: exchange.timing,
      camera: still.camera,
      looks: mergedLooks(looks, raiseLooks(draft, step, { mapId, named: [...namedIds] })),
      // A marker that grows stays on its place only when its box and its size follow one curve.
      move: { seconds: step.seconds ?? (isCounting ? COUNTING_SECONDS : 1), ease: step.ease ?? (markersOn(draft, mapId).length > 0 ? 'glide' : 'settle'), path: 'straight' },
    },
  );
}

const isMapRegion = (element: Element): element is Element & MapRegionElement => element.content.kind === 'map-region';
const regionsOf = (draft: StoryDraft, mapId: string): MapRegionElement[] => childrenOf(draft.elements, mapId).filter(isMapRegion);

/** The map a step is about, and the regions and markers it names, each once. */
function namedParts(draft: StoryDraft, on: readonly string[]): { mapId: string; named: MapRegionElement[]; markers: Marker[] } {
  const found = on.map((id) => {
    const element = requireElement(draft, id);
    if (element.content.kind === 'map') return { mapId: id, regions: regionsOf(draft, id), markers: [] };
    if (isMarker(element) && element.parentId !== undefined) return { mapId: element.parentId, regions: [], markers: [element] };
    if (!isMapRegion(element) || element.parentId === undefined) throw new Error(`"highlight": "${id}" is a ${element.content.kind}, not a region of a map or a map`);
    return { mapId: element.parentId, regions: [element], markers: [] };
  });
  const maps = [...new Set(found.map(({ mapId }) => mapId))];
  const [mapId] = maps;
  if (mapId === undefined || maps.length > 1) throw new Error(`"highlight" names regions of ${maps.length} maps (${maps.map((id) => `"${id}"`).join(', ')}); use one step per map`);
  const named = [...new Map(found.flatMap(({ regions }) => regions).map((region) => [region.id, region])).values()];
  const markers = found.flatMap((each) => each.markers);
  if (named.length === 0 && markers.length === 0) throw new Error(`"highlight": the map "${mapId}" has no regions; list them in its "regions"`);
  return { mapId, named, markers };
}

/** Where the step's legend appears, as large as its words need in this view. */
function legendBox(draft: StoryDraft, { legend, legendAt }: HighlightStep, mapId: string): Box | undefined {
  if (legend === undefined) {
    if (legendAt !== undefined) throw new Error('"highlight": "legendAt" needs a "legend"');
    return undefined;
  }
  const element = requireElement(draft, legend);
  if (element.content.kind !== 'legend') throw new Error(`"highlight": "${legend}" is a ${element.content.kind}, not a legend`);
  if (element.content.mapId !== mapId) throw new Error(`"highlight": the legend "${legend}" explains the map "${element.content.mapId}", not "${mapId}"`);
  const still = requireStill(draft, 'highlight');
  if (isVisible(still, legend)) throw new Error(`"highlight": the legend "${legend}" is on screen already`);
  const unit = still.camera.width / draft.frame.designWidth;
  const { width, height } = legendSize(element, draft.elements);
  return cornerBox({ width: width * unit, height: height * unit }, viewOfMap(still.camera, halfNow(draft, mapId)), legendAt ?? 'bottom-left');
}

function labelsToShow({ id, content }: MapRegionElement, label: 'none' | 'name' | 'figure'): string[] {
  if (label === 'none') return [];
  if (label === 'figure' && content.figureId === undefined) throw new Error(`"highlight": "${id}" has no figure to show`);
  return [content.nameId, ...(label === 'figure' ? [content.figureId] : [])].filter((each) => each !== undefined);
}
