/** An invented answer in the shape of the trial report: the opening words of "Payments first", with made-up times. */
const WORDS: ReadonlyArray<readonly [string, string | undefined, string]> = [
  ['Payments', undefined, '0.620s'],
  ['first.', '0.620s', '1.100s'],
  ['Every', '1.480s', '1.800s'],
  ['order', '1.800s', '2s'],
  ['starts', '2s', '2.400s'],
  ['with', '2.400s', '2.560s'],
  ['a', '2.560s', '2.640s'],
  ['payment', '2.640s', '3.200s'],
  ['and', '3.200s', '3.400s'],
  ['ends', '3.400s', '3.800s'],
  ['with', '3.800s', '3.960s'],
  ['a', '3.960s', '4.040s'],
  ['receipt.', '4.040s', '4.700s'],
];

export function wordAnnotation(text: string, start: string | undefined, end: string | undefined): Record<string, unknown> {
  const annotation: Record<string, unknown> = { type: 'word_info', text };
  if (start !== undefined) annotation.start_offset = start;
  if (end !== undefined) annotation.end_offset = end;
  return annotation;
}

export function googleReply(annotations?: unknown[]): Record<string, unknown> {
  return {
    id: 'interaction-invented',
    status: 'completed',
    steps: [
      { type: 'user_input', content: [{ type: 'audio' }] },
      {
        type: 'model_output',
        content: [
          { type: 'text', text: 'Payments first.', annotations: annotations ?? WORDS.map(([text, start, end]) => wordAnnotation(text, start, end)) },
        ],
      },
    ],
  };
}

export const REPLY_WORD_COUNT = WORDS.length;
