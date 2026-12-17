import { childrenOf } from '../nesting';
import { DEFAULT_PALETTE, stageLook } from '../theme';
import type { Element, Project } from '../types';
import { isMovedAside } from '../verbs/map-layout';
import { getRegion } from './index';
import { mixColors, relativeLuminance } from './colors';
import { labelsFitLand } from './label-size';
import { regionPaint } from './paint';

const WHITE = '#ffffff';
/**
 * The highlight from which the labels of a strong country turn white, and at which they are
 * white. A country that has stepped back (`MAP_FOCUS.steppedBack`) is pale and lies below it.
 */
const TURNS_WHITE = { from: 0.7, to: 1 } as const;

export interface RegionInk {
  color: string;
  /** How strong the light edge around the words is, 0 to 1: dark words need it, white ones lie on a strong colour only. It goes ahead of the ink, or it would blur the words half-way. */
  edge: number;
  /** Only on a region with a photo: how strong a dark edge around white words is, 0 to 1. Without it they would be lost where the photo is bright. It comes when `edge` has nearly gone. */
  shade?: number;
}

const contrast = (one: number, other: number): number => (Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05);

/** White reads better on this colour than the dark ink of a light stage. */
const isStrong = (color: string): boolean => {
  const own = relativeLuminance(color);
  return contrast(relativeLuminance(WHITE), own) > contrast(relativeLuminance(DEFAULT_PALETTE.ink), own);
};

/** The words of a label, and on how many lines they stand. */
function wordsOf(labels: readonly Element[], id: string | undefined): { text: string; lines?: 2 } | undefined {
  const content = labels.find((label) => label.id === id)?.content;
  return content?.kind === 'text' ? { text: content.text, ...(content.lines ? { lines: content.lines } : {}) } : undefined;
}

/**
 * The ink of a region's name and figure on a light stage, the same for both. White when the
 * region is lit in a strong colour or filled with a photo, and both stay on its land; they would be lost over the sea
 * or on a pale neighbour. A hidden figure counts too, so a name keeps its ink when it appears.
 * `fits`, 0 to 1: how far they do, for a moment between two views (`regionLabelsFit`). Omitted: as in a view of the whole map.
 * The ink follows the highlight, so it changes as gradually as the region itself. Undefined on
 * a dark stage, whose labels are light everywhere.
 */
export function regionInk(project: Pick<Project, 'story' | 'theme'>, regionId: string, highlight: number, fits?: number): RegionInk | undefined {
  if (stageLook(project) === 'dark') return undefined;
  const { color, photo } = regionPaint(project, regionId);
  // A photo is darkened for white words, whatever the tone of its region is.
  const hasStrongColor = photo !== undefined || isStrong(color);
  const share = hasStrongColor ? (fits ?? (regionLabelsFit(project, regionId) ? 1 : 0)) : 0;
  const way = Math.min(1, Math.max(0, (highlight - TURNS_WHITE.from) / (TURNS_WHITE.to - TURNS_WHITE.from)));
  const white = share * way * way * (3 - 2 * way);
  return { color: mixColors(DEFAULT_PALETTE.ink, WHITE, white), edge: (1 - white) ** 2, ...(photo === undefined ? {} : { shade: white ** 2 }) };
}

/** Whether the name and the figure of a region both stay on its land when the camera is `zoom` times as close as a view of the whole map. Omitted: in that view. `isCloseUp`: for the region a zoom went into. `room`: the share of the land's width they may take; a tilted country is drawn lower, so there they need air at its edges. */
export function regionLabelsFit({ story: { elements } }: Pick<Project, 'story'>, regionId: string, zoom = 1, isCloseUp = false, room = 1): boolean {
  const region = elements.find(({ id }) => id === regionId);
  const content = region?.content;
  const place = content?.kind === 'map-region' ? getRegion(content.region) : undefined;
  if (content?.kind !== 'map-region' || !place) throw new Error(`"${regionId}" is not a region`);
  if (region && isCloseUp && isMovedAside(region, elements, zoom)) return true;
  const labels = childrenOf(elements, regionId);
  return labelsFitLand(place, wordsOf(labels, content.nameId), wordsOf(labels, content.figureId), content.nameSize, zoom, isCloseUp, room);
}
