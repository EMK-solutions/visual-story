import { DEFAULT_SHARE, type Staging } from '@visual-flow/story-core';
import { speakerTitle } from '@/lib/layout-words';
import type { StoryShape } from '@/lib/story-format';

/** The layouts an author can choose, for *Format* in Brief and *Layout* in Script. Pure. */

export type LayoutId = 'none' | 'left' | 'right' | 'above' | 'below' | 'corner-left' | 'corner-right' | 'only';

export interface LayoutOption {
  id: LayoutId;
  title: string;
  staging: Staging;
}

export interface LayoutOptionsInput {
  /** Also *Speaker only*, last: for a scene, not for a story. */
  hasSpeakerOnly?: boolean;
  /** Where another option takes its room for the animation from; default: the current layout. */
  shareOf?: Staging;
}

const STAGINGS: Readonly<Record<LayoutId, Staging>> = {
  none: { kind: 'content' },
  left: { kind: 'beside', side: 'left' },
  right: { kind: 'beside', side: 'right' },
  above: { kind: 'stacked', speaker: 'top' },
  below: { kind: 'stacked', speaker: 'bottom' },
  'corner-left': { kind: 'over', corner: 'bottom-left' },
  'corner-right': { kind: 'over', corner: 'bottom-right' },
  only: { kind: 'speaker' },
};

const IDS: Readonly<Record<StoryShape, readonly LayoutId[]>> = {
  '16:9': ['none', 'left', 'right', 'corner-left', 'corner-right'],
  '9:16': ['none', 'below', 'above', 'corner-left', 'corner-right'],
};

export function layoutIdOf(staging: Staging): LayoutId {
  switch (staging.kind) {
    case 'content':
      return 'none';
    case 'speaker':
      return 'only';
    case 'beside':
      return staging.side;
    case 'stacked':
      return staging.speaker === 'top' ? 'above' : 'below';
    case 'over':
      return staging.corner === 'bottom-left' ? 'corner-left' : 'corner-right';
  }
}

/** The layout with the share of another one of its kind; without one, as it is. */
function withShareOf(staging: Staging, other: Staging): Staging {
  if (staging.kind === 'beside' && other.kind === 'beside' && other.share !== undefined) return { ...staging, share: other.share };
  if (staging.kind === 'stacked' && other.kind === 'stacked' && other.share !== undefined) return { ...staging, share: other.share };
  return staging;
}

/** The layouts for a shape in the order of their cards. The current one is as it is; another one of the same kind keeps the share. */
export function layoutOptions(shape: StoryShape, current: Staging, { hasSpeakerOnly = false, shareOf = current }: LayoutOptionsInput = {}): LayoutOption[] {
  const chosen = layoutIdOf(current);
  const ids = hasSpeakerOnly ? [...IDS[shape], 'only' as const] : IDS[shape];
  return ids.map((id) => {
    const staging = id === chosen ? current : withShareOf(STAGINGS[id], shareOf);
    return { id, title: speakerTitle(staging), staging };
  });
}

export interface ShareChoice {
  share: number;
  staging: Staging;
}

/** The two shares of a layout that has them, else none. The default share is not written, as in a layout chosen anew. */
export function shareChoices(staging: Staging): ShareChoice[] {
  if (staging.kind === 'beside') {
    const { kind, side } = staging;
    return [
      { share: DEFAULT_SHARE.beside, staging: { kind, side } },
      { share: 70, staging: { kind, side, share: 70 } },
    ];
  }
  if (staging.kind === 'stacked') {
    const { kind, speaker } = staging;
    return [
      { share: DEFAULT_SHARE.stacked, staging: { kind, speaker } },
      { share: 60, staging: { kind, speaker, share: 60 } },
    ];
  }
  return [];
}
