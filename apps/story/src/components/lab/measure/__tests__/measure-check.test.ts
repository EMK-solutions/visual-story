import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MeasureCheck } from '../MeasureCheck';
import { measureCases, referenceProbes, statProbes, wrapCases } from '../measure-probes';

describe('MeasureCheck', () => {
  const html = renderToStaticMarkup(createElement(MeasureCheck));
  const probes = referenceProbes();
  const count = (attribute: string) => (html.match(new RegExp(` ${attribute}="\\d+"`, 'g')) ?? []).length;

  it('draws one probe per case, per wrap and per stat, in node', () => {
    expect(count('data-case')).toBe(measureCases(probes).length);
    expect(count('data-wrap')).toBe(wrapCases(probes).length);
    expect(count('data-stat-case')).toBe(statProbes().length);
  });

  it('offers twelve fonts and two canvases, and has not measured yet', () => {
    const selects = html.match(/<select[\s\S]*?<\/select>/g) ?? [];
    expect((selects[0]?.match(/<option/g) ?? []).length).toBe(12);
    expect((selects[1]?.match(/<option/g) ?? []).length).toBe(2);
    expect(html).toContain('Not measured yet');
    expect(html).not.toContain('measure-report');
  });
});
