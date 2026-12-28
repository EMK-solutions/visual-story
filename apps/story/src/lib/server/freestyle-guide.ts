import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { StoryboardMode } from '@/lib/storyboard-doc';
import { overlayGuide } from './guide-overlay';
import type { GuideSettings } from './mixed-guide';

/**
 * The guide of *Freestyle* (ADR-026): the guide of a mode with the sections laid over it that steer towards a layout.
 * Free pictures and the camera come first, areas are one tool among others, and the worked example has no grid.
 */

const FREESTYLE_DIR = path.resolve(process.cwd(), 'mixed', 'v3', 'freestyle');
const freestyleText = (name: string): Promise<string> => readFile(path.join(FREESTYLE_DIR, `${name}.md`), 'utf8');

/** `guide` as it is, or for the style *Freestyle* with `shared.md` and the file of the mode laid over it. The slots are not filled yet. */
export async function withFreestyle(guide: string, { style }: Pick<GuideSettings, 'style'>, mode: StoryboardMode): Promise<string> {
  if (style !== 'freestyle') return guide;
  const [shared, own] = await Promise.all([freestyleText('shared'), freestyleText(mode)]);
  return overlayGuide(overlayGuide(guide, shared), own);
}
