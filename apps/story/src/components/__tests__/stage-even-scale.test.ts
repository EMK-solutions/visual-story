import { gatherStory, projectDuration, type DrawingContent, type Project, type Staging } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { keepsItsShape, Stage } from '../Stage';
import { moveTime, stagedStory } from './staged-stories';

/** The style of one element as drawn. */
const styleOf = (html: string, id: string): string => html.split('<article ').find((part) => part.includes(`data-element-id="${id}"`))?.split('>')[0] ?? '';

describe('Stage, a card whose box changes shape', () => {
  it('scales an icon card evenly when it grows from tall to square, so its icon stays round', () => {
    const html = renderToStaticMarkup(createElement(Stage, { project: gatherStory(), timeSeconds: 60 }));
    const north = styleOf(html, 'north');
    const scale = /scale\(([\d.]+), ([\d.]+)\)/.exec(north);
    expect(scale).not.toBeNull();
    expect(Number(scale?.[1])).toBeCloseTo(Number(scale?.[2]), 5);
  });

  it('keeps the shape of cards and icons, not of plates, shapes or maps', () => {
    for (const kind of ['icon', 'icon-label', 'card', 'stat', 'chip']) expect(keepsItsShape(kind)).toBe(true);
    for (const kind of ['plate', 'shape', 'lane', 'map', 'map-region', 'drawing']) expect(keepsItsShape(kind)).toBe(false);
  });
});

describe('Stage, a drawing whose box changes shape', () => {
  const BESIDE: Staging = { kind: 'beside', side: 'left' };
  const TRACK: DrawingContent = { kind: 'drawing', width: 1760, height: 100, parts: [{ tag: 'circle', attrs: { cx: 160, cy: 50, r: 20 } }] };

  /** Two pictures: a drawing, a track of steps, in a box 952 wide, then in one 1760 wide, both about as high. */
  function trackStory(staging?: Staging, content: DrawingContent = TRACK): Project {
    const project = stagedStory([{ ...(staging ? { staging } : {}) }, {}]);
    const boxes = [{ x: 100, y: 760, width: 952, height: 108, opacity: 1 }, { x: 80, y: 720, width: 1760, height: 112, opacity: 1 }];
    const snapshots = project.story.snapshots.map((snapshot, index) => ({ ...snapshot, states: { ...snapshot.states, track: boxes[index] ?? { x: 0, y: 0, width: 1, height: 1, opacity: 0 } } }));
    return { ...project, story: { ...project.story, elements: [...project.story.elements, { id: 'track', content }], snapshots } };
  }
  const scaleAt = (project: Project, timeSeconds: number): number[] => {
    const style = styleOf(renderToStaticMarkup(createElement(Stage, { project, timeSeconds })), 'track');
    return (/scale\(([\d.]+), ([\d.]+)\)/.exec(style) ?? []).slice(1).map(Number);
  };

  it('is laid out anew in a story with a speaker, at rest and in the move, so its dots stay round', () => {
    const project = trackStory(BESIDE);
    for (const time of [moveTime(project, 0.4), projectDuration(project) - 0.1]) {
      const [across = 0, down = 1] = scaleAt(project, time);
      expect(across).toBeCloseTo(down, 5);
    }
  });

  it('shows words that start just outside it, only in a story with a speaker', () => {
    const labelled: DrawingContent = { ...TRACK, parts: [...TRACK.parts, { tag: 'text', attrs: { x: 80, y: 60, fontSize: 41, textAnchor: 'end' }, text: '95%' }] };
    const overflowOf = (project: Project): string | undefined => /overflow:(\w+)/.exec(styleOf(renderToStaticMarkup(createElement(Stage, { project, timeSeconds: 0 })), 'track'))?.[1];
    expect(overflowOf(trackStory(BESIDE, labelled))).toBe('visible');
    expect(overflowOf(trackStory(BESIDE))).toBe('hidden');
    expect(overflowOf(trackStory(undefined, labelled))).toBe('hidden');
  });

  it('is drawn as before in a wide story without a speaker', () => {
    const project = trackStory();
    const [across = 0, down = 0] = scaleAt(project, projectDuration(project) - 0.1);
    expect(across / down).toBeCloseTo((1760 / 952) * (108 / 112), 3);
  });
});
