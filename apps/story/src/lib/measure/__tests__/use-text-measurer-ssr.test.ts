import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { useTextMeasurer } from '../use-text-measurer';

describe('useTextMeasurer on the server', () => {
  it('renders with the estimate and never touches the font set', () => {
    const fonts = { check: vi.fn(() => true), load: vi.fn(() => Promise.resolve()) };
    function Probe() {
      return createElement('span', null, useTextMeasurer('inter', 'Revenue', { fonts }).id);
    }
    expect(renderToStaticMarkup(createElement(Probe))).toContain('estimate');
    expect(fonts.check).not.toHaveBeenCalled();
    expect(fonts.load).not.toHaveBeenCalled();
  });
});
