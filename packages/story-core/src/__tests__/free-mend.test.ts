import { describe, expect, it } from 'vitest';
import { mendAnswer } from '../free/mend';

const areasOf = (areas: unknown): unknown => (mendAnswer({ snapshots: [{ id: 'p1', areas }] }) as { snapshots: { areas: unknown }[] }).snapshots[0]?.areas;
const contentOf = (content: unknown): unknown => (mendAnswer({ elements: [{ id: 'e', content }] }) as { elements: { content: unknown }[] }).elements[0]?.content;
const fillOf = (fill: string): unknown => (contentOf({ kind: 'drawing', parts: [{ tag: 'rect', attrs: { fill } }] }) as { parts: { attrs: { fill: string } }[] }).parts[0]?.attrs.fill;

describe('mendAnswer', () => {
  it.each([
    ['1 fr', '1fr'],
    [2, '2fr'],
    ['3', '3fr'],
    ['.5fr', '0.5fr'],
    ['minmax(0, 1fr)', '1fr'],
    ['min-content', 'auto'],
    ['25%', '25%'],
  ])('writes the track %s as %s', (written, track) => {
    expect(areasOf({ template: 'rows', rows: [written, 'auto'] })).toEqual({ template: 'rows', rows: [track, 'auto'] });
  });

  it('leaves a track that has more than one meaning to the checks', () => {
    expect(areasOf({ template: 'rows', rows: ['200px', 240, 'big'] })).toEqual({ template: 'rows', rows: ['200px', 240, 'big'] });
  });

  it('reads one string of tracks as a list, also in a split area', () => {
    expect(areasOf({ template: 'main', split: { main: { template: ['a', 'b'], rows: 'auto minmax(0, 1fr)' } } })).toEqual({
      template: 'main',
      split: { main: { template: ['a', 'b'], rows: ['auto', '1fr'] } },
    });
  });

  it.each([
    ['primary', 'tone:primary'],
    ['white', '#ffffff'],
    ['transparent', 'none'],
    ['rgb(255, 0, 16)', '#ff0010'],
    ['rgba(0,0,0,0.5)', '#00000080'],
    ['tone:accent', 'tone:accent'],
    ['url(#sky)', 'url(#sky)'],
    ['{{color}}', '{{color}}'],
    ['salmon', 'salmon'],
  ])('writes the colour %s as %s', (written, colour) => {
    expect(fillOf(written)).toBe(colour);
  });

  it('writes attributes as the engine does, deep in groups and in the parts of a panel', () => {
    const drawing = { kind: 'drawing', parts: [{ tag: 'g', children: [{ tag: 'path', attrs: { 'stroke-width': 4, stroke: 'accent' } }] }], gradients: [{ id: 'g', stops: [{ offset: 0, color: 'light' }] }] };
    const panel = contentOf({ kind: 'panel', children: [{ id: 'pic', content: drawing }] });
    expect(panel).toEqual({
      kind: 'panel',
      children: [{ id: 'pic', content: { kind: 'drawing', parts: [{ tag: 'g', children: [{ tag: 'path', attrs: { strokeWidth: 4, stroke: 'tone:accent' } }] }], gradients: [{ id: 'g', stops: [{ offset: 0, color: 'tone:light' }] }] } }],
    });
  });

  it('asks for the name of every icon: of an element, a template and what a copy fills in', () => {
    const iconName = (icon: string): string => (icon === 'lucide:filter' ? 'lucide:funnel' : icon);
    const answer = {
      templates: { step: { content: { kind: 'panel', children: [{ id: 'i', content: { kind: 'icon', icon: '{{icon}}' } }] } } },
      elements: [{ id: 'a', content: { kind: 'icon', icon: 'lucide:filter' } }, { id: 'b', use: 'step', with: { icon: 'lucide:filter' } }],
    };
    expect(mendAnswer(answer, { iconName })).toEqual({ ...answer, elements: [{ id: 'a', content: { kind: 'icon', icon: 'lucide:funnel' } }, { id: 'b', use: 'step', with: { icon: 'lucide:funnel' } }] });
  });

  it('gives a whole box of a free picture its opacity, and nothing else', () => {
    const box = { x: 0, y: 0, width: 10, height: 10 };
    const pictures = [{ id: 'free', states: { a: box, b: { ...box, opacity: 0 }, c: { value: 3 } } }, { id: 'grid', areas: { template: 'main' }, states: { a: box } }];
    expect(mendAnswer({ snapshots: pictures })).toEqual({ snapshots: [{ id: 'free', states: { a: { ...box, opacity: 1 }, b: { ...box, opacity: 0 }, c: { value: 3 } } }, pictures[1]] });
  });

  it('makes stops of the names in "via"', () => {
    expect(mendAnswer({ transitions: [{ id: 't', via: ['half', { snapshotId: 'late', durationSeconds: 1 }] }] })).toEqual({
      transitions: [{ id: 't', via: [{ snapshotId: 'half', durationSeconds: 0.6 }, { snapshotId: 'late', durationSeconds: 1 }] }],
    });
  });

  it('gives anything else back as it is and never changes what it was given', () => {
    const answer = { title: 'T', elements: 'none', snapshots: [{ id: 'p', areas: { rows: [1] } }] };
    const before: unknown = JSON.parse(JSON.stringify(answer));
    mendAnswer(answer);
    expect(answer).toEqual(before);
    expect(mendAnswer(null)).toBeNull();
    expect(mendAnswer({ title: 'T', elements: 'none' })).toEqual({ title: 'T', elements: 'none' });
  });
});
