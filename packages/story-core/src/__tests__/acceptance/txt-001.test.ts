import { describe, expect, it } from 'vitest';
import { lineWords, segmentTimes, splitSegments, voiceTranscript } from '../../index';
import { FIRST_WEEKS, MEDIA_LIBRARY, NARRATION_SCRIPTS, QUARTER_REVIEW, WAREHOUSE } from '../narration-scripts';
import { saidIn } from './voice-helpers';

const texts = (script: string): string[] => splitSegments(script).map((segment) => segment.text);

/** Start of each segment of the media library, on the clean reading (UC-VOICE-001 data). */
const MEDIA_LIBRARY_STARTS = [0.4, 4.02, 10.76, 15, 21.05, 22.76, 27.57, 31.18, 32.6, 38.04, 43.62];

describe('US-TXT-001: a script becomes speech segments with a time each', () => {
  it.each(NARRATION_SCRIPTS)('AC-TXT-001-1 loses nothing of $id', ({ text }) => {
    const segments = splitSegments(text);
    expect(segments.flatMap((segment) => lineWords(segment.text))).toEqual(lineWords(text));
    expect(segments.map(({ before, text: segment }) => before + segment).join('')).toBe(text.trimEnd());
  });

  it('AC-TXT-001-2 gives script-media-library exactly its 11 lines', () => {
    expect(texts(MEDIA_LIBRARY.text)).toEqual(MEDIA_LIBRARY.text.trimEnd().split('\n'));
    expect(texts(MEDIA_LIBRARY.text)).toHaveLength(11);
  });

  it('AC-TXT-001-2 starts a segment at a line break in the middle of a sentence', () => {
    const segments = texts(WAREHOUSE.text);
    expect(segments.slice(3, 6)).toEqual(["That's why we looked at the shelves first,", 'and to see what we found there,', "let's walk through one single order."]);
  });

  it.each(NARRATION_SCRIPTS)('AC-TXT-001-2 cuts $id the same with \\r\\n line breaks', ({ text, segments }) => {
    expect(texts(text.replace(/\n/g, '\r\n'))).toEqual(segments);
  });

  it('AC-TXT-001-3 does not cut at the point of 2.4, e.g. or Dr.', () => {
    expect(texts(QUARTER_REVIEW.text)).toContain('Revenue grew by 18 percent, to 2.4 million euros.');
    expect(texts('Use a tool, e.g. Excel or Word. Dr. Smith agreed.')).toEqual(['Use a tool, e.g. Excel or Word.', 'Dr. Smith agreed.']);
  });

  it('AC-TXT-001-3 does not cut a list, also a long one', () => {
    expect(texts('It covers checkout, refunds and fraud.')).toEqual(['It covers checkout, refunds and fraud.']);
    const longList = 'Every month we look at checkout, refunds, fraud, invoices, reports, support tickets, partner contracts, late deliveries, returns and open questions from the team.';
    expect(lineWords(longList).length).toBe(23);
    expect(texts(longList)).toEqual([longList]);
    expect(texts(FIRST_WEEKS.text)).toContain('a person to ask, a plan for the first thirty days, and one small task that can be finished in the first week.');
  });

  it('AC-TXT-001-4 gives each segment of script-media-library its time on the clean reading', () => {
    const times = segmentTimes(texts(MEDIA_LIBRARY.text), voiceTranscript('voice-clean-read'))!;
    expect(times).toHaveLength(11);
    times.forEach(({ startSeconds }, index) => expect(startSeconds).toBeCloseTo(MEDIA_LIBRARY_STARTS[index]!, 9));
    times.slice(1).forEach(({ startSeconds }, index) => expect(times[index]!.endSeconds).toBe(startSeconds));
    expect(times.at(-1)!.endSeconds).toBe(voiceTranscript('voice-clean-read').durationSeconds);
    expect(times.every(({ status }) => status === 'found')).toBe(true);
  });

  it('AC-TXT-001-5 puts a segment that was not heard between its neighbours', () => {
    const segments = texts(MEDIA_LIBRARY.text);
    const whole = voiceTranscript('voice-clean-read');
    const said = saidIn('voice-clean-read');
    const words = whole.words.filter((_, index) => said[index]!.line !== 5);
    const times = segmentTimes(segments, { words, durationSeconds: whole.durationSeconds })!;
    const full = segmentTimes(segments, whole)!;

    expect(times[4]!.status).toBe('missing');
    expect(times[4]!.startSeconds).toBeGreaterThanOrEqual(times[3]!.startSeconds);
    expect(times[4]!.startSeconds).toBeLessThanOrEqual(times[5]!.startSeconds);
    times.forEach(({ startSeconds }, index) => {
      if (index !== 4) expect(startSeconds).toBeCloseTo(full[index]!.startSeconds, 9);
    });
  });
});
