import type { SlotContent } from '@visual-flow/story-core';
import { IconGlyph } from './IconGlyph';

/** The type of a chip with `sizedBy: 'box'`, as a share of its box height: `CHIP_FONT` in story-core. At the 52 px of a status chip the type is 26 px, the icon 28 px and the gap 10 px. */
const FONT_SHARE = 0.5;
const ICON_SHARE = 28 / 52;
const GAP_SHARE = 10 / 52;
/** Type and icon of a chip that does not follow its box. */
const FIXED = { font: 26, icon: 28, gap: 10 };

/**
 * A chip's icon and word. With `content.sizedBy` the type follows the `height` of
 * its box, so a status chip or a number badge scales with its card; without it the size is fixed.
 */
export function ChipFace({
  content,
  ink,
  height,
}: {
  content: Extract<SlotContent, { kind: 'chip' }>;
  /** Colour of icon and word, readable on the chip's own. */
  ink: string;
  /** Height of the box in design pixels, before the box is scaled on its way to another one. */
  height?: number;
}) {
  const isFollowing = content.sizedBy === 'box' && height !== undefined;
  const font = isFollowing ? height * FONT_SHARE : FIXED.font;
  const icon = isFollowing ? height * ICON_SHARE : FIXED.icon;
  const gap = isFollowing ? height * GAP_SHARE : FIXED.gap;
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap, fontSize: font, fontWeight: 700, ...(isFollowing ? { lineHeight: 1 } : {}), color: ink, whiteSpace: 'nowrap' }}>
      {content.icon ? (
        <span style={{ width: icon, height: icon, display: 'grid', placeItems: 'center' }}>
          <IconGlyph icon={content.icon} fit={isFollowing ? 'whole' : true} color={ink} />
        </span>
      ) : null}
      {content.text}
    </span>
  );
}
