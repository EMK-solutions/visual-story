import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EditTimingRun } from '../EditTimingRun';

describe('EditTimingRun', () => {
  it('renders in node: not run yet, twelve fonts, a button, no report', () => {
    let html = '';
    expect(() => {
      html = renderToStaticMarkup(createElement(EditTimingRun));
    }).not.toThrow();
    const select = html.match(/<select[\s\S]*?<\/select>/)?.[0] ?? '';
    expect((select.match(/<option/g) ?? []).length).toBe(12);
    expect(html).toMatch(/<button[^>]*>Time text edits<\/button>/);
    expect(html).toContain('Not run yet');
    expect(html).not.toContain('edit-timing-report');
  });
});
