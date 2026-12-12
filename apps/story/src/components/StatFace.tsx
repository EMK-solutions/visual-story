import type { SlotContent } from '@visual-flow/story-core';

/**
 * A large number and its label. With `content.sizedBy` the type is to follow
 * `height`, the box the number is drawn in (KL4: `measureStat` in story-core has
 * the same proportions); without it the sizes are fixed.
 */
export function StatFace({
  content,
  accent,
  muted,
  value,
  counted = 1,
}: {
  content: Extract<SlotContent, { kind: 'stat' }>;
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
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, width: '100%', padding: '0 44px', boxSizing: 'border-box' }}>
      <span style={{ fontSize: 112, fontWeight: 750, color: accent, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
        {formatStat(content, (value ?? content.value) * counted)}
      </span>
      <span style={{ fontSize: 34, fontWeight: 600, color: muted }}>{content.label}</span>
    </div>
  );
}

/** A stat's number with its prefix, suffix, decimals and thousands separators. */
function formatStat(content: { prefix?: string; suffix?: string; decimals?: number }, value: number): string {
  const decimals = content.decimals ?? 0;
  const number = value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${content.prefix ?? ''}${number}${content.suffix ?? ''}`;
}
