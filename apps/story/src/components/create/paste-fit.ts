/** The counter shows from this share of the limit on. */
export const COUNTER_SHARE = 0.9;

export interface PasteFit {
  value: string;
  /** Where the caret goes: after the inserted text. */
  caret: number;
  /** Characters of the paste left out (UTF-16 code units, as `maxLength` counts them); 0 when it all fits. */
  cut: number;
}

function isHighSurrogate(unit: number): boolean {
  return unit >= 0xd800 && unit <= 0xdbff;
}

/**
 * A paste as the field itself would take it: a textarea turns CR and CRLF into LF; a one-line input drops trailing
 * line breaks and turns the others into spaces.
 */
export function normalisePaste(pasted: string, kind: 'input' | 'textarea'): string {
  if (kind === 'textarea') return pasted.replace(/\r\n?/g, '\n');
  return pasted.replace(/[\r\n]+$/, '').replace(/\r\n|\r|\n/g, ' ');
}

/** The field after pasting `pasted` over the selection `[start, end)` of `value` with `limit`. */
export function fitPaste(value: string, start: number, end: number, pasted: string, limit: number): PasteFit {
  const room = Math.max(0, limit - (value.length - (end - start)));
  let keep = Math.min(room, pasted.length);
  if (keep < pasted.length && keep > 0 && isHighSurrogate(pasted.charCodeAt(keep - 1))) keep -= 1;
  const inserted = pasted.slice(0, keep);
  return {
    value: value.slice(0, start) + inserted + value.slice(end),
    caret: start + inserted.length,
    cut: pasted.length - keep,
  };
}

/** length >= ceil(COUNTER_SHARE × limit). */
export function showsCounter(length: number, limit: number): boolean {
  return length >= Math.ceil(COUNTER_SHARE * limit);
}

/** '18,000 / 20,000'. */
export function counterText(length: number, limit: number): string {
  return `${length.toLocaleString('en-GB')} / ${limit.toLocaleString('en-GB')}`;
}

/** The sentence that says how much of a paste was left out. */
export function cutNote(limit: number, cut: number): string {
  const left = cut === 1 ? '1 character was' : `${cut.toLocaleString('en-GB')} characters were`;
  return `The paste was cut at the limit of ${limit.toLocaleString('en-GB')} characters: ${left} left out.`;
}
