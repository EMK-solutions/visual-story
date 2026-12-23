import { COLOUR_TONES, DEFAULT_PALETTE, stageBackground, THEME_PRESETS, type Project, type ThemePresetId, type ToneRole } from '@visual-flow/story-core';
import type { StoryboardSettings } from '@/lib/storyboard-doc';
import { hasOwnPalette, lookOfVersion, newLookOf, themeFor } from '@/lib/version-look';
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

/** Null when the look is the same, for an animated draft, when the answer is gone, and when the colours differ but the version has no guide record (the server refuses that). */
export function newLookOffer(settings: StoryboardSettings, { version, project, answer }: LoadedBoard): NewLookOffer | null {
  if (version.mode === 'animated' || answer === null) return null;
  const current = lookOfVersion(version, project);
  const look = newLookOf(settings, current, hasOwnPalette(answer));
  if (look === null || (look.theme !== current.theme && version.input.guide === undefined)) return null;
  return { versionId: version.id, from: lookWords(current), to: lookWords(look) };
}

/** What a run of scenes changes in the look of the key frames it keeps. */
export interface KeptLookChange {
  colours: boolean;
  font: boolean;
}

const ROLES: readonly ToneRole[] = [...COLOUR_TONES, 'surface', 'ink'];

/** Whether the project looks different in the preset; the model's colours can be the same as those of one. */
function hasOtherColours(project: Project, id: ThemePresetId): boolean {
  const { palette, background } = THEME_PRESETS[id];
  const drawn = project.theme?.palette;
  const isSame = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
  return !isSame(stageBackground(project), background) || ROLES.some((role) => !isSame(drawn?.[role] ?? DEFAULT_PALETTE[role], palette[role]));
}

/** The server draws the whole new storyboard, kept scenes too, in the theme of `themeFor` and the font of the Brief. */
export function keptLookChange(settings: StoryboardSettings, { version, project }: LoadedBoard): KeptLookChange {
  const current = lookOfVersion(version, project);
  const theme = themeFor(settings, current);
  return { colours: theme !== null && hasOtherColours(project, theme), font: settings.font !== current.font };
}
