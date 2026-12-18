import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ESTIMATE_MEASURING, estimateMeasurer } from '@visual-flow/story-core';
import type { Measuring } from '@visual-flow/story-core';
import { StageMeasuringProvider, useStageMeasuring } from '../stage-measuring';

/** Renders a probe that keeps what `useStageMeasuring` gives it. */
function read(measuring?: Measuring): Measuring | undefined {
  let seen: Measuring | undefined;
  const Probe = () => {
    seen = useStageMeasuring();
    return null;
  };
  const probe = createElement(Probe);
  renderToStaticMarkup(measuring === undefined ? probe : createElement(StageMeasuringProvider, { measuring, children: probe }));
  return seen;
}

describe('useStageMeasuring', () => {
  it('is the estimate without a provider', () => {
    expect(read()).toBe(ESTIMATE_MEASURING);
  });

  it('is the provider’s measuring inside one', () => {
    const measuring: Measuring = { measurer: { ...estimateMeasurer, id: 'per-char' }, font: 'lora' };
    expect(read(measuring)).toBe(measuring);
  });
});
