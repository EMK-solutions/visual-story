import { describe, expect, it } from 'vitest';
import type { VoiceRecord } from '@/lib/voice-record';
import { formatClock, voiceMeta } from '../voice-text';

const record = (wordCount: number, durationSeconds: number): VoiceRecord => ({
  service: 'test',
  lines: [],
  transcript: { words: Array.from({ length: wordCount }, (_, i) => ({ text: 'w', startSeconds: i, endSeconds: i + 0.5 })), durationSeconds },
});

describe('formatClock', () => {
  it('writes minutes and two-digit seconds, rounded down', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(7)).toBe('0:07');
    expect(formatClock(59.6)).toBe('0:59');
    expect(formatClock(60)).toBe('1:00');
    expect(formatClock(300)).toBe('5:00');
  });

  it('treats a negative value as zero', () => {
    expect(formatClock(-3)).toBe('0:00');
  });
});

describe('voiceMeta', () => {
  it('counts the words and gives the length', () => {
    expect(voiceMeta(record(103, 47.4), true)).toBe('103 words · 0:47');
    expect(voiceMeta(record(1, 2), true)).toBe('1 word · 0:02');
  });

  it('says "story changed" instead of the words', () => {
    expect(voiceMeta(record(103, 47.4), true, true)).toBe('story changed');
  });

  it('says "not transcribed" for a sound without a record', () => {
    expect(voiceMeta(null, true)).toBe('not transcribed');
  });

  it('says nothing without a recording', () => {
    expect(voiceMeta(null, false)).toBeUndefined();
  });
});
