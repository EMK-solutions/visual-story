import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@visual-flow/story-core';
import { areaTypesLine, frameAreaRows } from '../frame-area-rows';

const VIEW = { width: 1920, height: 1080 };
const snapshot = (areas: Snapshot['areas']): Snapshot => ({ id: 'p1', title: 'p1', states: {}, ...(areas ? { areas } : {}) });

describe('frameAreaRows', () => {
  it('lists the top-level areas with their type, share of the view and items, nested areas included', () => {
    const rows = frameAreaRows(
      snapshot([
        { name: 'header', role: 'header', level: 1, box: { x: 0, y: 0, width: 1920, height: 108 }, ids: ['title'] },
        { name: 'main', role: 'main', level: 1, box: { x: 0, y: 108, width: 1440, height: 972 } },
        { name: 'left', role: 'section', level: 2, parent: 'main', box: { x: 0, y: 108, width: 720, height: 972 }, ids: ['a', 'b'] },
        { name: 'right', role: 'section', level: 2, parent: 'main', box: { x: 720, y: 108, width: 720, height: 972 }, ids: ['c'] },
        { name: 'aside-notes', role: 'aside', level: 1, box: { x: 1440, y: 108, width: 480, height: 972 }, ids: [] },
      ]),
      VIEW,
    );
    expect(rows).toEqual([
      { name: 'header', role: 'header', share: 10, items: 1, inner: [] },
      { name: 'main', role: 'main', share: 68, items: 3, inner: ['left (section)', 'right (section)'] },
      { name: 'aside-notes', role: 'aside', share: 23, items: 0, inner: [] },
    ]);
    expect(areaTypesLine(rows)).toBe('header, main, aside');
  });

  it('counts areas of one type', () => {
    const box = { x: 0, y: 0, width: 960, height: 1080 };
    const rows = frameAreaRows(snapshot([{ name: 'left', role: 'section', level: 1, box, ids: [] }, { name: 'right', role: 'section', level: 1, box, ids: [] }]), VIEW);
    expect(areaTypesLine(rows)).toBe('section ×2');
  });

  it('is empty for a picture without areas', () => {
    expect(frameAreaRows(snapshot(undefined), VIEW)).toEqual([]);
  });
});
