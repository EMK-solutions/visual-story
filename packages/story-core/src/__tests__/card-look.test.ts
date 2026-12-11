import { describe, expect, it } from 'vitest';
import { offFrameConnectors } from '../lint';
import type { Project } from '../types';
import { compositeLayout, iconShapeOf, textAlignOf } from '../verbs/children';
import { agentScriptJsonSchema, compileScript, parseScript } from '../verbs/script';

function cards(extra: Record<string, unknown>) {
  return compileScript(
    parseScript({
      id: 'look',
      elements: [{ id: 'a', content: { kind: 'card', icon: 'lucide:star', title: 'A', body: 'Body', ...extra } }],
      start: { show: ['a'], line: 'One card.' },
      scenes: [{ title: 'Only', steps: [] }],
    }),
  ).story.elements;
}

describe('card text alignment and icon shape', () => {
  it('centres the title and body of an icon-top card by default', () => {
    const elements = cards({ variant: 'icon-top' });
    const title = elements.find((item) => item.id === 'a-title');
    const body = elements.find((item) => item.id === 'a-body');
    expect(title && textAlignOf(elements, title)).toBe('center');
    expect(body && textAlignOf(elements, body)).toBe('center');
  });

  it('aligns other variants left, and the card can override', () => {
    const plain = cards({});
    const title = plain.find((item) => item.id === 'a-title');
    expect(title && textAlignOf(plain, title)).toBe('left');
    const right = cards({ variant: 'icon-top', align: 'right' });
    const rightTitle = right.find((item) => item.id === 'a-title');
    expect(rightTitle && textAlignOf(right, rightTitle)).toBe('right');
  });

  it('draws the icon on a circle unless the card names a shape', () => {
    const plain = cards({});
    const icon = plain.find((item) => item.id === 'a-icon');
    expect(icon && iconShapeOf(plain, icon)).toBe('circle');
    const rounded = cards({ iconShape: 'rounded' });
    const roundedIcon = rounded.find((item) => item.id === 'a-icon');
    expect(roundedIcon && iconShapeOf(rounded, roundedIcon)).toBe('rounded');
  });

  it('rejects an unknown icon shape', () => {
    expect(() => cards({ iconShape: 'star' })).toThrow();
  });
});

describe('card width', () => {
  const layoutOf = (extra: Record<string, unknown>) => {
    const elements = cards({ body: undefined, ...extra });
    return compositeLayout(elements.find((item) => item.id === 'a')!, elements);
  };

  it('gives the extra width of a one-row card to its title and keeps the icon round', () => {
    const { size, boxes } = layoutOf({ width: 600 });
    expect(size).toEqual({ width: 600, height: 140 });
    expect(boxes['a-icon']).toMatchObject({ width: 100, height: 100 });
    expect(boxes['a-title']!.width).toBe(432);
  });

  it('widens a card without an icon, and leaves room for a flag', () => {
    expect(layoutOf({ icon: undefined, width: 600 }).boxes['a-title']!.width).toBe(544);
    expect(layoutOf({ width: 600, flag: 'Late' }).size.width).toBe(760);
  });

  it('centres the icon of a wider icon-top card over its title', () => {
    const { size, boxes } = layoutOf({ variant: 'icon-top', width: 440 });
    expect(size).toEqual({ width: 440, height: 268 });
    expect(boxes['a-icon']).toMatchObject({ x: 160, width: 120, height: 120 });
    expect(boxes['a-title']).toMatchObject({ x: 24, width: 392 });
  });

  it('keeps the default widths without one', () => {
    expect(layoutOf({}).size.width).toBe(440);
    expect(layoutOf({ variant: 'icon-top' })).toMatchObject({ size: { width: 320 }, boxes: { 'a-icon': { x: 100 }, 'a-title': { width: 272 } } });
  });

  it('is refused when it is not positive, and is not offered to a script-writing model', () => {
    expect(() => cards({ width: 0 })).toThrow();
    const [, card = ''] = /"const":"card"(.*?)"required"/.exec(JSON.stringify(agentScriptJsonSchema())) ?? [];
    expect(card).toContain('"surface"');
    expect(card).not.toContain('"width"');
  });
});

describe('lines never lead off screen', () => {
  const script = {
    id: 'off',
    elements: [
      { id: 'a', content: { kind: 'icon-label', icon: 'lucide:star', label: 'A' } },
      { id: 'b', content: { kind: 'icon-label', icon: 'lucide:star', label: 'B' } },
      { id: 'a-b', content: { kind: 'connector', fromId: 'a', toId: 'b' } },
    ],
    start: { show: ['a'], line: 'A.' },
    scenes: [{ title: 'Away', steps: [{ verb: 'travel', to: 'right', enter: ['b'], line: 'B, far away.' }] }],
  };

  it('does not draw a line whose other end is outside the camera window', () => {
    const project = compileScript(parseScript(script));
    const last = project.story.snapshots.at(-1);
    expect(last?.states['a-b']?.draw ?? 0).toBe(0);
    expect(offFrameConnectors(project)).toEqual([]);
  });

  it('reports a hand-made still that shows such a line', () => {
    const project = compileScript(parseScript(script));
    const last = project.story.snapshots.at(-1);
    if (!last) throw new Error('no still');
    const broken: Project = {
      ...project,
      story: {
        ...project.story,
        snapshots: project.story.snapshots.map((still) =>
          still.id === last.id ? { ...still, states: { ...still.states, a: { ...(project.story.snapshots[0]?.states.a ?? { x: 0, y: 0, width: 1, height: 1, opacity: 1 }), opacity: 1 }, 'a-b': { x: 0, y: 0, width: 0, height: 0, opacity: 1, draw: 1 } } } : still,
        ),
      },
    };
    expect(offFrameConnectors(broken).length).toBeGreaterThan(0);
  });
});

describe('connect', () => {
  const base = {
    id: 'link',
    elements: [
      { id: 'a', content: { kind: 'icon-label', icon: 'lucide:star', label: 'A' } },
      { id: 'b', content: { kind: 'icon-label', icon: 'lucide:star', label: 'B' } },
      { id: 'a-b', content: { kind: 'connector', fromId: 'a', toId: 'b' } },
    ],
    start: { show: ['a', 'b'], line: 'A and B.' },
  };

  it('holds a line until its connect step, then draws it while nothing moves', () => {
    const project = compileScript(
      parseScript({ ...base, scenes: [{ title: 'Join', steps: [{ verb: 'connect', links: ['a-b'], line: 'They talk.' }] }] }),
    );
    const [first, second] = project.story.snapshots;
    expect(first?.states['a-b']?.draw ?? 0).toBe(0);
    expect(second?.states['a-b']?.draw).toBe(1);
    expect(second?.states.a).toEqual(first?.states.a);
  });

  it('rejects an element that is not a connector', () => {
    expect(() =>
      compileScript(parseScript({ ...base, scenes: [{ title: 'Join', steps: [{ verb: 'connect', links: ['a'], line: 'No.' }] }] })),
    ).toThrow(/not a connector/);
  });
});
