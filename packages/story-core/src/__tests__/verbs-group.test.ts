import { describe, expect, it } from 'vitest';
import groupDemo from '../../../../apps/story/scripts/uc-struct-005.script.json';
import { resolveWorldStates } from '../nesting';
import { projectDuration, stateAt } from '../timeline';
import type { ElementState } from '../types';
import { childLayout } from '../verbs/children';
import { compileScript, parseScript } from '../verbs/script';

const CHILDREN: Record<string, string[]> = {
  frontend: ['frontend-title', 'web', 'mobile'],
  backend: ['backend-title', 'api', 'db'],
  ops: ['ops-title', 'monitoring', 'oncall'],
};

function inside(child: ElementState, parent: ElementState): boolean {
  const slack = 0.5;
  return (
    child.x >= parent.x - slack &&
    child.y >= parent.y - slack &&
    child.x + child.width <= parent.x + parent.width + slack &&
    child.y + child.height <= parent.y + parent.height + slack
  );
}

describe('group kind in a script', () => {
  const project = compileScript(parseScript(groupDemo));

  it('lays the title in a header band and the other children below it', () => {
    const elements = project.story.elements;
    const backend = elements.find((item) => item.id === 'backend');
    if (!backend) throw new Error('no backend');
    const layout = childLayout(backend, elements);
    const title = layout['backend-title'];
    const api = layout.api;
    expect(title && api && title.y + title.height <= api.y).toBe(true);
    expect(Object.values(layout).every((box) => box.x >= 0 && box.x + box.width <= 1 && box.y >= 0 && box.y + box.height <= 1)).toBe(true);
  });

  it('gives every child of a placed group a relative state in every still', () => {
    for (const still of project.story.snapshots) {
      for (const [parent, children] of Object.entries(CHILDREN)) {
        if (!still.states[parent]) continue;
        for (const child of children) expect(still.states[child], `${still.id} ${child}`).toBeDefined();
      }
      const world = resolveWorldStates(project.story.elements, still.states);
      for (const [parent, children] of Object.entries(CHILDREN)) {
        const box = world[parent];
        if (!box) continue;
        for (const child of children) {
          // A part waiting to be revealed is hidden a little below its place.
          const part = world[child] as ElementState;
          if (part.opacity > 0) expect(inside(part, box), `${still.id} ${child}`).toBe(true);
        }
      }
    }
  });

  it('keeps the shown children inside their group at every moment of playback', () => {
    const duration = projectDuration(project);
    for (let time = 0; time <= duration; time += 0.25) {
      const frame = stateAt(project, time);
      const byId = new Map(frame.elements.map((item) => [item.elementId, item]));
      for (const [parent, children] of Object.entries(CHILDREN)) {
        const box = byId.get(parent);
        if (!box?.visible) continue;
        for (const child of children) {
          const part = byId.get(child) as ElementState;
          if (part.opacity >= 1) expect(inside(part, box), `${time}s ${child}`).toBe(true);
        }
      }
    }
  });

  it('detaches a child that a step places on its own', () => {
    const script = { ...groupDemo, start: { ...groupDemo.start, show: ['web'] }, scenes: [{ title: 'Alone', steps: [] }] };
    const alone = compileScript(parseScript(script));
    expect(alone.story.snapshots[0]?.states.web?.detached).toBe(true);
  });

  it('opens with empty groups of one size, then reveals their parts one per beat', () => {
    const [first, second] = project.story.snapshots;
    const world = resolveWorldStates(project.story.elements, first?.states ?? {});
    expect(world.frontend?.width).toBeCloseTo(world.backend?.width ?? 0);
    expect(world.frontend?.height).toBeCloseTo(world.backend?.height ?? 0);
    expect(world.web?.opacity).toBe(0);
    expect(world['frontend-title']?.opacity).toBe(1);
    const next = resolveWorldStates(project.story.elements, second?.states ?? {});
    expect(next.web?.opacity).toBe(1);
    expect(next.mobile?.opacity).toBe(0);
  });

  it('draws the lines between groups only in the connect beat', () => {
    const database = project.story.snapshots.find((still) => still.title === 'Database');
    const calls = project.story.snapshots.find((still) => still.title === 'Calls');
    expect(database?.states['web-calls-api']?.draw ?? 0).toBe(0);
    expect(calls?.states['web-calls-api']?.draw).toBe(1);
    expect(calls?.states['mobile-calls-api']?.draw).toBe(1);
  });

  it('moves the two groups up to make room, then fills operations below them', () => {
    const calls = project.story.snapshots.find((still) => still.title === 'Calls');
    const room = project.story.snapshots.find((still) => still.title === 'Making room');
    const last = project.story.snapshots.at(-1);
    expect((room?.states.frontend?.y ?? 0) < (calls?.states.frontend?.y ?? 0)).toBe(true);
    const world = resolveWorldStates(project.story.elements, last?.states ?? {});
    const ops = world.ops as ElementState;
    expect(ops.y).toBeGreaterThan((world.frontend?.y ?? 0) + (world.frontend?.height ?? 0));
    expect(world.monitoring?.y).toBeCloseTo(world.oncall?.y ?? -1);
  });
});
