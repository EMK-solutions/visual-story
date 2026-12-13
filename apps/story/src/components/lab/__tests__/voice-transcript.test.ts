import type { SpokenWord } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { VoiceTranscript } from '../VoiceTranscript';

const WORDS: SpokenWord[] = [
  { text: 'Find', startSeconds: 1.48, endSeconds: 1.9 },
  { text: 'similar', startSeconds: 1.9, endSeconds: 2.345 },
  { text: 'images.', startSeconds: 3, endSeconds: 3.5 },
  { text: 'Find', startSeconds: 4, endSeconds: 4.2 },
];

const markup = (words: SpokenWord[]): string =>
  renderToStaticMarkup(createElement(VoiceTranscript, { words, onPlayFrom: () => undefined }));

describe('VoiceTranscript', () => {
  it('shows every word once, in order, with spaces between them', () => {
    expect(markup(WORDS).replace(/<[^>]+>/g, '')).toBe('Find similar images. Find');
  });

  it('makes each word a button with its times as tooltip', () => {
    const html = markup(WORDS);
    expect(html.match(/<button/g)).toHaveLength(4);
    expect(html).toContain('title="1.48 to 1.90 s"');
    expect(html).toContain('title="3.00 to 3.50 s"');
  });

  it('renders without words', () => {
    expect(markup([])).not.toContain('<button');
  });
});
