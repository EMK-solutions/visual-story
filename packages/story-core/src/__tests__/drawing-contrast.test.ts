import { describe, expect, it } from 'vitest';
import { drawingContrastFaults } from '../drawing-contrast';
import { designFaults } from '../free/design-faults';
import type { Element, Project } from '../types';

const drawing = (parts: unknown[], extra: Partial<Element> = {}): Element => ({ id: 'scene', content: { kind: 'drawing', width: 1000, height: 500, parts }, ...extra }) as Element;
const word = (fill: string | undefined, text = 'Manager') => ({ tag: 'text', attrs: { x: 10, y: 40, fontSize: 60, ...(fill ? { fill } : {}) }, text });

const project = (elements: Element[], theme?: Project['theme']): Project =>
  ({ story: { elements, snapshots: [] }, frame: { designWidth: 1920, designHeight: 1080 }, ...(theme ? { theme } : {}) }) as unknown as Project;

describe('drawingContrastFaults', () => {
  it('names dark words on the dark stage', () => {
    const faults = drawingContrastFaults(project([drawing([word('#0f172a')])], { palette: {}, background: '#0b1220' }));
    expect(faults).toHaveLength(1);
    expect(faults[0]).toMatch(/^scene: the words "Manager" in the drawing hardly show on the stage \(contrast 1\.\d\); use tone:ink$/);
  });

  it('never names tone:ink', () => {
    expect(drawingContrastFaults(project([drawing([word('tone:ink')])], { palette: { ink: '#0f172a' }, background: '#0b1220' }))).toEqual([]);
    expect(drawingContrastFaults(project([drawing([word('tone:ink')])], { palette: { ink: '#f8fafc' }, background: '#f8fafc' }))).toEqual([]);
  });

  it('passes light words on the dark stage and dark words on a light one', () => {
    expect(drawingContrastFaults(project([drawing([word('#f8fafc')])]))).toEqual([]);
    expect(drawingContrastFaults(project([drawing([word('#0f172a')])], { palette: {}, background: '#f8fafc' }))).toEqual([]);
    expect(drawingContrastFaults(project([drawing([word('#f8fafc')])], { palette: {}, background: '#f8fafc' }))).toHaveLength(1);
  });

  it('reads a tone as the theme colour of its role, and short hex colours', () => {
    expect(drawingContrastFaults(project([drawing([word('tone:neutral')])], { palette: { neutral: '#101820' }, background: '#0b1220' }))).toHaveLength(1);
    expect(drawingContrastFaults(project([drawing([word('#fff')])]))).toEqual([]);
  });

  it('finds words nested in a group, and those that take the fill of their group', () => {
    const group = { tag: 'g', attrs: { fill: '#0f172a' }, children: [{ tag: 'g', children: [{ tag: 'text', attrs: { x: 1, y: 1 }, text: 'Deep' }] }] };
    expect(drawingContrastFaults(project([drawing([group])]))[0]).toContain('"Deep"');
  });

  it('names words without a fill, which SVG draws in black', () => {
    expect(drawingContrastFaults(project([drawing([word(undefined)])]))).toHaveLength(1);
  });

  it('finds nothing in a drawing without words, or one that is not judged', () => {
    expect(drawingContrastFaults(project([drawing([{ tag: 'rect', attrs: { x: 0, y: 0, width: 5, height: 5, fill: '#000000' } }])]))).toEqual([]);
    expect(drawingContrastFaults(project([drawing([word('url(#sky)')])]))).toEqual([]);
  });

  it('judges only a drawing on the stage, not one on the paper of a panel', () => {
    const card: Element = { id: 'card', content: { kind: 'card', titleId: 't' } } as Element;
    expect(drawingContrastFaults(project([card, drawing([word('#0f172a')], { parentId: 'card' })]))).toEqual([]);
    const bare: Element = { ...card, look: { surface: 'none' } };
    expect(drawingContrastFaults(project([bare, drawing([word('#0f172a')], { parentId: 'card' })]))).toHaveLength(1);
  });
});

describe('designFaults with drawing words', () => {
  it('carries the contrast fault of a drawing a key picture shows', () => {
    const base = project([drawing([word('#0f172a')])]);
    const snapshot = { id: 'p1', title: 'P1', kind: 'key', camera: { x: 0, y: 0, width: 1920, height: 1080 }, states: { scene: { x: 100, y: 100, width: 1600, height: 800, opacity: 1 } } };
    const withPicture = { ...base, story: { ...base.story, snapshots: [snapshot] } } as unknown as Project;
    expect(designFaults(withPicture).join(' ')).toContain('hardly show on the stage');
    expect(designFaults(base)).toEqual([]);
  });
});
