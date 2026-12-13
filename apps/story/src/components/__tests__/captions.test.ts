import type { Caption } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Captions } from '../Captions';

const draw = (caption: Caption | null): string => renderToStaticMarkup(createElement(Captions, { caption }));
const WORDS = ['And', 'then', 'search', 'it.'];
const marked = (html: string): string[] => [...html.matchAll(/<span data-current=""[^>]*>([^<]*)</g)].map((match) => match[1]!);
const textOf = (html: string): string => html.replace(/<[^>]*>/g, '');
const bandOf = (html: string): string | undefined => /^<div[^>]*class="([^"]*)"/.exec(html)?.[1];

describe('Captions', () => {
  it('shows every word, with spaces between them', () => {
    expect(textOf(draw({ beatId: 'b', words: WORDS, current: null }))).toBe('And then search it.');
  });

  it('marks the word being said, and only that one', () => {
    expect(marked(draw({ beatId: 'b', words: WORDS, current: 2 }))).toEqual(['search']);
    expect(marked(draw({ beatId: 'b', words: WORDS, current: null }))).toEqual([]);
  });

  it('marks one of two equal words', () => {
    const html = draw({ beatId: 'b', words: ['as', 'easy', 'as'], current: 2 });
    expect(html.match(/data-current/g)).toHaveLength(1);
    expect(html.indexOf('easy')).toBeLessThan(html.indexOf('data-current'));
  });

  it('is as high without a caption as with one', () => {
    const empty = draw(null);
    expect(textOf(empty)).toBe('');
    expect(bandOf(empty)).toMatch(/\bh-16\b/);
    expect(bandOf(empty)).toBe(bandOf(draw({ beatId: 'b', words: WORDS, current: 0 })));
  });

  it('does not talk over the voice in a screen reader', () => {
    expect(draw({ beatId: 'b', words: WORDS, current: 0 })).not.toMatch(/aria-live|role=/);
  });
});
