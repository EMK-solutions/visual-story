import type { StoryboardSettings } from '@/lib/storyboard-doc';
import { hasOwnPalette, lookOfVersion, newLookOf } from '@/lib/version-look';
import type { LoadedBoard } from './loaded-board';
import { lookWords } from './studio-steps';

/** Whether a storyboard can be drawn in the colours and the font of the Brief as it is now. Pure. */

export interface NewLookOffer {
  versionId: string;
  /** 'Midnight, Inter': the look it has. */
  from: string;
  /** The look it would get. */
  to: string;
}

/** Null when the look is the same, for an animated draft, and when the colours differ but the version has no guide record (the server refuses that). */
export function newLookOffer(settings: StoryboardSettings, { version, project, answer }: LoadedBoard): NewLookOffer | null {
  if (version.mode === 'animated') return null;
  const current = lookOfVersion(version, project);
  const look = newLookOf(settings, current, hasOwnPalette(answer));
  if (look === null || (look.theme !== current.theme && version.input.guide === undefined)) return null;
  return { versionId: version.id, from: lookWords(current), to: lookWords(look) };
}
