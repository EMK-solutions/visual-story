import type { StoryboardSettings } from '@/lib/storyboard-doc';

/** The look of a story: style, pace, colours and font. All variants share one, unless one has its own (ADR-017). Pure. */
export type StoryLook = Pick<StoryboardSettings, 'style' | 'pace' | 'themeId' | 'font'>;

export const lookOf = ({ style, pace, themeId, font }: StoryLook): StoryLook => ({ style, pace, themeId, font });

type LookPart = keyof StoryLook;
const PARTS: readonly LookPart[] = ['style', 'pace', 'themeId', 'font'];

const isSamePreset = (a: StoryLook['style'] | StoryLook['pace'], b: StoryLook['style'] | StoryLook['pace']): boolean => a.presetId === b.presetId && a.text === b.text;

/** The parts in which two looks differ, in the order of `StoryLook`. */
export function lookDifferences(a: StoryLook, b: StoryLook): LookPart[] {
  return PARTS.filter((part) => (part === 'style' || part === 'pace' ? !isSamePreset(a[part], b[part]) : a[part] !== b[part]));
}

export const isSameLook = (a: StoryLook, b: StoryLook): boolean => lookDifferences(a, b).length === 0;
