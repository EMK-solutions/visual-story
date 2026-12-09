import { describe, expect, it } from 'vitest';
import type { Camera, ElementState } from '../types';
import { entryBox, exitBox, resolveEnter, resolveExit, type MotionContext } from '../verbs/common';

const camera: Camera = { x: 0, y: 0, width: 1920, height: 1080 };
const box: ElementState = { x: 800, y: 400, width: 200, height: 100, opacity: 1 };
const hub: ElementState = { x: 100, y: 100, width: 100, height: 100, opacity: 1 };
const context: MotionContext = { camera, boxOf: (id) => (id === 'hub' ? hub : undefined) };
const middle = (state: ElementState) => ({ x: state.x + state.width / 2, y: state.y + state.height / 2 });

describe('entrances', () => {
  it('slides in from past each edge of the view, keeping the other axis', () => {
    const left = entryBox(box, { from: 'left' }, context);
    expect(left.x + left.width).toBeLessThan(camera.x);
    expect(left.y).toBe(box.y);
    expect(left.opacity).toBe(1);
    expect(entryBox(box, { from: 'right' }, context).x).toBeGreaterThan(camera.x + camera.width);
    expect(entryBox(box, { from: 'top' }, context).y + box.height).toBeLessThan(camera.y);
    expect(entryBox(box, { from: 'bottom' }, context).y).toBeGreaterThan(camera.y + camera.height);
    expect(entryBox(box, { from: 'left', style: 'fade' }, context).opacity).toBe(0);
  });

  it('emerges small from the view centre or from an element', () => {
    const fromCenter = entryBox(box, { from: 'center' }, context);
    expect(middle(fromCenter)).toEqual({ x: 960, y: 540 });
    expect(fromCenter.width).toBeLessThan(box.width);
    const fromHub = entryBox(box, { from: 'hub' }, context);
    expect(middle(fromHub)).toEqual(middle(hub));
    expect(fromHub.opacity).toBe(0);
  });

  it('rises, pops or fades in place', () => {
    expect(entryBox(box, { style: 'rise' }, context).y).toBeGreaterThan(box.y);
    const pop = entryBox(box, { style: 'pop' }, context);
    expect(middle(pop)).toEqual(middle(box));
    expect(pop.width).toBeLessThan(box.width);
    expect(entryBox(box, { style: 'fade' }, context)).toEqual({ ...box, opacity: 0 });
  });

  it('maps the legacy entrance name and shorthand fields', () => {
    expect(resolveEnter({ entrance: 'fade' }, { from: 'place', style: 'rise' })).toEqual({ from: 'place', style: 'fade' });
    expect(resolveEnter({}, { from: 'hub', style: 'pop' })).toEqual({ from: 'hub', style: 'pop' });
    expect(resolveEnter({ enterFrom: 'left' }, { from: 'hub', style: 'pop' })).toEqual({ from: 'left' });
    expect(resolveEnter({ enterStyle: 'fade' }, { from: 'hub', style: 'pop' })).toEqual({ from: 'hub', style: 'fade' });
  });
});

describe('exits', () => {
  it('mirrors entrances: out past an edge, into the centre, or into an element', () => {
    expect(exitBox(box, { to: 'right' }, context).x).toBeGreaterThan(camera.width);
    expect(middle(exitBox(box, { to: 'center' }, context))).toEqual({ x: 960, y: 540 });
    const collapsed = exitBox(box, { to: 'hub' }, context);
    expect(middle(collapsed)).toEqual(middle(hub));
    expect(collapsed.opacity).toBe(0);
  });

  it('shrinks in place or scatters away from the focus point', () => {
    const shrunk = exitBox(box, { style: 'shrink' }, context);
    expect(middle(shrunk)).toEqual(middle(box));
    expect(shrunk.width).toBeLessThan(box.width);
    const scattered = exitBox(box, { style: 'scatter' }, { ...context, focus: { x: 0, y: 450 } });
    expect(middle(scattered).x).toBeGreaterThan(middle(box).x);
    expect(scattered.opacity).toBe(0);
    expect(resolveExit({}, { to: 'place', style: 'fade' })).toEqual({ to: 'place', style: 'fade' });
  });
});
