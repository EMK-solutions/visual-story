// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { VERTICAL_FRAME, projectDuration, type Project, type Staging } from '@visual-flow/story-core';
import { createElement, type ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stage } from '../Stage';
import { moveTime, stagedStory } from './staged-stories';

const BESIDE: Staging = { kind: 'beside', side: 'left' };
const OVER: Staging = { kind: 'over', corner: 'bottom-left' };

type Shown = Omit<ComponentProps<typeof Stage>, 'project'>;

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** A stage that stays on the page, as in the player: the markup of its layers for each new moment. */
function stageOf(project: Project): (shown: Shown) => string[] {
  const { container, rerender } = render(createElement(Stage, { project, timeSeconds: 0 }));
  return (shown) => {
    rerender(createElement(Stage, { project, ...shown }));
    return [...(container.querySelector('.stage-canvas')?.children ?? [])].map((layer) => layer.outerHTML);
  };
}

const layersAt = (project: Project, timeSeconds: number): string[] => stageOf(project)({ timeSeconds });

describe('the speaker on the stage', () => {
  it('is drawn above the animation', () => {
    const [animation, speaker, ...more] = layersAt(stagedStory([{ staging: BESIDE }]), 0);
    expect(animation).toMatch(/^<div class="stage-viewport" data-testid="viewport"/);
    expect(speaker).toMatch(/^<div role="img" aria-label="Speaker" data-testid="speaker" class="stage-speaker" style="position: absolute; left: 0px; top: 0px; width: 768px; height: 1080px;/);
    expect(more).toEqual([]);
  });

  it('is not there without a layout, nor at rest in a picture that has the content only', () => {
    expect(layersAt(stagedStory([{}, {}]), 0)).toHaveLength(1);
    const project = stagedStory([{ staging: BESIDE }, {}]);
    expect(layersAt(project, moveTime(project, 0.5))).toHaveLength(2);
    expect(layersAt(project, projectDuration(project) - 0.1)).toHaveLength(1);
  });

  it('is the same at a moment whichever way it is reached', () => {
    const project = stagedStory([{ staging: BESIDE }, { staging: OVER }, {}]);
    const show = stageOf(project);
    const times = [0, moveTime(project, 0.3), moveTime(project, 0.8), moveTime(project, 0.5, 2), projectDuration(project)];
    const forwards = times.map((timeSeconds) => show({ timeSeconds }));
    const backwards = [...times].reverse().map((timeSeconds) => show({ timeSeconds }));
    expect(backwards.reverse()).toEqual(forwards);
    expect(new Set(forwards.map((layers) => layers.join())).size).toBe(times.length);
  });

  it.each([0.2, 0.5, 0.9])('is where the time has it in a pose with the same progress: %s', (progress) => {
    const project = stagedStory([{ staging: BESIDE }, { staging: OVER }]);
    const show = stageOf(project);
    const played = show({ timeSeconds: moveTime(project, progress) });
    const posed = show({ timeSeconds: 0, pose: { fromSnapshotId: 'p1', toSnapshotId: 'p2', progress } });
    const boxes = (layers: string[]): number[] => layers.flatMap((layer) => [...layer.matchAll(/^<div [^>]*>/g)].flatMap(([tag]) => [...tag.matchAll(/(?:left|top|width|height|radius|opacity): ([-\d.]+)/g)].map(([, value]) => Number(value))));
    const [now, then] = [boxes(posed), boxes(played)];
    expect(now).toHaveLength(10);
    now.forEach((value, index) => expect(value).toBeCloseTo(then[index]!, 6));
  });
});

describe('the scale of the stage', () => {
  const scaleOf = (project: Project): string => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(334);
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => (element.className === 'stage-frame' ? ({ width: '334.4px' } as CSSStyleDeclaration) : real(element)));
    const { container } = render(createElement(Stage, { project, timeSeconds: 0 }));
    vi.restoreAllMocks();
    return container.querySelector<HTMLElement>('.stage-canvas')!.style.transform;
  };

  it('fills the stage with a speaker or in another shape, and in whole pixels for the stories made before', () => {
    expect(scaleOf(stagedStory([{ staging: BESIDE }]))).toBe(`scale(${335.4 / 1920})`);
    expect(scaleOf({ ...stagedStory([{}]), frame: VERTICAL_FRAME })).toBe(`scale(${335.4 / 1080})`);
    expect(scaleOf(stagedStory([{}]))).toBe(`scale(${334 / 1920})`);
  });
});
