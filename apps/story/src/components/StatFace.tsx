import type { SlotContent } from '@visual-flow/story-core';

type StatContent = Extract<SlotContent, { kind: 'stat' }>;

/** Type sizes and box heights of a stat that follows its box, at natural size: the same as `measureStat` in story-core. */
const NATURAL = { number: 150, caption: 56, side: 56, gap: 8 };
const HEIGHT = { plain: 268, captioned: 350, wrapped: 414 };
const CAPTION_LINE = 1.15;
/** Type sizes of one that does not. */
const FIXED = { number: 112, caption: 34, side: 44, gap: 8 };

/**
 * A large number and its label. With `content.sizedBy` the type follows `height`, the box
 * the number is drawn in (`measureStat` in story-core has the same proportions), and the
 * number counts up from 0 while `counted` runs from 0 to 1; without it the sizes are fixed.
 */
export function StatFace({
  content,
  accent,
  muted,
  value,
  counted = 1,
  height,
}: {
  content: StatContent;
  accent: string;
  /** Colour of the label. */
  muted: string;
  /** The number on this frame. Omitted: the one of the content. */
  value?: number;
  /** Share of the number it has counted up to. */
  counted?: number;
  /** Height of the box in design pixels, before the box is scaled on its way to another one. */
  height?: number;
}) {
  const final = value ?? content.value;
  const shown = formatStat(content, final * counted);
  if (content.sizedBy !== 'box' || height === undefined) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: FIXED.gap, width: '100%', padding: `0 ${FIXED.side}px`, boxSizing: 'border-box' }}>
        <span style={{ fontSize: FIXED.number, fontWeight: 750, color: accent, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{shown}</span>
        <span style={{ fontSize: FIXED.caption, fontWeight: 600, color: muted }}>{content.label}</span>
      </div>
    );
  }
  const scale = height / (content.labelLines ? HEIGHT.wrapped : content.label ? HEIGHT.captioned : HEIGHT.plain);
  const caption = NATURAL.caption * scale;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: NATURAL.gap * scale, width: '100%', height: '100%', padding: `0 ${NATURAL.side * scale}px`, boxSizing: 'border-box', textAlign: 'center' }}>
      {/* The number in its final width sets the box, so the digits that come do not move it. */}
      <span style={{ display: 'grid', fontSize: NATURAL.number * scale, fontWeight: 750, lineHeight: 1, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        <span aria-hidden style={{ gridArea: '1 / 1', visibility: 'hidden' }}>{formatStat(content, final)}</span>
        <span style={{ gridArea: '1 / 1', color: accent }}>{shown}</span>
      </span>
      {/* With room for two lines a caption of one keeps it too, so the numbers of a row stand on one line. */}
      {content.label || content.labelLines ? (
        <span style={{ fontSize: caption, lineHeight: CAPTION_LINE, fontWeight: 600, color: muted, ...(content.labelLines ? { minHeight: caption * CAPTION_LINE * 2, textWrap: 'balance' as const } : { whiteSpace: 'nowrap' as const }) }}>{content.label}</span>
      ) : null}
    </div>
  );
}

/** A stat's number with its prefix, suffix, decimals and thousands separators. */
function formatStat(content: { prefix?: string; suffix?: string; decimals?: number }, value: number): string {
  const decimals = content.decimals ?? 0;
  const number = value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${content.prefix ?? ''}${number}${content.suffix ?? ''}`;
}
