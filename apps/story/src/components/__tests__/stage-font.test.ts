import { compileScript, type Project } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Stage } from '../Stage';

const TEXT: Project = compileScript({
  id: 'test',
  elements: [{ id: 'one', content: { kind: 'text', text: 'Hello' } }],
  start: { show: ['one'], line: 'Here it is.' },
  scenes: [{ title: 'Scene', steps: [{ verb: 'focus', on: 'one', line: 'Look.' }] }],
});

/** The style attribute of the stage, decoded (`renderToStaticMarkup` writes `'` as `&#x27;`). */
function styleOf(project: Project): string {
  const html = renderToStaticMarkup(createElement(Stage, { project, timeSeconds: 0.5 }));
  const tag = /<div [^>]*data-testid="stage"[^>]*>/.exec(html)?.[0] ?? expect.fail('no stage');
  return (/style="([^"]*)"/.exec(tag)?.[1] ?? '').replaceAll('&#x27;', "'");
}
const withTheme = (theme: NonNullable<Project['theme']>): Project => ({ ...TEXT, theme });

describe('the font of the stage', () => {
  it('is Inter without a theme', () => {
    const style = styleOf(TEXT);
    expect(style).toContain('Inter Variable');
    expect(style).toContain('ui-sans-serif');
  });

  it('is the font the theme names', () => {
    const style = styleOf(withTheme({ palette: {}, font: 'lora' }));
    expect(style).toContain('Lora Variable');
    expect(style).toContain('ui-serif');
  });

  it('is Inter for an unknown font', () => {
    expect(styleOf(withTheme({ palette: {}, font: 'comic-sans' }))).toContain('Inter Variable');
  });

  it('goes with the background of the theme', () => {
    const style = styleOf(withTheme({ palette: {}, background: '#f8fafc' }));
    expect(style).toContain('Inter Variable');
    expect(style).toContain('background:#f8fafc');
  });
});
