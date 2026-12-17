import { DEMO_FRAME, SCHEMA_VERSION, type Element, type ElementState, type Project } from '@visual-flow/story-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Stage } from '../Stage';
import { VIEW_LAYER, viewLayerIds } from '../view-layer';

const BOX: ElementState = { x: 100, y: 100, width: 600, height: 300, opacity: 1 };
const PART: ElementState = { x: 0.1, y: 0.1, width: 0.8, height: 0.2, opacity: 1 };

function projectOf(elements: Element[]): Project {
  const states = Object.fromEntries(elements.map(({ id, parentId }) => [id, parentId ? PART : BOX]));
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [{ id: 'seg', text: 'One line.' }] },
    story: { id: 'one', elements, snapshots: [{ id: 'a', title: 'A', states }], sceneIds: ['s'], scenes: { s: { id: 's', title: 'S', beats: [{ id: 'b', snapshotId: 'a', speechSegmentId: 'seg' }] } }, transitions: [] },
  };
}

/** The z-index the stage draws each element at. */
function layers(elements: Element[]): Record<string, number> {
  const html = renderToStaticMarkup(createElement(Stage, { project: projectOf(elements), timeSeconds: 0.5 }));
  return Object.fromEntries(
    elements.map(({ id }) => {
      const part = html.split('<article ').find((each) => each.includes(`data-element-id="${id}"`)) ?? '';
      return [id, Number(/z-index:(-?\d+)/.exec(part)?.[1])];
    }),
  );
}

const plate: Element = { id: 'plate', content: { kind: 'plate' } };
const shelf: Element = { id: 'shelf', content: { kind: 'shape', shape: 'rect' } };
const screws: Element = { id: 'screws', content: { kind: 'icon', icon: 'lucide:bolt', shape: 'circle' } };
const label: Element = { id: 'label', content: { kind: 'text', text: 'Screws', style: 'title' } };
const header: Element = { id: 'header', anchor: 'view', content: { kind: 'plate' } };
const title: Element = { id: 'title', anchor: 'view', content: { kind: 'text', text: 'One order', style: 'title' } };
const goal: Element = { id: 'goal', anchor: 'view', tone: 'positive', content: { kind: 'group' } };
const goalName: Element = { id: 'goal-name', parentId: 'goal', content: { kind: 'text', text: 'Plant trees', style: 'title' } };

describe('the view layer (review of P5, B3)', () => {
  it('holds the anchored elements and all their parts', () => {
    expect([...viewLayerIds([plate, header, goal, goalName, screws])].sort()).toEqual(['goal', 'goal-name', 'header']);
  });

  it('draws every anchored element and its parts above every world element', () => {
    const z = layers([plate, shelf, screws, label, header, title, goal, goalName]);
    const world = Math.max(z.plate!, z.shelf!, z.screws!, z.label!);
    for (const id of ['header', 'title', 'goal', 'goal-name']) expect(z[id]).toBeGreaterThan(world);
  });

  it('keeps the order inside each layer: a plate under a text, a part over its panel', () => {
    const z = layers([plate, label, header, title, goal, goalName]);
    expect(z.header! - VIEW_LAYER).toBe(z.plate);
    expect(z.title! - VIEW_LAYER).toBe(z.label);
    expect(z.title).toBeGreaterThan(z.header!);
    expect(z['goal-name']).toBeGreaterThan(z.goal!);
  });
});
