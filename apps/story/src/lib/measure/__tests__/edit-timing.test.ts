import { afterEach, describe, expect, it, vi } from 'vitest';
import { answerTextFields, wrapText } from '@visual-flow/story-core';
import type { AnswerTextField, MeasureStyle, TextMeasurer } from '@visual-flow/story-core';
import { frameAreaStory } from '@/components/frame-area-demos';
import { readFrameAreaAnswer } from '@/lib/server/frame-areas';
import { EDIT_TARGET_MS, TIMED_EDITS, editedWords, markdownEditTimes, timeEdits, timedFields } from '../edit-timing';
import { layoutSourceOf } from '../measured-layout';

const collapsed = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Half the font size per character: other widths than the estimate's. */
const fake: TextMeasurer = {
  id: 'fake',
  lineWidth: (text: string, style: MeasureStyle) => Math.ceil(collapsed(text).length * style.size * 0.5 + style.room),
  wrap: (text, style, maxWidth, maxLines) => wrapText(text, style, maxWidth, (line) => line.length * style.size * 0.5, maxLines),
};

const field = (n: number, value: string | number = `text ${n}`): AnswerTextField => ({ key: `k${n}`, value, scope: 'element', elementIds: [`e${n}`], label: `f${n}` });

async function launchReview() {
  const stored = frameAreaStory('fa-launch-review');
  const source = layoutSourceOf(stored, await readFrameAreaAnswer('fa-launch-review'));
  if (source === null) throw new Error('no source');
  return { stored, source };
}

afterEach(() => vi.restoreAllMocks());

describe('timedFields', () => {
  it('cycles over the string fields when there are fewer than the count', () => {
    const fields = [...Array.from({ length: 7 }, (_, i) => field(i)), field(7, 24)];
    const picked = timedFields(fields, 20).map((one) => one.key);
    expect(picked).toHaveLength(20);
    expect(picked.slice(0, 8)).toEqual(['k0', 'k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k0']);
  });

  it('spreads the count over many string fields', () => {
    const fields = Array.from({ length: 30 }, (_, i) => field(i));
    const picked = timedFields(fields, 20).map((one) => one.key);
    expect(picked.slice(0, 5)).toEqual(['k0', 'k1', 'k3', 'k4', 'k6']);
    expect(new Set(picked).size).toBe(20);
  });

  it('is empty without string fields', () => {
    expect(timedFields([])).toEqual([]);
    expect(timedFields([field(0, 5)])).toEqual([]);
  });
});

describe('editedWords', () => {
  it('adds " and more" once per round', () => {
    expect(editedWords('A', 1)).toBe('A and more');
    expect(editedWords('A', 2)).toBe('A and more and more');
  });
});

describe('timeEdits', () => {
  it('lays the first layout out, then once per timed field', async () => {
    const { stored, source } = await launchReview();
    const times = timeEdits(source, stored, fake, 'inter', 'Launch review');
    expect(times.label).toBe('Launch review');
    expect(times.edits).toBe(TIMED_EDITS);
    expect(times.fields).toBe(answerTextFields(source.answer).length);
    expect(times.fields).toBe(7);
    expect(times.firstMs).toBeGreaterThanOrEqual(0);
    expect(times.medianMs).toBeLessThanOrEqual(times.maxMs);
    expect(times.over).toBeGreaterThanOrEqual(0);
    expect(times.over).toBeLessThanOrEqual(20);
  });

  it('reports the time each assembly took, and how many were over the target', async () => {
    const { stored, source } = await launchReview();
    let clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (clock += 60));
    const slow = timeEdits(source, stored, fake, 'inter', 'Launch review');
    expect([slow.firstMs, slow.medianMs, slow.maxMs, slow.over]).toEqual([60, 60, 60, 20]);
    vi.restoreAllMocks();
    clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (clock += 40));
    const quick = timeEdits(source, stored, fake, 'inter', 'Launch review');
    expect([quick.medianMs, quick.over]).toEqual([40, 0]);
    vi.restoreAllMocks();
    expect(EDIT_TARGET_MS).toBe(50);
  });

  it('measures each edit’s words, one more " and more" per round', async () => {
    const { stored, source } = await launchReview();
    const seen = new Set<string>();
    const recording: TextMeasurer = { ...fake, wrap: (text, style, maxWidth, maxLines) => (seen.add(collapsed(text)), fake.wrap(text, style, maxWidth, maxLines)) };
    timeEdits(source, stored, recording, 'inter', 'Launch review');
    const rounds = (suffix: string) => [...seen].filter((text) => text.endsWith(suffix)).length;
    // 7 string fields, 20 edits: rounds 1, 2 and 3 (7, 7 and 6 edits).
    expect(rounds(' and more')).toBeGreaterThan(0);
    expect(rounds(' and more and more and more')).toBeGreaterThan(0);
  });

  it('throws when the first layout fails', async () => {
    const { stored, source } = await launchReview();
    expect(() => timeEdits({ ...source, answer: {} }, stored, fake, 'inter', 'Launch review')).toThrow(/^Launch review did not lay out here: /);
  });
});

describe('markdownEditTimes', () => {
  it('prints the font, the header and one row with one decimal', () => {
    const row = { id: 'fa-launch-review', label: 'Launch review', fields: 7, edits: 20, firstMs: 41.234, medianMs: 23, maxMs: 30.06, over: 0 };
    expect(markdownEditTimes('lora', [row])).toBe(
      [
        'Font: Lora',
        '',
        '| Story | Text fields | Edits | First layout ms | Median ms | Max ms | Over 50 ms |',
        '|---|---|---|---|---|---|---|',
        '| Launch review | 7 | 20 | 41.2 | 23.0 | 30.1 | 0 |',
      ].join('\n'),
    );
  });
});
