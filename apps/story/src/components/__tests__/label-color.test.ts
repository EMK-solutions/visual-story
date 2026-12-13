import type { Element, Project, Snapshot } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { labelColor } from '../label-color';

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
