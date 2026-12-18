import { estimateMeasurer, wrapText, type MeasureStyle, type TextMeasurer } from '../measure';

/** The estimate's widths × factor; the id names the factor. */
export function scaledMeasurer(factor: number): TextMeasurer {
  const lineWidth = (text: string, style: MeasureStyle): number => factor * estimateMeasurer.lineWidth(text, style);
  return {
    id: `scaled-${factor}`,
    lineWidth,
    wrap: (text, style, maxWidth, maxLines) => wrapText(text, style, maxWidth, (line) => lineWidth(line, style), maxLines),
  };
}

/** The estimate, and every style it was asked about. */
export function recordingMeasurer(): { measurer: TextMeasurer; styles: MeasureStyle[] } {
  const styles: MeasureStyle[] = [];
  const measurer: TextMeasurer = {
    id: 'recording',
    lineWidth: (text, style) => {
      styles.push(style);
      return estimateMeasurer.lineWidth(text, style);
    },
    wrap: (text, style, maxWidth, maxLines) => {
      styles.push(style);
      return estimateMeasurer.wrap(text, style, maxWidth, maxLines);
    },
  };
  return { measurer, styles };
}

/**
 * A measurer that behaves as a real one: `em` × the font size per character, plus `style.room`, rounded up to a whole
 * pixel (as the canvas measurer); `slack` is ignored. Lines break on the words' own widths.
 */
export function perCharMeasurer(em: number): TextMeasurer {
  const words = (text: string, style: MeasureStyle): number => Array.from(text.replace(/\s+/g, ' ').trim()).length * em * style.size;
  return {
    id: `per-char-${em}`,
    lineWidth: (text, style) => Math.ceil(words(text, style) + style.room),
    wrap: (text, style, maxWidth, maxLines) => wrapText(text, style, maxWidth, (line) => words(line, style), maxLines),
  };
}
