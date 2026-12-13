import type { StoryLine } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { VoicePanel } from '../VoicePanel';

const panel = (name: string | null, lines: StoryLine[] | null): string =>
  renderToStaticMarkup(createElement(VoicePanel, { name, lines, open: true, onOpenChange: () => undefined }));

const line = (id: string, text: string): StoryLine => ({ beatId: id, text });

describe('VoicePanel', () => {
  it('asks to save the story first, and offers no Record button', () => {
    const html = panel(null, [line('a', 'One.')]);
    expect(html).toContain('Save the story first');
    expect(html).not.toContain('>Record<');
  });

  it('asks to fix the script when the story does not compile', () => {
    const html = panel('story', null);
    expect(html).toContain('Fix the script first.');
    expect(html).not.toContain('>Record<');
  });

  it('shows the lines and Record when ready', () => {
    const html = panel('story', [line('a', 'First line.'), line('b', 'Second line.')]);
    expect(html).toContain('First line.');
    expect(html).toContain('>Record<');
  });

  it('leaves out empty lines and numbers the rest without gaps', () => {
    const html = panel('story', [line('a', 'Alpha.'), line('b', ''), line('c', '  '), line('d', 'Delta.')]);
    expect(html).toMatch(/>1<\/span><span>Alpha\.</);
    expect(html).toMatch(/>2<\/span><span>Delta\.</);
    expect(html).not.toContain('>3<');
  });
});
