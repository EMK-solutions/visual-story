import { describe, expect, it } from 'vitest';
import cardDemo from '../../../../apps/story/scripts/uc-struct-006.script.json';
import nestedFocus from '../../../../apps/story/scripts/nested-focus.script.json';
import { resolveWorldStates } from '../nesting';
import { DEMO_FRAME, type Element } from '../types';
import { cardElements, expandCards } from '../verbs/cards';
import { compositeLayout, naturalSize } from '../verbs/children';
import { compileScript, parseScript } from '../verbs/script';
import { validateProject } from '../validate';

const card = (id: string, parentId?: string): Element[] =>
  cardElements({ id, content: { kind: 'card', icon: 'lucide:star', title: id }, ...(parentId ? { parentId } : {}) });

describe('natural size of composites', () => {
  it('grows a group with its children instead of squeezing them', () => {
    const group: Element = { id: 'g', content: { kind: 'group', titleId: 'g-title', layout: 'column' } };
    const title: Element = { id: 'g-title', parentId: 'g', content: { kind: 'text', text: 'Group' } };
    const five = ['a', 'b', 'c', 'd', 'e'].flatMap((id) => card(id, 'g'));
    const elements = [group, title, ...five];
    const size = naturalSize(group, elements);
    expect(size.width).toBe(440 + 2 * 28);
    expect(size.height).toBe(2 * 28 + 72 + 20 + 5 * 140 + 4 * 20);
    const layout = compositeLayout(group, elements);
    for (const id of ['a', 'b', 'c', 'd', 'e']) expect(layout.boxes[id]).toMatchObject({ width: 440, height: 140 });
  });

  it('lets a row of cards be wider than the frame', () => {
    const group: Element = { id: 'row', content: { kind: 'group', layout: 'row' } };
    const elements = [group, ...['a', 'b', 'c', 'd', 'e'].flatMap((id) => card(id, 'row'))];
    expect(naturalSize(group, elements).width).toBeGreaterThan(DEMO_FRAME.designWidth);
  });

  it('nests: a group of groups is as large as its groups need', () => {
    const outer: Element = { id: 'outer', content: { kind: 'group', layout: 'row' } };
    const inner: Element = { id: 'inner', parentId: 'outer', content: { kind: 'group' } };
    const elements = [outer, inner, ...card('a', 'inner'), ...card('b', 'inner')];
    expect(naturalSize(outer, elements).width).toBe(naturalSize(inner, elements).width + 2 * 28);
  });
});

describe('inline cards', () => {
  it('expand into a card and its parts', () => {
    const elements = expandCards([
      { id: 'eu', content: { kind: 'card', icon: 'lucide:globe', title: 'EU launch', body: 'Q3' }, tone: 'warning' },
    ]);
    expect(elements.map((item) => item.id)).toEqual(['eu', 'eu-icon', 'eu-title', 'eu-body']);
    expect(elements[0]?.content).toEqual({ kind: 'card', iconId: 'eu-icon', titleId: 'eu-title', bodyId: 'eu-body' });
    expect(elements[1]).toMatchObject({ parentId: 'eu', tone: 'warning' });
    expect(elements[3]?.content).toMatchObject({ kind: 'text', style: 'body' });
  });
});

describe('decompose and recompose', () => {
  const project = compileScript(parseScript(cardDemo));
  const [overview, header] = project.story.snapshots.filter((still) => still.kind !== 'interim');

  it('flies the kept parts out into the header and lets the rest go', () => {
    expect(header?.states['eu-icon']).toMatchObject({ detached: true, opacity: 1 });
    expect(header?.states['eu-title']).toMatchObject({ detached: true, opacity: 1 });
    expect(header?.states.eu?.opacity).toBe(0);
    expect(header?.states.billing?.opacity).toBe(0);
    const before = resolveWorldStates(project.story.elements, overview?.states ?? {});
    const after = resolveWorldStates(project.story.elements, header?.states ?? {});
    expect(after['eu-icon']?.width ?? 0).toBeGreaterThan(before['eu-icon']?.width ?? 0);
    expect(after['eu-icon']?.y ?? 0).toBeLessThan(DEMO_FRAME.designHeight * 0.3);
    const iconRight = (after['eu-icon']?.x ?? 0) + (after['eu-icon']?.width ?? 0);
    expect(after['eu-title']?.x ?? 0).toBeGreaterThan(iconRight);
  });

  it('puts the card back together where it stood', () => {
    const last = project.story.snapshots[project.story.snapshots.length - 1];
    expect(last?.states['eu-icon']?.detached).toBeUndefined();
    expect(last?.states.eu).toEqual(overview?.states.eu);
    expect(last?.states.residency?.opacity).toBe(0);
  });

  it('refuses a part the composite does not have', () => {
    const script = JSON.parse(JSON.stringify(cardDemo)) as typeof cardDemo;
    const step = script.scenes[0]?.steps[0];
    if (step && 'keep' in step) step.keep = ['body'];
    expect(() => compileScript(parseScript(script))).toThrow(/"body" is not a part of "eu"/);
  });
});

describe('verbs on nested ids', () => {
  it('focuses on a card inside a group, and its parts go with it', () => {
    const project = compileScript(parseScript(nestedFocus));
    const focused = project.story.snapshots.find((still) => still.title === 'Billing');
    expect(focused?.states.billing).toMatchObject({ detached: true, opacity: 1 });
    expect(focused?.states.services?.opacity).toBe(0);
    expect(focused?.states['billing-title']?.detached).toBeUndefined();
  });
});

describe('connectors and nesting', () => {
  it('rejects a line between an element and its own parent', () => {
    const project = compileScript(parseScript(nestedFocus));
    const bad = {
      ...project,
      story: {
        ...project.story,
        elements: [...project.story.elements, { id: 'up', content: { kind: 'connector' as const, fromId: 'billing-icon', toId: 'services' } }],
      },
    };
    const result = validateProject(bad);
    expect(result.ok ? [] : result.issues).toContain(
      'element "up": a connector cannot join "billing-icon" and "services", one is inside the other',
    );
  });
});
