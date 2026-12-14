import { DEFAULT_PALETTE, stageBackground, stageLook } from '../theme';
import type { ContentOf } from '../kinds';
import type { ColorScale, Element, Project, ToneRole } from '../types';
import { formatStat } from '../verbs/stat-value';
import { MAP_COLORS, retint, scaleColors } from './colors';
import { roundTo, scaleDecimals, scaleEdges, scaleStep } from './scale';

/** The colour of a region when it is highlighted. */
export interface RegionPaint {
  color: string;
  /** Its step on the map's colour scale, from 1. */
  step?: number;
  isNoData: boolean;
  /** The file of the picture that fills it instead of `color`. */
  photo?: string;
}

const HEX = /^#[0-9a-f]{6}$/i;

/** A tone in the project's palette. Maps mix colours, so an entry that is not `#rrggbb` counts as missing. */
function toneHex(project: Pick<Project, 'theme'>, tone: ToneRole): string {
  const own = project.theme?.palette[tone];
  return own !== undefined && HEX.test(own) ? own : DEFAULT_PALETTE[tone];
}

/** What a map is drawn with besides the colours of its lit regions. */
export interface MapColors {
  /** Quiet land. */
  land: string;
  /** Borders, as if the land were cut there: the stage shows through. */
  border: string;
  /** A lit region without data. */
  noData: string;
}

/** The colours of maps in the project's theme: its background, and greys in the tint of its `neutral`. */
export function mapColors(project: Pick<Project, 'theme'>): MapColors {
  const { land, noData } = MAP_COLORS[stageLook(project)];
  const tinted = (grey: string): string => retint(grey, DEFAULT_PALETTE.neutral, toneHex(project, 'neutral'));
  return { land: tinted(land), border: stageBackground(project), noData: tinted(noData) };
}

/**
 * The colour of a lit region: its step on the map's colour scale, or the colour for
 * `null` (no data). Without a value, its tone.
 */
export function regionPaint(project: Pick<Project, 'story' | 'theme'>, regionId: string): RegionPaint {
  const region = project.story.elements.find(({ id }) => id === regionId);
  if (region?.content.kind !== 'region') throw new Error(`"${regionId}" is not a region`);
  const { value, photo } = region.content;
  const map = project.story.elements.find(({ id }) => id === region.parentId)?.content;
  const scale = map?.kind === 'map' ? map.scale : undefined;
  if (!scale || value === undefined) return { color: toneHex(project, region.tone ?? 'primary'), isNoData: false, ...(photo === undefined ? {} : { photo }) };
  if (value === null) return { color: mapColors(project).noData, isNoData: true };
  const step = scaleStep(scale, value);
  return { color: stepColors(project, scale)[step - 1] as string, step, isNoData: false };
}

const stepColors = (project: Pick<Project, 'theme'>, { tone = 'primary', breaks }: ColorScale): string[] => scaleColors(toneHex(project, tone), breaks.length + 1, stageLook(project));

/** What a legend shows, ready to draw. */
export interface LegendModel {
  title?: string;
  /** Light to dark. */
  steps: Array<{ step: number; color: string }>;
  /** At the edges of the steps, one more than there are steps: the lowest value, the limits, the highest value. */
  labels: string[];
  /** There when a region of the map has no data. */
  noData?: { label: string; color: string };
  /** What the height of a raised country means. */
  heights?: string;
}

/** The words of a legend, which its size depends on. */
export function legendText(content: ContentOf<'legend'>, elements: readonly Element[]): { scale: ColorScale; labels: string[]; noData?: string; heights?: string } {
  const map = elements.find(({ id }) => id === content.mapId)?.content;
  const scale = map?.kind === 'map' ? map.scale : undefined;
  if (!scale) throw new Error(`The legend explains the map "${content.mapId}", which has no colour scale`);
  const hasGap = elements.some(({ parentId, content: each }) => parentId === content.mapId && each.kind === 'region' && each.value === null);
  const decimals = content.decimals ?? scaleDecimals(scale);
  return { scale, labels: scaleEdges(scale).map((value) => formatStat({ ...content, decimals }, roundTo(value, decimals))), ...(hasGap ? { noData: content.noData ?? 'No data' } : {}), ...(content.heights === undefined ? {} : { heights: content.heights }) };
}

export function legendModel(project: Pick<Project, 'story' | 'theme'>, legendId: string): LegendModel {
  const content = project.story.elements.find(({ id }) => id === legendId)?.content;
  if (content?.kind !== 'legend') throw new Error(`"${legendId}" is not a legend`);
  const { scale, labels, noData, heights } = legendText(content, project.story.elements);
  return {
    ...(content.title ? { title: content.title } : {}),
    steps: stepColors(project, scale).map((color, index) => ({ step: index + 1, color })),
    labels,
    ...(noData !== undefined ? { noData: { label: noData, color: mapColors(project).noData } } : {}),
    ...(heights === undefined ? {} : { heights }),
  };
}
