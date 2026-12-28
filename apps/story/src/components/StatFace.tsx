'use client';

import type { CSSProperties } from 'react';
import { LOOK_WEIGHTS, STAT_GAP, STAT_SIDE, TEXT_STYLES, formatStat, statFit, statLines, type StatContent } from '@visual-flow/story-core';
import type { HandLetters } from './label-color';
import { useStageMeasuring } from './stage-measuring';

/** The rows of the text-style table a stat that follows its box is drawn by, as the engine measures it. */
const NUMBER = TEXT_STYLES['stat-number'];
const LABEL = TEXT_STYLES['stat-label'];
/** What the author changed on the letters. Bold is how both are drawn by themselves. */
const byHandStyle = ({ weight, italic, color }: HandLetters = {}): CSSProperties => ({ ...(weight === 'regular' ? { fontWeight: LOOK_WEIGHTS.regular } : {}), ...(italic ? { fontStyle: 'italic' } : {}), ...(color ? { color } : {}) });
/** Type sizes of one that does not. */
const FIXED = { number: 112, caption: 34, side: 44, gap: 16 };

/**
 * A large number and its label. With `content.sizedBy` the type follows the box the number is
 * drawn in, `width` and `height`, and fits it both ways (`statFit` in story-core, with the stage's measuring); its label takes
 * two lines when that lets it be larger. The
 * number counts up from 0 while `counted` runs from 0 to 1; without it the sizes are fixed.
 */
export function StatFace({
  content,
  accent,
  muted,
  value,
  counted = 1,
  countFrom = 0,
  width,
  height,
  byHand,
}: {
  content: StatContent;
  accent: string;
  /** Colour of the label. */
  muted: string;
  /** The number on this frame. Omitted: the one of the content. */
  value?: number;
  /** Share of the number it has counted up to. */
  counted?: number;
  /** Where the count starts: 0 counts up, a number above the value counts down. */
  countFrom?: number;
  /** Width of the box in design pixels, as `height`. Omitted: the height alone sets the type. */
  width?: number;
  /** Height of the box in design pixels, before the box is scaled on its way to another one. */
  height?: number;
  /** Changed by the author on the number and on the label, of a stat that follows its box. */
  byHand?: { number?: HandLetters; label?: HandLetters };
}) {
  const measuring = useStageMeasuring();
  const final = value ?? content.value;
  const shown = formatStat(content, countFrom + (final - countFrom) * counted);
  // A number that will count up from 0 is not seen before it starts: no long 0. One that starts elsewhere shows where it starts.
  const digits = counted <= 0 && countFrom === 0 ? ('hidden' as const) : ('visible' as const);
  if (content.sizedBy !== 'box' || height === undefined) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: FIXED.gap, width: '100%', padding: `0 ${FIXED.side}px`, boxSizing: 'border-box' }}>
        <span style={{ fontSize: FIXED.number, fontWeight: 750, color: accent, lineHeight: 1, fontVariantNumeric: 'tabular-nums', visibility: digits }}>{shown}</span>
        <span style={{ fontSize: FIXED.caption, fontWeight: 600, color: muted }}>{content.label}</span>
      </div>
    );
  }
  const { scale, lines } = statFit(content, width, height, measuring);
  const caption = LABEL.size * scale * (byHand?.label?.scale ?? 1);
  // A label of another size than its box gives breaks where the engine says, as the review page marks it.
  const broken = byHand?.label?.scale === undefined || width === undefined ? null : (statLines(content, width, height, measuring, { label: byHand.label.scale }).label?.lines ?? null);
  const finalText = formatStat(content, final);
  const { color: numberColor = accent, ...numberStyle } = byHandStyle(byHand?.number);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: STAT_GAP * scale, width: '100%', height: '100%', padding: `0 ${STAT_SIDE * scale}px`, boxSizing: 'border-box', textAlign: 'center' }}>
      {/* The number in its final width sets the box, so the digits that come do not move it. The marks are read by the drift check. */}
      <span
        data-text-kind="stat-number"
        data-text={finalText}
        style={{ display: 'grid', fontSize: NUMBER.size * scale * (byHand?.number?.scale ?? 1), fontWeight: NUMBER.weight, lineHeight: NUMBER.lineHeight, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', ...numberStyle }}
      >
        <span aria-hidden style={{ gridArea: '1 / 1', visibility: 'hidden' }}>{finalText}</span>
        <span style={{ gridArea: '1 / 1', color: numberColor, visibility: digits }}>{shown}</span>
      </span>
      {/* With room for two lines a caption of one keeps it too, so the numbers of a row stand on one line. */}
      {content.label || lines === 2 ? (
        <span
          {...(content.label ? { 'data-text-kind': 'stat-label' } : {})}
          style={{ fontSize: caption, lineHeight: LABEL.lineHeight, fontWeight: LABEL.weight, color: muted, ...(lines === 2 ? { minHeight: caption * LABEL.lineHeight * 2, textWrap: 'balance' as const } : { whiteSpace: 'nowrap' as const }), ...(broken ? { whiteSpace: 'pre' as const } : {}), ...byHandStyle(byHand?.label) }}
        >
          {broken ? broken.join('\n') : content.label}
        </span>
      ) : null}
    </div>
  );
}
