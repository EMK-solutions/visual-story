// @vitest-environment jsdom
import { VERTICAL_FRAME, stateAt, type Frame, type Project, type Staging } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Stage } from '../Stage';
import { moveTime, stagedStory, type StagedPicture } from './staged-stories';

const BESIDE: Staging = { kind: 'beside', side: 'left' };

function draw(project: Project, timeSeconds = 0): HTMLElement {
  const page = document.createElement('div');
  page.innerHTML = renderToStaticMarkup(createElement(Stage, { project, timeSeconds }));
  return page;
}

const part = (page: HTMLElement, selector: string): HTMLElement => page.querySelector<HTMLElement>(selector) ?? expect.fail(`no ${selector}`);
const viewport = (page: HTMLElement): HTMLElement => part(page, '[data-testid="viewport"]');
const cameraMove = (picture: StagedPicture): string => part(draw(stagedStory([picture])), '[data-testid="camera"]').style.transform;

function boxOf({ style }: HTMLElement): number[] {
  return [style.left, style.top, style.width, style.height].map((side) => Number.parseFloat(side));
}

describe('the viewport on the stage', () => {
  it.each<[string, Staging, Frame | undefined, number[]]>([
    ['beside left, 60', BESIDE, undefined, [768, 0, 1152, 1080]],
    ['beside right, 70', { kind: 'beside', side: 'right', share: 70 }, undefined, [0, 0, 1344, 1080]],
    ['over', { kind: 'over', corner: 'bottom-left' }, undefined, [0, 0, 1920, 1080]],
    ['stacked, speaker below', { kind: 'stacked', speaker: 'bottom' }, VERTICAL_FRAME, [0, 0, 1080, 960]],
    ['over in 9:16', { kind: 'over', corner: 'bottom-right' }, VERTICAL_FRAME, [0, 0, 1080, 1920]],
  ])('is where the animation shows: %s', (_name, staging, frame, box) => {
    expect(boxOf(viewport(draw(stagedStory([{ staging }], frame))))).toEqual(box);
  });

  it('is filled by its camera: life-size without one, closer with a smaller one', () => {
    expect(cameraMove({ staging: BESIDE })).toMatch(/scale\(1\)$/);
    expect(cameraMove({ staging: BESIDE, camera: { x: 100, y: 50, width: 576, height: 540 } })).toBe('translate(-200px, -100px) scale(2)');
  });

  it('widens with the move to a picture without a speaker', () => {
    const project = stagedStory([{ staging: BESIDE }, {}]);
    // The moment at which the curve has come half the way.
    let [before, after] = [0, 1];
    for (let step = 0; step < 40; step += 1) {
      const middle = (before + after) / 2;
      if (stateAt(project, moveTime(project, middle)).viewport.x > 384) before = middle;
      else after = middle;
    }
    const box = boxOf(viewport(draw(project, moveTime(project, after))));
    [384, 0, 1536, 1080].forEach((side, index) => expect(box[index]).toBeCloseTo(side, 3));
  });

  it('holds everything of the animation, also what stands on the view, and lines of its own size', () => {
    const view = viewport(draw(stagedStory([{ staging: BESIDE }])));
    expect(view.querySelector('[data-element-id="title"]')).not.toBeNull();
    const lines = part(view, '[data-testid="strokes"]');
    expect([lines.getAttribute('width'), lines.getAttribute('height')]).toEqual(['1152', '1080']);
  });
});
