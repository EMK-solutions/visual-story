import type { ContentOf } from '../kinds';
import { MAP_FOCUS } from '../maps/colors';
import { childrenOf } from '../nesting';
import type { Element } from '../types';
import type { StoryDraft } from './builder';
import type { MapLook } from './map-look';

/** Markers of a map in the steps that show and emphasise them. */

export interface Marker {
  id: string;
  content: ContentOf<'marker'>;
}

export const isMarker = (element: Element): element is Element & Marker => element.content.kind === 'marker';
export const markersOn = (draft: StoryDraft, mapId: string): Marker[] => childrenOf(draft.elements, mapId).filter(isMarker);

export type MarkerLabelChoice = 'none' | 'name' | 'figure';

/** The labels of a marker that a step brings in: `figure` is name and figure. */
export function markerLabels({ id, content }: Marker, label: MarkerLabelChoice, verb: string): string[] {
  if (label === 'none') return [];
  if (label === 'figure' && content.figureId === undefined) throw new Error(`"${verb}": "${id}" has no figure to show`);
  return [content.nameId, ...(label === 'figure' ? [content.figureId] : [])].filter((each) => each !== undefined);
}

/** The faint elements that are not on this map: a step that sets the look of the whole map starts from none. */
export function faintElsewhere({ elements, faint }: StoryDraft, mapId: string): Record<string, number> {
  const parts = new Set(childrenOf(elements, mapId).flatMap(({ id }) => [id, ...childrenOf(elements, id).map((label) => label.id)]));
  return Object.fromEntries(Object.entries(faint).filter(([id]) => !parts.has(id)));
}

export interface MarkerLooks {
  /** Labels that appear. */
  shown: string[];
  /** Figures that hide until a step asks for them again. */
  hidden: string[];
  /** Opacity of the markers that step back, and of their labels. */
  faint: Record<string, number>;
  looks: Record<string, MapLook>;
}

/**
 * How the markers of a map look when a step highlights: the named ones are emphasised,
 * the others that show stay as they are, or step back.
 */
export function markerLooks(draft: StoryDraft, mapId: string, named: readonly Marker[], step: { others?: 'keep' | 'dim'; label?: MarkerLabelChoice }): MarkerLooks {
  const waiting = named.find(({ id }) => draft.held.has(id));
  if (waiting) throw new Error(`"highlight": the marker "${waiting.id}" does not show yet; show it with "mark" first`);
  const namedIds = new Set(named.map(({ id }) => id));
  const back = step.others === 'dim' ? markersOn(draft, mapId).filter(({ id }) => !namedIds.has(id) && !draft.held.has(id)) : [];
  const faintIds = back.flatMap(({ id, content }) => [id, content.nameId, content.figureId].filter((each) => each !== undefined));
  return {
    shown: named.flatMap((marker) => markerLabels(marker, step.label ?? 'name', 'highlight')),
    hidden: back.flatMap(({ content }) => content.figureId ?? []),
    faint: Object.fromEntries(faintIds.map((id) => [id, MAP_FOCUS.labelOpacity])),
    looks: Object.fromEntries([...back.map(({ id }) => [id, { highlight: 0 }]), ...named.map(({ id }) => [id, { highlight: 1 }])]),
  };
}
