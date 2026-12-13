import { MAP_COLORS, compileScript, projectDuration, regionFill, resolveTimeline, type Element, type Project } from '@visual-flow/story-core';
import { loadOutlines, outlinesOf } from '@visual-flow/story-maps';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import lightUp from '../../../scripts/uc-map-001.script.json';
import inFocus from '../../../scripts/uc-map-002.script.json';
import { borderWidth } from '../map-border';
import { RegionFace } from '../RegionFace';
import { Stage } from '../Stage';

const LIGHT_UP = compileScript(lightUp);
const IN_FOCUS = compileScript(inFocus);
const PRIMARY = '#2563eb';

const stage = (project: Project, timeSeconds: number): string => renderToStaticMarkup(createElement(Stage, { project, timeSeconds }));
/** The markup of one element, its style first. */
const partOf = (html: string, id: string): string => html.split('<article ').find((part) => part.includes(`data-element-id="${id}"`)) ?? expect.fail(`no "${id}"`);
const numberIn = (text: string, pattern: RegExp): number => Number(pattern.exec(text)?.[1] ?? expect.fail(`no ${pattern}`));
const layerOf = (html: string, id: string): number => numberIn(partOf(html, id), /z-index:(-?\d+)/);
const fillOf = (html: string, id: string) => ({ color: /<path[^>]* fill="(#[0-9a-f]{6})"/.exec(partOf(html, id))?.[1], opacity: numberIn(partOf(html, id), /<path[^>]* opacity="([\d.]+)"/) });
const articleOpacity = (html: string, id: string): number => numberIn(partOf(html, id), /;opacity:([\d.]+)/);

/** The middle of the move into a still, by its place in the story, and the end of the still itself. */
function timesOf(project: Project, index: number): { middle: number; end: number } {
  const { segments } = resolveTimeline(project);
  const holds = segments.filter(({ kind }) => kind === 'hold');
  const moves = segments.filter(({ kind }) => kind !== 'hold');
  const [move, hold] = [moves[index - 1], holds[index]];
  if (!move || !hold) throw new Error(`no still ${index}`);
  return { middle: move.startSeconds + move.durationSeconds / 2, end: hold.startSeconds + hold.durationSeconds - 0.001 };
}

beforeAll(async () => {
  await loadOutlines('western-europe');
});

describe('a map on the stage', () => {
  it('draws the land and the regions the story does not act on, and leaves out those with an element', () => {
    const map = partOf(stage(LIGHT_UP, 0), 'europe');
    const { regions, land } = outlinesOf('western-europe')!;
    expect(map).toContain(land);
    expect([...map.matchAll(/data-region="(\w+)"/g)].map(([, code]) => code)).toEqual(Object.keys(regions).filter((code) => !['FR', 'DE', 'ES'].includes(code)));
    expect(map).not.toContain(regions.FR);
    expect(partOf(stage(LIGHT_UP, 0), 'europe-fr')).toContain(regions.FR);
    expect(map).not.toContain('#f8fafc');
  });

  it('fills a region as its highlight says: land, a mix half-way, its colour', () => {
    const { middle, end } = timesOf(LIGHT_UP, 1);
    expect(fillOf(stage(LIGHT_UP, 0), 'europe-fr')).toEqual({ color: MAP_COLORS.land, opacity: 1 });
    expect(fillOf(stage(LIGHT_UP, middle), 'europe-fr')).toEqual(regionFill(PRIMARY, 0.5, 0));
    expect(fillOf(stage(LIGHT_UP, end), 'europe-fr')).toEqual({ color: PRIMARY, opacity: 1 });
    expect(fillOf(stage(LIGHT_UP, end), 'europe-de')).toEqual({ color: MAP_COLORS.land, opacity: 1 });
  });

  it('dims the backdrop, not the region in focus or its label', () => {
    const html = stage(IN_FOCUS, timesOf(IN_FOCUS, 2).end);
    expect(numberIn(partOf(html, 'europe'), /<g [^>]*opacity="([\d.]+)"/)).toBeCloseTo(0.45);
    expect(articleOpacity(html, 'europe')).toBe(1);
    expect(fillOf(html, 'europe-de')).toEqual({ color: PRIMARY, opacity: 1 });
    expect([articleOpacity(html, 'europe-de'), articleOpacity(html, 'europe-de-name')]).toEqual([1, 1]);
    expect(fillOf(html, 'europe-fr')).toEqual(regionFill(PRIMARY, 0.35, 0.55));
    expect(articleOpacity(html, 'europe-fr-name')).toBe(0.5);
  });

  it('writes the names light, with a halo that nothing cuts off, also in the middle of a move', () => {
    const { middle, end } = timesOf(LIGHT_UP, 1);
    for (const time of [middle, end]) {
      const name = partOf(stage(LIGHT_UP, time), 'europe-fr-name');
      expect(name).toMatch(/color:#f8fafc[^"]*text-shadow:[^"]*#0b1220[^"]*overflow:visible|color:#f8fafc[^"]*overflow:visible[^"]*text-shadow:/);
      expect(name).not.toContain('overflow:hidden');
    }
  });

  it('lies under everything else: map, quiet region, lit region, label, box, line, title', () => {
    const project = compileScript({
      id: 'layers',
      elements: [
        ...lightUp.elements,
        { id: 'title', content: { kind: 'text', text: 'Our markets' } },
        { id: 'box', content: { kind: 'group' } },
        { id: 'line', content: { kind: 'connector', fromId: 'title', toId: 'box' } },
      ],
      start: { show: ['europe', 'title', 'box'], line: 'Our markets.' },
      scenes: [{ title: 'Markets', steps: [{ verb: 'highlight', on: ['europe-fr'], line: 'France.' }] }],
    });
    const html = stage(project, projectDuration(project));
    const strokes = numberIn(html, /<svg[^>]*z-index:(\d+)/);
    const layers = [...['europe', 'europe-de', 'europe-fr', 'europe-fr-name', 'box'].map((id) => layerOf(html, id)), strokes, layerOf(html, 'title')];
    expect(layers).toEqual([...layers].sort((a, b) => a - b));
    expect(new Set(layers).size).toBe(layers.length);
  });

  it('fades its edges only when it does not fill the frame', () => {
    const inset: Project = {
      ...LIGHT_UP,
      story: { ...LIGHT_UP.story, snapshots: LIGHT_UP.story.snapshots.map((still) => ({ ...still, states: { ...still.states, europe: { ...still.states.europe!, x: 480, y: 270, width: 960, height: 540 } } })) },
    };
    expect(partOf(stage(inset, 0), 'europe')).toMatch(/mask-image:linear-gradient\(to right, transparent, #000 6%, #000 94%, transparent\)/);
    expect(partOf(stage(LIGHT_UP, 0), 'europe')).not.toContain('mask-image');
  });
});

describe('borderWidth', () => {
  const MAP = { width: 1920 };

  it('keeps a border equally thick on the frame', () => {
    expect(borderWidth(MAP, 1920, 1)).toBe(1.5);
    expect(borderWidth(MAP, 1920, 2)).toBe(0.75);
    expect(borderWidth(MAP, 960, 1)).toBe(3);
    expect(borderWidth(MAP, 0, 1)).toBe(0);
  });

  it('is the same for the backdrop and the regions', () => {
    const html = stage(LIGHT_UP, 0);
    const widths = ['europe', 'europe-fr', 'europe-de', 'europe-es'].map((id) => numberIn(partOf(html, id), /stroke-width="([\d.]+)"/));
    for (const width of widths) expect(width).toBeCloseTo(1.5);
  });
});

describe('a region without data', () => {
  const region = (key: string, highlight: number) =>
    createElement(RegionFace, { key, content: { kind: 'region', region: 'western-europe/IE' } satisfies Element['content'], paint: { color: MAP_COLORS.noData, isNoData: true }, highlight, dim: 0, drawnWidth: 122.6, cameraScale: 1 });

  it('has lines over it once it is lit, with a pattern of its own in every stage', () => {
    const html = renderToStaticMarkup(createElement(Fragment, null, region('one', 1), region('two', 1)));
    const ids = [...html.matchAll(/<pattern id="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(html).toContain(`fill="url(#${id})"`);
    expect(renderToStaticMarkup(region('one', 0))).not.toContain('<pattern');
  });
});
