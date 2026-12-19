import { describe, expect, it } from 'vitest';
import { expandPanels } from '../free/panel';
import { panelPlan, readPanelSizing } from '../free/panel-size';
import { PANEL_TYPES, PANEL_TYPE_NAMES, readPanelType } from '../free/panel-types';

const MISSING = 'Panel "p" needs a "type": card, tile, bar, note, badge or generic. Pick what it is (the guide\'s table of panel types).';
const unknown = (value: string) => `Panel "p": "type" "${value}" is not a panel type; the types are card, tile, bar, note, badge and generic.`;
const AXIS_FAULT = (axis: string) => `Panel "p": "sizing.${axis}" is "shape", "fill", "hug" or a share of the cell from 0.1 to 1.`;
const units = { width: 600, height: 200 };

describe('PANEL_TYPES (TM P8.1, D2)', () => {
  it('has exactly the six types, in order', () => {
    expect(PANEL_TYPE_NAMES).toEqual(['card', 'tile', 'bar', 'note', 'badge', 'generic']);
    expect(Object.keys(PANEL_TYPES)).toEqual([...PANEL_TYPE_NAMES]);
  });

  it('gives each type the rules, growth and paper of the table', () => {
    const rows = Object.fromEntries(PANEL_TYPE_NAMES.map((name) => {
      const { width, height, grows, paper } = PANEL_TYPES[name];
      return [name, { width, height, grows, paper }];
    }));
    expect(rows).toEqual({
      card: { width: 'line', height: 'across', grows: { height: 'bodies' }, paper: 'dark' },
      tile: { width: 'shape', height: 'shape', grows: {}, paper: 'dark' },
      bar: { width: 'fill', height: 'shape', grows: { height: 'bodies' }, paper: 'dark' },
      note: { width: 'line', height: 'shape', grows: { height: 'bodies' }, paper: 'light' },
      badge: { width: 'shape', height: 'shape', grows: { width: 'labels' }, paper: 'dark' },
      generic: { width: 'line', height: 'line', grows: {}, paper: 'light' },
    });
  });
});

describe('readPanelType', () => {
  it('reads a written type', () => {
    expect(readPanelType('card', 'p', true)).toEqual({ type: 'card', faults: [] });
  });

  it('reads a missing type as generic, or faults it where a type is required', () => {
    expect(readPanelType(undefined, 'p', false)).toEqual({ type: 'generic', faults: [] });
    expect(readPanelType(undefined, 'p', true).faults).toEqual([MISSING]);
  });

  it('faults an unknown type whether or not one is required', () => {
    for (const required of [false, true]) {
      expect(readPanelType('Card', 'p', required).faults).toEqual([unknown('Card')]);
      expect(readPanelType('panel', 'p', required).faults).toEqual([unknown('panel')]);
      expect(readPanelType(3, 'p', required).faults).toEqual([unknown('3')]);
    }
  });
});

describe('readPanelSizing', () => {
  it('reads no sizing from nothing and from {}', () => {
    expect(readPanelSizing(undefined, 'p')).toEqual({ faults: [] });
    expect(readPanelSizing({}, 'p')).toEqual({ faults: [] });
  });

  it('reads what is written', () => {
    expect(readPanelSizing({ width: 'fill' }, 'p')).toEqual({ sizing: { width: 'fill' }, faults: [] });
    expect(readPanelSizing({ height: 0.5 }, 'p')).toEqual({ sizing: { height: 0.5 }, faults: [] });
    expect(readPanelSizing({ width: 'hug', match: 'teams' }, 'p')).toEqual({ sizing: { width: 'hug', match: 'teams' }, faults: [] });
    expect(readPanelSizing({ width: 'shape' }, 'p')).toEqual({ sizing: { width: 'shape' }, faults: [] });
  });

  it('faults a sizing that is not an object', () => {
    expect(readPanelSizing('fill', 'p').faults).toEqual(['Panel "p": "sizing" is an object such as { "width": "fill" }.']);
  });

  it('faults an axis that is not a word or a share from 0.1 to 1', () => {
    expect(readPanelSizing({ width: 'wide' }, 'p').faults).toEqual([AXIS_FAULT('width')]);
    expect(readPanelSizing({ width: 0.05 }, 'p').faults).toEqual([AXIS_FAULT('width')]);
    expect(readPanelSizing({ width: 1.2 }, 'p').faults).toEqual([AXIS_FAULT('width')]);
    expect(readPanelSizing({ height: Number.NaN }, 'p').faults).toEqual([AXIS_FAULT('height')]);
  });

  it('faults an unknown field', () => {
    expect(readPanelSizing({ size: 1 }, 'p').faults).toEqual(['Panel "p": "sizing" has no field "size"; its fields are width, height and match.']);
  });

  it('faults an empty or too long match name', () => {
    const fault = 'Panel "p": "sizing.match" is a name of at most 40 characters.';
    expect(readPanelSizing({ match: '' }, 'p').faults).toEqual([fault]);
    expect(readPanelSizing({ match: 'x'.repeat(41) }, 'p').faults).toEqual([fault]);
  });
});

describe('panelPlan', () => {
  it('takes the type row without sizing', () => {
    const plan = panelPlan('card', undefined, units, units);
    expect(plan.width).toEqual({ rule: 'line', grows: false });
    expect(plan.height).toEqual({ rule: 'across', grows: true });
  });

  it('replaces an axis by what sizing writes', () => {
    expect(panelPlan('card', { height: 'shape' }, units, units).height).toEqual({ rule: 'shape', grows: false });
    expect(panelPlan('tile', { width: 'hug' }, units, units).width).toEqual({ rule: 'shape', grows: true });
    expect(panelPlan('generic', { width: 0.6 }, units, units).width).toEqual({ rule: { share: 0.6 }, grows: false });
  });

  it('carries match, the units and the hugged units', () => {
    const plan = panelPlan('badge', { match: 'teams' }, units, { width: 700, height: 200 });
    expect(plan).toMatchObject({ type: 'badge', match: 'teams', units, hugged: { width: 700, height: 200 } });
  });
});

describe('expandPanels with types (TM P8.1)', () => {
  const panel = (content: Record<string, unknown>) => [{ id: 'p', content: { kind: 'panel', width: 400, height: 200, ...content } }];
  const kind = (content: Record<string, unknown>) => (expandPanels(panel(content)).elements[0]?.content as { kind: string }).kind;

  it('takes its default paper from its type', () => {
    expect(kind({ type: 'note' })).toBe('plate');
    expect(kind({ type: 'card' })).toBe('group');
  });

  it('keeps a written paper over its type', () => {
    expect(kind({ type: 'card', paper: 'light' })).toBe('plate');
  });

  it('records the type and the sizing of each panel', () => {
    const out = expandPanels(panel({ type: 'badge', sizing: { width: 'hug' } }));
    expect(out.types.get('p')).toBe('badge');
    expect(out.sizings.get('p')).toEqual({ width: 'hug' });
  });

  it('faults a missing type only where types are required', () => {
    expect(expandPanels(panel({})).faults).toEqual([]);
    expect(expandPanels(panel({}), undefined, true).faults).toEqual([MISSING]);
  });
});
