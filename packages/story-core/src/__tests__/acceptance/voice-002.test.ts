import { describe, expect, it } from 'vitest';
import { captionAt, lineWords, projectDuration } from '../../index';
import { VOICE_SETS } from '../../fixtures/data-sets/voice';
import { moments } from './maps-helpers';
import { LINES, lineStart, recordingLength, saidIn, voiced, wordsOf } from './voice-helpers';

describe.each(VOICE_SETS)('UC-VOICE-002: captions follow the voice, %s', (setId) => {
  const said = saidIn(setId);
  const { project, lines } = voiced(said);
  const lineOfBeat = new Map(lines.map(({ beatId, number }) => [beatId, number]));
  const during = (from: number, to: number): number[] => moments(from, to).filter((time) => time < to);

  /** Every caption in the order it shows, once. */
  const shown: { line: number; words: string[] }[] = [];
  for (const seconds of moments(0, projectDuration(project))) {
    const caption = captionAt(project, seconds);
    if (!caption) continue;
    const line = lineOfBeat.get(caption.beatId)!;
    const last = shown.at(-1);
    if (last?.line !== line || last.words.join(' ') !== caption.words.join(' ')) shown.push({ line, words: caption.words });
  }

  it('AC-VOICE-002-1 marks every word at its middle, and no other', () => {
    LINES.forEach((text, index) => {
      const spoken = wordsOf(said, index + 1);
      expect(spoken).toHaveLength(lineWords(text).length);
      spoken.forEach(({ startSeconds, endSeconds }, position) => {
        const caption = captionAt(project, (startSeconds + endSeconds) / 2)!;
        expect(lineOfBeat.get(caption.beatId)).toBe(index + 1);
        expect(caption.words[caption.current!]).toBe(lineWords(text)[position]);
      });
    });
  });

  it('AC-VOICE-002-2 marks nothing in a silence, and while a word outside the script is spoken', () => {
    const ends = [0, ...said.map((word) => word.endSeconds)];
    const starts = [...said.map((word) => word.startSeconds), recordingLength(said)];
    const gaps = ends.map((end, index) => [end, starts[index]!] as const).filter(([end, start]) => start - end > 0.3);
    expect(gaps.length).toBeGreaterThan(1);
    const outside = said.filter(({ line }) => line === null).map((word) => [word.startSeconds, word.endSeconds] as const);
    if (setId === 'voice-pauses') expect(outside).toHaveLength(2);
    for (const [from, to] of [...gaps, ...outside]) {
      for (const seconds of during(from, to)) expect(captionAt(project, seconds)?.current ?? null, `at ${seconds} s`).toBeNull();
    }
  });

  it('AC-VOICE-002-3 shows at most 12 words, all of one line', () => {
    for (const { line, words } of shown) {
      expect(words.length).toBeLessThanOrEqual(12);
      expect(LINES[line - 1]).toContain(words.join(' '));
    }
  });

  it('AC-VOICE-002-4 gives each line as it is written when its captions are joined', () => {
    LINES.forEach((text, index) => {
      const parts = shown.filter(({ line }) => line === index + 1);
      expect(parts.flatMap(({ words }) => words).join(' ')).toBe(text);
    });
    expect(shown.map(({ line }) => line)).toEqual([...shown.map(({ line }) => line)].sort((a, b) => a - b));
  });

  it('AC-VOICE-002-5 never shows "um" or a repeated "then"', () => {
    const all = shown.map(({ words }) => words.join(' ')).join(' ').toLowerCase();
    expect(all).not.toMatch(/\bum\b/);
    expect(all.match(/\bthen\b/g)).toHaveLength(1);
  });

  it('AC-VOICE-002-6 shows nothing before the first line starts', () => {
    const start = lineStart(said, 1);
    expect(start).toBeGreaterThan(0);
    for (const seconds of during(0, start)) expect(captionAt(project, seconds)).toBeNull();
    expect(captionAt(project, start)).not.toBeNull();
  });
});
