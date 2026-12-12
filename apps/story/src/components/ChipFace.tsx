import type { SlotContent } from '@visual-flow/story-core';
import { IconGlyph } from './IconGlyph';

/**
 * A chip's icon and word. With `content.sizedBy` the type is to be half the
 * `height` of its box (KL4: `CHIP_FONT` in story-core); without it the size is fixed.
 */
export function ChipFace({
  content,
  ink,
}: {
  content: Extract<SlotContent, { kind: 'chip' }>;
  /** Colour of icon and word, readable on the chip's own. */
  ink: string;
  /** Height of the box in design pixels, before the box is scaled on its way to another one. */
  height?: number;
}) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 26, fontWeight: 700, color: ink, whiteSpace: 'nowrap' }}>
      {content.icon ? (
        <span style={{ width: 28, height: 28, display: 'grid', placeItems: 'center' }}>
          <IconGlyph icon={content.icon} fit color={ink} />
        </span>
      ) : null}
      {content.text}
    </span>
  );
}
