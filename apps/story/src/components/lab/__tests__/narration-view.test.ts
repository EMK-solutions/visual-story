import type { SpokenWord } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { SCRIPT_NAME } from '@/lib/server/scripts-store';
import { narrationName, narrationView } from '../narration-view';

/** Every word of the text, one second each, as a transcript. */
function heard(text: string, skip: readonly string[] = []): { words: SpokenWord[]; durationSeconds: number } {
  const words = text
    .split(/\s+/)
    .filter((word) => word !== '' && !skip.includes(word))
    .map((word, index) => ({ text: word, startSeconds: index, endSeconds: index + 0.8 }));
  return { words, durationSeconds: words.length };
}

const SCRIPT = 'Alpha beta gamma.\nDelta epsilon zeta.\nEta theta iota.';
const voice = (lines: string[], text = SCRIPT, skip: readonly string[] = []) => ({
  hasSound: true,
  record: { service: 'test', lines, transcript: heard(text, skip) },
});

describe('narrationView', () => {
  it('has no times while there is no voice, already while typing', () => {
    const view = narrationView(SCRIPT, { hasSound: false, record: null });
    expect(view.state).toBe('none');
    expect(view.segments.map((segment) => segment.text)).toEqual(['Alpha beta gamma.', 'Delta epsilon zeta.', 'Eta theta iota.']);
    expect(view.segments.every((segment) => segment.time === null && segment.status === null)).toBe(true);
  });

  it('is untimed for a sound without words', () => {
    expect(narrationView(SCRIPT, { hasSound: true, record: null }).state).toBe('untimed');
  });

  it('gives each segment its start and length when the voice fits', () => {
    const view = narrationView(SCRIPT, voice(['Alpha beta gamma.', 'Delta epsilon zeta.', 'Eta theta iota.']));
    expect(view.state).toBe('ready');
    expect(view.segments.map((segment) => segment.time?.startSeconds)).toEqual([0, 3, 6]);
    expect(view.segments.map((segment) => segment.time?.durationSeconds)).toEqual([3, 3, 9 - 6]);
    expect(view.segments.every((segment) => segment.status === 'found')).toBe(true);
  });

  it('stays ready with new times after a new line break and another comma', () => {
    const lines = ['Alpha beta gamma.', 'Delta epsilon zeta.', 'Eta theta iota.'];
    const cut = narrationView('Alpha beta gamma.\nDelta epsilon\nzeta. Eta theta iota.', voice(lines));
    expect(cut.state).toBe('ready');
    expect(cut.segments).toHaveLength(4);
    expect(cut.segments.map((segment) => segment.time?.startSeconds)).toEqual([0, 3, 5, 6]);
    const comma = narrationView('Alpha, beta gamma.\nDelta epsilon zeta.\nEta theta iota.', voice(lines));
    expect(comma.state).toBe('ready');
  });

  it('says changed for other words', () => {
    const view = narrationView('Alpha beta gamma.\nDelta epsilon zeta.\nEta theta kappa.', voice(['Alpha beta gamma.', 'Delta epsilon zeta.', 'Eta theta iota.']));
    expect(view.state).toBe('changed');
    expect(view.segments.every((segment) => segment.time === null)).toBe(true);
  });

  it('gives times from an own recording whose lines are story lines', () => {
    const view = narrationView(SCRIPT, voice(['Alpha beta gamma. Delta epsilon zeta.', 'Eta theta iota.']));
    expect(view.state).toBe('ready');
    expect(view.segments).toHaveLength(3);
  });

  it('goes on to the times when the lines are not known', () => {
    expect(narrationView(SCRIPT, voice([])).state).toBe('ready');
  });

  it('is unmatched when nothing of the text was heard', () => {
    const view = narrationView(SCRIPT, { hasSound: true, record: { service: 'test', lines: [], transcript: { words: [], durationSeconds: 5 } } });
    expect(view.state).toBe('unmatched');
    expect(view.segments.every((segment) => segment.time === null)).toBe(true);
  });

  it('marks a segment that was not heard, between its neighbours', () => {
    const lines = ['Alpha beta gamma.', 'Delta epsilon zeta.', 'Eta theta iota.'];
    const view = narrationView(SCRIPT, voice(lines, SCRIPT, ['Delta', 'epsilon', 'zeta.']));
    expect(view.state).toBe('ready');
    expect(view.segments[1].status).toBe('missing');
    const [first, middle, last] = view.segments.map((segment) => segment.time?.startSeconds ?? -1);
    expect(middle).toBeGreaterThanOrEqual(first);
    expect(middle).toBeLessThanOrEqual(last);
  });
});

describe('narrationName', () => {
  it('takes the first six words', () => {
    expect(narrationName('Can local AI power your photo and video library?', [])).toBe('can-local-ai-power-your-photo');
  });

  it('adds -2 and -3 when the name is taken', () => {
    expect(narrationName('Can local AI power your photo', ['can-local-ai-power-your-photo'])).toBe('can-local-ai-power-your-photo-2');
    expect(narrationName('Can local AI power your photo', ['can-local-ai-power-your-photo', 'can-local-ai-power-your-photo-2'])).toBe('can-local-ai-power-your-photo-3');
  });

  it('falls back to "script" for a text without Latin letters', () => {
    expect(narrationName('Привет, мир! 你好', [])).toBe('script');
    expect(narrationName('???', ['script'])).toBe('script-2');
  });

  it('always fits the name of a script, also with long words', () => {
    const long = 'a'.repeat(30);
    const names = [narrationName(`${long} ${long} ${long} ${long} ${long} ${long}`, []), narrationName(`${'x'.repeat(100)} y`, [])];
    const taken = narrationName(`${long} ${long} ${long}`, []);
    names.push(narrationName(`${long} ${long} ${long}`, [taken, `${taken}-2`]));
    for (const name of names) expect(name).toMatch(SCRIPT_NAME);
    expect(names[2].endsWith('-3')).toBe(true);
  });

  it('does not end or start with a dash after cutting', () => {
    const name = narrationName(`${'a'.repeat(39)} b c`, []);
    expect(name).not.toMatch(/-$/);
    expect(name).toMatch(SCRIPT_NAME);
  });
});
