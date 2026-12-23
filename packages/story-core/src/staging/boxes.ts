import type { Frame, ViewBox } from '../types';
import { DEFAULT_SHARE, type Staging, type StagingBoxes } from './types';

/**
 * The corner box of a speaker over the animation: its width as a share of the output's width, its height as a
 * multiple of its width, and its distance from the side edge and the bottom edge in output pixels. The grids of the guide leave this place free
 * (`apps/story/mixed/v3/layouts/over-*.md`, tested in `over-examples.test.ts`): change both together.
 */
export const OVER_SLOT = {
  landscape: { widthShare: 0.28, heightRatio: 1 },
  portrait: { widthShare: 0.45, heightRatio: 4 / 3 },
  margin: 48,
} as const;

export const isLandscape = ({ designWidth, designHeight }: Frame): boolean => designWidth > designHeight;

export const outputBox = ({ designWidth, designHeight }: Frame): ViewBox => ({ x: 0, y: 0, width: designWidth, height: designHeight });

function cornerBox(corner: 'bottom-left' | 'bottom-right', frame: Frame): ViewBox {
  const { widthShare, heightRatio } = isLandscape(frame) ? OVER_SLOT.landscape : OVER_SLOT.portrait;
  const width = Math.round(widthShare * frame.designWidth);
  const height = Math.round(width * heightRatio);
  return {
    x: corner === 'bottom-left' ? OVER_SLOT.margin : frame.designWidth - OVER_SLOT.margin - width,
    y: frame.designHeight - OVER_SLOT.margin - height,
    width,
    height,
  };
}

/** The boxes of a staging in the output `frame`. Viewport and slot of `beside` and `stacked` tile the output. */
export function stagingBoxes(staging: Staging, frame: Frame): StagingBoxes {
  const output = outputBox(frame);
  switch (staging.kind) {
    case 'content':
      return { viewport: output, slot: null };
    case 'speaker':
      return { viewport: null, slot: output };
    case 'over':
      return { viewport: output, slot: cornerBox(staging.corner, frame) };
    case 'beside': {
      const width = Math.round((output.width * (staging.share ?? DEFAULT_SHARE.beside)) / 100);
      const rest = output.width - width;
      const isLeft = staging.side === 'left';
      return {
        viewport: { ...output, x: isLeft ? rest : 0, width },
        slot: { ...output, x: isLeft ? 0 : width, width: rest },
      };
    }
    case 'stacked': {
      const height = Math.round((output.height * (staging.share ?? DEFAULT_SHARE.stacked)) / 100);
      const rest = output.height - height;
      const isTop = staging.speaker === 'top';
      return {
        viewport: { ...output, y: isTop ? rest : 0, height },
        slot: { ...output, y: isTop ? 0 : height, height: rest },
      };
    }
  }
}
