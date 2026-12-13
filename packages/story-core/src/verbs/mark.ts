import type { TransitionEase } from '../types';
import { commitStill, fullStates, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { assertDistinct, staggerWindows, stillTitle } from './common';
import { isMarker, markerLabels, markersOn, type Marker, type MarkerLabelChoice } from './highlight-markers';

/** Markers drop onto their map, each with its label, one after the other. Nothing else moves. */
export interface MarkStep {
  /** Markers of one map in the order they appear, or the map: all its markers. */
  markers: string[];
  /** What appears with each: its name, its name and figure, or nothing. Omitted: `name`. */
  label?: MarkerLabelChoice;
  /** All at once. Omitted: one after the other. */
  together?: true;
  line: string;
  title?: string;
  /** Omitted: longer with more markers, and at most 2.4. */
  seconds?: number;
  ease?: TransitionEase;
}

const VISIBLE = 0.01;
/** The time of one marker, what each more adds, and the most: an audience should not wait longer for the next word. */
const SECONDS = { together: 0.8, base: 0.5, each: 0.3, most: 2.4 } as const;

export function mark(draft: StoryDraft, step: MarkStep): StoryDraft {
  const still = requireStill(draft, 'mark');
  assertDistinct(step.markers, 'mark');
  const { mapId, markers } = markersToShow(draft, step.markers);
  if (!isVisible(still, mapId)) throw new Error(`"mark": the map "${mapId}" is not on screen`);
  const states = fullStates(draft);
  const there = markers.find(({ id }) => (states[id]?.opacity ?? 0) > VISIBLE);
  if (there) throw new Error(`"mark": the marker "${there.id}" shows already; use "highlight" to stress it`);
  const parts = markers.map((marker) => ({ id: marker.id, labels: markerLabels(marker, step.label ?? 'name', 'mark') }));
  const shown = new Set(parts.flatMap(({ id, labels }) => [id, ...labels]));
  const windows = step.together ? {} : staggerWindows(parts.map(({ id }) => id));
  const seconds = step.together ? SECONDS.together : Math.min(SECONDS.most, SECONDS.base + SECONDS.each * markers.length);
  return commitStill(
    {
      ...draft,
      held: new Set([...draft.held].filter((id) => !shown.has(id))),
      faint: Object.fromEntries(Object.entries(draft.faint).filter(([id]) => !shown.has(id))),
    },
    {
      title: stillTitle(draft, step.markers, draft.title, step.title),
      line: step.line,
      states: still.states,
      camera: still.camera,
      timing: Object.fromEntries(parts.flatMap(({ id, labels }) => (windows[id] ? [id, ...labels].map((each) => [each, windows[id]!]) : []))),
      move: { seconds: step.seconds ?? seconds, ease: step.ease ?? 'settle', path: 'straight' },
    },
  );
}

/** The map a step is about, and its markers in the order they appear. */
function markersToShow(draft: StoryDraft, ids: readonly string[]): { mapId: string; markers: Marker[] } {
  const found = ids.map((id) => {
    const element = requireElement(draft, id);
    if (element.content.kind === 'map') {
      const markers = markersOn(draft, id);
      if (markers.length === 0) throw new Error(`"mark": the map "${id}" has no markers; list them in its "markers"`);
      return { mapId: id, markers };
    }
    if (!isMarker(element) || element.parentId === undefined) throw new Error(`"mark": "${id}" is a ${element.content.kind}, not a marker or a map`);
    return { mapId: element.parentId, markers: [element] };
  });
  const maps = [...new Set(found.map(({ mapId }) => mapId))];
  const [mapId] = maps;
  if (mapId === undefined || maps.length > 1) throw new Error(`"mark" names markers of ${maps.length} maps (${maps.map((id) => `"${id}"`).join(', ')}); use one step per map`);
  return { mapId, markers: [...new Map(found.flatMap(({ markers }) => markers).map((marker) => [marker.id, marker])).values()] };
}
