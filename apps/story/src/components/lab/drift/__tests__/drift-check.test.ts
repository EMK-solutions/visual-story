import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DriftCheck } from '../DriftCheck';

describe('DriftCheck', () => {
  it('renders in node: twelve fonts, a Run button and the fixture button, not run yet and no report', () => {
    let html = '';
    expect(() => {
      html = renderToStaticMarkup(createElement(DriftCheck));
    }).not.toThrow();
    const select = html.match(/<select[\s\S]*?<\/select>/)?.[0] ?? '';
    expect((select.match(/<option/g) ?? []).length).toBe(12);
    expect(html).toMatch(/<button[^>]*>Run<\/button>/);
    expect(html).toMatch(/<button[^>]*>Run the long-text fixture<\/button>/);
    expect(html).toContain('Not run yet');
    expect(html).not.toContain('drift-report');
  });
});
