import { describe, expect, it } from 'vitest';
import { parseStoryboardSpec } from '../storyboard-spec';
import { castSpec, type Cast } from '../verbs/spec-cast';

/** Each string is one key snapshot: its fields, one per line. */
function cast(...snapshots: string[]): Cast {
  const body = snapshots.map((fields) => `### Key snapshot\n${fields.trim().split('\n').map((line) => `- ${line.trim()}`).join('\n')}\n- say: Hi`).join('\n');
  const parsed = parseStoryboardSpec(`# T\n## S\n${body}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return castSpec(parsed.spec);
}

const picture = (result: Cast, index: number) => {
  const found = result.pictures[0]?.[index];
  if (!found) throw new Error(`no picture ${index}`);
  return found;
};
const ids = (mentions: ReadonlyArray<{ id: string }>) => mentions.map((mention) => mention.id);
const content = (result: Cast, id: string) => result.elements.find((element) => element.id === id)?.content;

describe('castSpec: identity', () => {
  it('keeps an opening text as the same element when it becomes the title', () => {
    const result = cast('layout: center\nitems: Week one', 'title: week one\nlayout: column\nitems: Laptop, Buddy');
    expect(picture(result, 1).title).toMatchObject([{ id: 'week-one', item: { label: 'Week one' }, isNew: false, shows: 'whole' }]);
    expect(result.issues).toEqual([]);
  });

  it('makes two elements of one label in two columns, and keeps both', () => {
    const columns = 'layout: columns\ncolumns: Morning, Handover | Night, Handover';
    const result = cast(columns, `title: Shifts\n${columns}`);
    expect(ids(picture(result, 0).items)).toEqual(['morning', 'handover', 'night', 'handover-2']);
    expect(ids(picture(result, 1).items)).toEqual(['morning', 'handover', 'night', 'handover-2']);
    expect(picture(result, 1).units).toEqual([]);
  });

  it('gives a label that comes back its element, or a new one when the look does not fit', () => {
    const away = 'layout: row\nitems: Other (star), Another (star)';
    const same = cast('layout: row\nitems: Search (search), Sort (filter)', away, 'layout: center\nitems: Search\nlook: icon');
    expect(picture(same, 2).items).toMatchObject([{ id: 'search', item: { label: 'Search', icon: 'lucide:search' }, isNew: true, shows: 'icon', form: 'icon', newChildren: [] }]);
    const other = cast('layout: row\nitems: Search (search), Sort (filter)', away, 'layout: row\nitems: Search (search), Sort (filter)\nlook: icon-top');
    expect(ids(picture(other, 2).items)).toEqual(['search-2', 'sort-2']);
    expect(other.issues).toEqual([]);
  });

  it('gives a label that comes back with another icon a new element', () => {
    const result = cast('items: A (star), B (star)', 'items: C (star), D (star)', 'items: A (moon), B (star)');
    expect(ids(picture(result, 2).items)).toEqual(['a-2', 'b']);
  });

  it('takes an item out of its box when it is listed by itself', () => {
    const result = cast('layout: row\nitems: Frontend [Web app, Mobile app], Backend', 'layout: center\nitems: Web app');
    expect(picture(result, 1).items[0]).toMatchObject({ id: 'web-app', isNew: false });
    expect(result.issues).toEqual([]);
  });

  it('never gives an element the id of a part of another', () => {
    const result = cast('items: Search title, Search (search), Search icon');
    expect(ids(picture(result, 0).items)).toEqual(['search-title', 'search-2', 'search-icon']);
  });

  it('brings a box that held items back empty, as a new element', () => {
    const result = cast('items: Frontend [Web app], Backend', 'layout: center\nitems: Pause', 'items: Frontend, Backend\nlook: box');
    expect(ids(picture(result, 2).items)).toEqual(['frontend-2', 'backend']);
  });

  it.each([
    ['one list', ['items: A, B, a'], '1.1: "a" is listed twice; list each element once'],
    ['title and items', ['title: A\nitems: A, B'], '1.1: "A" is in both title and items; list it once'],
    ['main and items', ['layout: ring\nmain: A (star)\nitems: A, B'], '1.1: "A" is in both main and items; list it once'],
    ['an item and its box', ['items: Box [A], Other', 'items: Box, A'], '1.2: "A" is inside "Box", and both are listed; list only the box, or only the item'],
    ['an element moved into a box', ['items: A, B', 'items: Box [A], Other'], '1.2: "A" stands by itself on screen and can\'t move into "Box"; list it next to the box, or inside it from the start'],
    ['another tone', ['items: Pro (star), B', 'items: Pro (star, accent), B'], '1.2: "Pro" had no tone accent in 1.1; an icon and a tone hold for the whole story, so give it the same one everywhere'],
    ['another icon', ['items: Pro (star), B', 'items: Pro (moon), B'], '1.2: "Pro" had icon star in 1.1, not moon; an icon and a tone hold for the whole story, so give it the same one everywhere'],
  ])('refuses %s', (_name, snapshots, issue) => {
    expect(cast(...snapshots).issues).toEqual([issue]);
  });

  it('gives an element the icon a later key snapshot names, when none was needed before', () => {
    const result = cast('layout: center\nitems: Search', 'items: Search (search), Sort (filter)\nlook: icon-label');
    expect(result.issues).toEqual([]);
    expect(content(result, 'search')).toMatchObject({ kind: 'card', icon: 'lucide:search' });
    expect(picture(result, 0).items[0]?.form).toBe('title');
  });
});

describe('castSpec: say lines and the screen', () => {
  it('counts new items and their new children in order, not the title or main', () => {
    const result = cast('title: Plan\nlayout: row\nitems: Now [Food, Clothes], Next [Coats]', 'title: Plan\nlayout: row\nitems: Now [Food, Clothes, Toys, Books], Next');
    expect(picture(result, 0).units).toEqual(['now', 'food', 'clothes', 'next', 'coats']);
    expect(picture(result, 1).units).toEqual(['toys', 'books']);
    expect(picture(cast('layout: ring\nmain: Hub (star)\nitems: A, B'), 0).units).toEqual(['a', 'b']);
  });

  it('keeps the rest on screen only with others: keep', () => {
    const logo = 'layout: grid\nitems: Acme (hexagon)\nat: Acme bottom-right\nlook: icon';
    const kept = cast(logo, 'items: A, B\nothers: keep', 'items: Acme, C');
    expect(picture(kept, 2).items[0]).toMatchObject({ id: 'acme', isNew: false });
    const left = cast(logo, 'items: A, B', 'items: Acme, C');
    expect(picture(left, 2).items[0]).toMatchObject({ id: 'acme', isNew: true });
  });

  it('knows what the zoom patterns leave on screen', () => {
    const open = 'items: A (star), B (star)';
    const zoom = cast(open, 'pattern: zoom-into\nmain: A\nitems: X (star), Y (star)', 'items: A, B, X');
    expect(picture(zoom, 2).units).toEqual(['b']);
    const rail = cast(open, 'pattern: rail-detail\nmain: A\nitems: X (star), Y (star)', 'layout: sidebar\nmain: A\nitems: X, Z (star)');
    expect(picture(rail, 2).units).toEqual(['z']);
    // It shows as its icon already, so nothing has to be asked for.
    expect(picture(rail, 2).main).toMatchObject({ id: 'a', item: { label: 'A', icon: 'lucide:star' }, isNew: false, shows: 'icon' });
    expect(picture(rail, 2).main).not.toHaveProperty('form');
    expect(rail.issues).toEqual([]);
  });

  it('refuses a rail-detail on an icon, and a zoom item that shows in part', () => {
    const rail = cast('items: A (star), B (star)\nlook: icon', 'pattern: rail-detail\nmain: A\nitems: X (star)');
    expect(rail.issues).toEqual(['1.2 (rail-detail): "A" shows only its icon already; use layout sidebar']);
    const part = cast('items: A (star), B (star)', 'pattern: zoom-into\nmain: A\nitems: X (star)\nlook: icon', 'items: A, X (star)\nlook: icon-label');
    expect(part.issues).toEqual(['1.2 (zoom-into): "X" shows only its icon here and more of it in another key snapshot; give it one look in both']);
    const box = cast('items: A (star), B (star)', 'pattern: zoom-into\nmain: A\nitems: X [Y]');
    expect(box.issues).toEqual(['1.2 (zoom-into): "X" can\'t be a box here; show its sub-items as items, or use another layout']);
  });
});

describe('castSpec: content and forms', () => {
  it('draws a text that becomes a container as a group from the start', () => {
    const result = cast('layout: center\nitems: Frontend', 'items: Frontend, Backend\nlook: box', 'items: Frontend [Web app], Backend\nlook: container');
    expect(content(result, 'frontend')).toMatchObject({ kind: 'group', titleId: 'frontend-title', layout: 'column' });
    expect([0, 1, 2].map((index) => picture(result, index).items[0]?.form)).toEqual(['title', 'box', 'container']);
    expect(result.elements.find((element) => element.id === 'web-app')?.parentId).toBe('frontend');
  });

  it('lays more than three children out in a grid', () => {
    expect(content(cast('items: Box [A, B, C, D], Other'), 'box')).toMatchObject({ layout: 'grid' });
  });

  it('shows the label next to the icon when an icon becomes the title', () => {
    const result = cast('layout: grid\nitems: Marketing (megaphone), Sales (handshake)\nlook: icon-bare', 'title: Marketing\nitems: Plan (star), Do (star)');
    expect(content(result, 'marketing')).toMatchObject({ kind: 'card', icon: 'lucide:megaphone', surface: 'none', iconShape: 'plain' });
    expect(picture(result, 0).items[0]?.form).toBe('icon');
    expect(picture(result, 1).title[0]?.form).toBe('whole');
    expect(content(result, 'sales')).toEqual({ kind: 'icon', icon: 'lucide:handshake', shape: 'plain' });
  });

  it('shows cards as their icons around a new hub', () => {
    const result = cast('items: Faces (scan-face), Search (search)', 'layout: ring\nmain: Library (library)\nitems: Faces, Search\nlook: icon');
    expect(content(result, 'faces')).toMatchObject({ kind: 'card', icon: 'lucide:scan-face', title: 'Faces' });
    expect(picture(result, 1).items.map((item) => item.form)).toEqual(['icon', 'icon']);
    expect(content(result, 'library')).toMatchObject({ kind: 'card', variant: 'icon-top', surface: 'none' });
    expect(picture(result, 1).main?.form).toBeUndefined();
  });

  it('gives list text the list style, unless it also stands alone', () => {
    const list = 'layout: column\nitems: Plan first, Then build\nlook: text';
    expect(content(cast(list), 'plan-first')).toEqual({ kind: 'text', text: 'Plan first', style: 'title' });
    expect(content(cast(list, 'layout: center\nitems: Plan first'), 'plan-first')).toEqual({ kind: 'text', text: 'Plan first' });
  });

  it('draws a label without an icon as a card without one, and alone or as the title as text', () => {
    const result = cast('title: Shifts\nitems: Morning, Night', 'layout: center\nitems: The end');
    expect(content(result, 'morning')).toMatchObject({ kind: 'card', title: 'Morning', align: 'center' });
    expect(content(result, 'morning')).not.toHaveProperty('icon');
    expect(content(result, 'shifts')).toEqual({ kind: 'text', text: 'Shifts' });
    expect(content(result, 'the-end')).toEqual({ kind: 'text', text: 'The end' });
  });

  it('shows a new sidebar main as its icon, bare unless another look decides', () => {
    const sidebar = 'layout: sidebar\nmain: Inbox (inbox)\nitems: Sort (filter)';
    expect(content(cast(sidebar), 'inbox')).toEqual({ kind: 'icon', icon: 'lucide:inbox', shape: 'plain' });
    const named = cast(sidebar, 'items: Inbox, Sort\nlook: icon-label');
    expect(content(named, 'inbox')).toMatchObject({ kind: 'card', icon: 'lucide:inbox', title: 'Inbox' });
    expect(picture(named, 0).main?.form).toBe('icon');
    expect(content(cast('layout: sidebar\nmain: Rules\nitems: A'), 'rules')).toEqual({ kind: 'text', text: 'Rules' });
  });

  it.each([
    ['icon-top', { variant: 'icon-top', surface: 'none', iconShape: 'plain' }],
    ['icon-top-circle', { variant: 'icon-top', surface: 'none' }],
    ['icon-top-outline', { variant: 'icon-top', surface: 'none', iconShape: 'outline' }],
  ])('draws look %s', (look, rest) => {
    expect(content(cast(`items: A (star), B (star)\nlook: ${look}`), 'a')).toMatchObject({ kind: 'card', icon: 'lucide:star', title: 'A', ...rest });
  });

  it('asks only for forms that change', () => {
    const result = cast('items: A (star), B (star)\nlook: icon-label', 'title: A\nitems: B, C (star)');
    expect(picture(result, 1).title[0]).not.toHaveProperty('form');
    expect(picture(result, 1).items.every((item) => item.form === undefined)).toBe(true);
  });

  it.each([
    ['two card looks', ['items: Search (search), B (star)', 'items: Search, B\nlook: icon-top'], '1.2: "Search" is icon-label in 1.1 and can\'t become icon-top while it stays on screen; use one look for both'],
    ['an icon-top that becomes a box', ['items: Search (search)\nlook: icon-top', 'items: Search\nlook: box'], '1.2: "Search" is icon-top in 1.1 and can\'t become box while it stays on screen; use one look for both'],
    ['an icon that turns into text', ['items: Search (search)\nlook: icon', 'items: Search\nlook: text'], '1.2: "Search" shows only its icon in 1.1 and can\'t turn straight into its text; show it as icon-label in between'],
    ['two icon backdrops', ['items: Search (search)\nlook: icon', 'items: Search\nlook: icon-bare'], '1.2: "Search" is icon in 1.1 and can\'t become icon-bare while it stays on screen; use one look for both'],
  ])('refuses %s', (_name, snapshots, issue) => {
    expect(cast(...snapshots).issues).toContain(issue);
  });
});

describe('castSpec: card widths', () => {
  it('gives the cards that enter together the width of the longest label', () => {
    const result = cast('layout: column\nitems: Recommended improvements (star), Search (search)', 'layout: column\nitems: Recommended improvements, Search, Sort (filter)');
    const widths = ['recommended-improvements', 'search', 'sort'].map((id) => (content(result, id) as { width?: number } | undefined)?.width);
    expect(widths[0]).toBeGreaterThan(168 + 469);
    expect(widths[0]).toBeLessThanOrEqual(690);
    // A new card in a list is wider than its label asks, so the list does not look lost.
    expect(widths).toEqual([widths[0], widths[0], widths[0]]);
  });

  it('makes a card without a surface as wide as its own label', () => {
    const result = cast('items: HR (star), Marketing (star)\nlook: icon', 'title: HR, Marketing\nitems: A, B');
    const [short, long] = ['hr', 'marketing'].map((id) => (content(result, id) as { width: number }).width);
    expect(short).toBeLessThan(long as number);
    expect(long).toBeLessThan(440);
  });

  it('refuses a label that no card can hold, but not as text', () => {
    const label = 'Automatically recognise it';
    expect(cast(`items: ${label}, B`).issues).toEqual([`1.1: "${label}" is too long for a card; use at most 25 letters, or look text`]);
    expect(cast(`items: ${label} (star), B (star)\nlook: icon-top`).issues[0]).toContain('at most 23 letters');
    expect(cast(`items: ${label}, B\nlook: text`).issues).toEqual([]);
  });
});
