import type { Element, Project, Snapshot } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { drawingInk, labelColor } from '../label-color';

const title: Element = { id: 'sales-title', parentId: 'sales', content: { kind: 'text', text: 'Sales', style: 'title' } };
const card: Element = { id: 'sales', tone: 'accent', content: { kind: 'card', titleId: 'sales-title' } };
const project = { story: { elements: [card, title], snapshots: [] } } as unknown as Project;
const box = { x: 0, y: 0, width: 1, height: 1, opacity: 1 };
const drawn = (opacity: number, detached: boolean) => ({
  elements: [{ elementId: 'sales', opacity }],
  stills: [{ id: 'one', states: { 'sales-title': { ...box, ...(detached ? { detached } : {}) } } } as unknown as Snapshot],
});

describe('labelColor', () => {
  it('gives a title that has left its card the tone of the card', () => {
    expect(labelColor(project, drawn(0, true), title)).toContain('color-mix');
  });

  it('leaves a title in a dimmed card, or in a visible one, as it is', () => {
    expect(labelColor(project, drawn(0.3, false), title)).toBeUndefined();
    expect(labelColor(project, drawn(1, false), title)).toBeUndefined();
  });

  it('colours words with a tone of their own', () => {
    const own: Element = { id: 'gain', tone: 'positive', content: { kind: 'text', text: 'Up' } };
    expect(labelColor(project, drawn(1, false), own)).toContain('color-mix');
  });

  it('mixes a tone towards the ink of the stage', () => {
    const own: Element = { id: 'gain', tone: 'positive', content: { kind: 'text', text: 'Up' } };
    const onLight: Project = { ...project, theme: { palette: {}, background: '#f8fafc' } };
    expect(labelColor(project, drawn(1, false), own)).toBe('color-mix(in srgb, #059669 70%, white)');
    expect(labelColor(onLight, drawn(1, false), own)).toBe('color-mix(in srgb, #059669 70%, black)');
  });
});

describe('drawingInk', () => {
  const picture: Element = { id: 'pic', content: { kind: 'drawing', width: 10, height: 10, parts: [] } };
  const onCard: Element = { ...picture, id: 'pic-in-card', parentId: 'sales' };
  const flatCard: Element = { ...card, look: { surface: 'none' } };
  const light: Project = { ...project, story: { ...project.story, elements: [card, onCard, picture] }, theme: { palette: {}, background: '#f8fafc' } };

  it('is the light ink on a dark stage and the dark ink on a light one', () => {
    const dark = { story: { elements: [picture], snapshots: [] } } as unknown as Project;
    const onLight = { ...dark, theme: { palette: {}, background: '#f8fafc' } } as Project;
    expect(drawingInk(dark, drawn(1, false), picture)).toBe('#f8fafc');
    expect(drawingInk(onLight, drawn(1, false), picture)).toBe('#0f172a');
  });

  it('is the dark ink in a panel with paper, even on a dark stage', () => {
    const dark = { story: { elements: [card, onCard], snapshots: [] } } as unknown as Project;
    expect(drawingInk(dark, drawn(1, false), onCard)).toBe('#0f172a');
  });

  it('is the ink of the stage in a panel without paper', () => {
    const dark = { story: { elements: [flatCard, onCard], snapshots: [] } } as unknown as Project;
    expect(drawingInk(dark, drawn(1, false), onCard)).toBe('#f8fafc');
    expect(drawingInk(light, drawn(1, false), picture)).toBe('#0f172a');
  });
});
