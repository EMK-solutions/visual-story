import { DEFAULT_PALETTE } from '../theme';
import type { Project, ToneRole } from '../types';

/** The colour of a region when it is highlighted. */
export interface RegionPaint {
  color: string;
  /** Its step on the map's colour scale, from 1. */
  step?: number;
  isNoData: boolean;
}

const HEX = /^#[0-9a-f]{6}$/i;

/** A tone in the project's palette. Maps mix colours, so an entry that is not `#rrggbb` counts as missing. */
function toneHex(project: Pick<Project, 'theme'>, tone: ToneRole): string {
  const own = project.theme?.palette[tone];
  return own !== undefined && HEX.test(own) ? own : DEFAULT_PALETTE[tone];
}

export function regionPaint(project: Pick<Project, 'story' | 'theme'>, regionId: string): RegionPaint {
  const region = project.story.elements.find(({ id }) => id === regionId);
  if (region?.content.kind !== 'region') throw new Error(`"${regionId}" is not a region`);
  return { color: toneHex(project, region.tone ?? 'primary'), isNoData: false };
}
