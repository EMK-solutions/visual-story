import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpecLayoutEntry } from '../layouts/types';
import { parseStoryboardSpec, type SpecKeySnapshot, type SpecLayout, type StoryboardSpec } from '../storyboard-spec';
import { toDraft } from '../spec-draft';
import type { SpecFeature } from '../verbs/features/types';
import type { PlaceBody, PlaceStep } from '../verbs/place-types';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { checkSpecDraft } from '../verbs/generate-spec';
import { keptIssues } from '../verbs/revise-spec';
import { castSpec, type Cast, type CastPicture } from '../verbs/spec-cast';
import { checkPictures } from '../verbs/spec-check';
import { pictureChanges } from '../verbs/spec-compare';
import type { SpecialContent } from '../verbs/spec-special';
import type { SpotlightBefore } from '../verbs/spotlight';

/**
 * The places where a new layout, feature or kind of element plugs in, each with the
 * smallest example that uses it. The real ones are replaced here, so these tests hold
 * whatever is built: no feature unless a test adds one, and no word is "arriving".
 */

const hooks = vi.hoisted(() => {
  const special = (kind: SpecialContent['kind']): SpecialContent => ({ kind, name: `a ${kind}`, handles: () => false, conflicts: () => false, fit: () => ({}), elements: () => [], drawnAs: () => kind });
  return {
    features: [] as SpecFeature[],
    entries: {} as Partial<Record<SpecLayout, Partial<SpecLayoutEntry>>>,
    special,
    stat: special('stat'),
    stop: special('stop'),
    list: special('list'),
    spotlight: undefined as ((snapshot: SpecKeySnapshot, before: SpotlightBefore) => SpecKeySnapshot | undefined) | undefined,
  };
});

vi.mock('../verbs/features', () => ({ FEATURES: hooks.features }));
vi.mock('../verbs/spec-stat', () => ({ STAT: hooks.stat }));
vi.mock('../verbs/spec-stop', () => ({ STOP: hooks.stop }));
vi.mock('../verbs/spec-list', () => ({ LIST: hooks.list }));
vi.mock('../verbs/spotlight', async (original) => ({ ...(await original<typeof import('../verbs/spotlight')>()), spotlightOf: (snapshot: SpecKeySnapshot, before: SpotlightBefore) => hooks.spotlight?.(snapshot, before) }));
vi.mock('../verbs/spec-divider', async (original) => ({ ...(await original<typeof import('../verbs/spec-divider')>()), dividerElements: ({ pictures }: Cast) => (pictures.flat().some(({ snapshot }) => snapshot.layout === 'compare') ? [{ id: 'compare-divider', content: { kind: 'shape', shape: 'line' } }] : []) }));
vi.mock('../layouts/catalogue', async (original) => {
  const real = await original<typeof import('../layouts/catalogue')>();
  return {
    ...real,
    layoutEntry: (snapshot: SpecKeySnapshot) => {
      const entry = real.layoutEntry(snapshot);
      return entry && { ...entry, arrivesIn: undefined, ...hooks.entries[entry.name] };
    },
  };
});

beforeEach(() => {
  hooks.features.length = 0;
  hooks.entries = {};
  hooks.spotlight = undefined;
  for (const kind of ['stat', 'stop', 'list'] as const) {
    for (const key of Object.keys(hooks[kind])) delete (hooks[kind] as unknown as Record<string, unknown>)[key];
    Object.assign(hooks[kind], hooks.special(kind));
  }
});

/** Each string is one key snapshot: its fields, one per line. Without `say` it has one line. */
function specOf(...snapshots: string[]): StoryboardSpec {
  const field = (line: string): string => (/^\s*say:/.test(line) ? ['- say:', ...line.trim().slice(4).split('/').map((each) => `  - ${each.trim()}`)].join('\n') : `- ${line.trim()}`);
  const body = snapshots.map((fields, index) => `### Key snapshot: k${index + 1}\n${fields.trim().split('\n').map(field).join('\n')}${/^\s*say:/m.test(fields) ? '' : '\n- say: Hi'}`);
  const parsed = parseStoryboardSpec(`# T\n## S\n${body.join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

const cast = (...snapshots: string[]): CastPicture[] => castSpec(specOf(...snapshots)).pictures.flat();
const checked = (...snapshots: string[]): string[] => checkPictures(castSpec(specOf(...snapshots)).pictures);
const labels = (mentions: ReadonlyArray<{ item: { label: string } }>): string[] => mentions.map(({ item }) => item.label);
/** The `place` steps of the script. The engine may not know all their fields yet. */
function placesOf(...snapshots: string[]): PlaceStep[] {
  const { script, issues } = compileStoryboardSpec(specOf(...snapshots));
  if (!script) throw new Error(issues.join('\n'));
  return script.scenes.flatMap(({ steps }) => steps.flatMap((step) => (step.verb === 'place' ? [step] : [])));
}
const bodyOf = (...snapshots: string[]): PlaceBody => placesOf(...snapshots).at(-1)?.picture.body as PlaceBody;

describe('the hooks of a layout entry', () => {
  it('tells what its check finds, after the general rules', () => {
    hooks.entries = { row: { check: ({ items }) => (items.length < 3 ? [`a row of ${items.length}; use three`] : []) } };
    expect(compileStoryboardSpec(specOf('layout: row\nitems: A, B\ndirection: down\nsay: A. / B.')).issues).toEqual([expect.stringContaining('"direction" does nothing in layout row'), '1.1 (row): a row of 2; use three']);
    expect(checked('layout: row\nitems: A, B, C\nsay: A. / B. / C.')).toEqual([]);
  });

  it('counts widths by its tracks', () => {
    hooks.entries = { row: { tracks: () => ({ columns: { word: 'share', count: 2 } }) } };
    expect(checked('layout: row\nitems: A, B, C\nwidths: 30%, 30%, 40%\nreveal: together')).toEqual(['1.1 (row): widths has 3 values for 2 shares; give one per share']);
  });

  it('has the name of its main, and its items as lines of a list', () => {
    hooks.entries = { tree: { mainWord: 'the element at the top', isList: true } };
    expect(checked('layout: tree\nitems: A, B\nsay: A. / B.')).toEqual(['1.1 (tree): layout tree needs main: the element at the top']);
    expect(cast('layout: tree\nmain: M\nitems: A, B\nlook: text')[0]?.items.map(({ isListLine }) => isListLine)).toEqual([false, false]);
    expect(castSpec(specOf('layout: tree\nmain: M\nitems: A, B\nlook: text')).elements.find(({ id }) => id === 'a')?.content).toMatchObject({ style: 'title' });
  });
});

describe('the hooks of a feature', () => {
  const USED: Pick<SpecFeature, 'name' | 'isUsed'> = { name: 'size: small', isUsed: ({ size }) => size === 'small' };

  it('tells its issues about every key snapshot, next to the picture before it', () => {
    hooks.features.push({ ...USED, issues: ({ label }, before) => [`${label} after ${before?.label ?? 'nothing'}`] });
    const second = 'layout: row\nitems: C, D\nsay: C. / D.';
    expect(checked('layout: center\nitems: A', second, 'via: zoom into C', 'via: back\nitems: C, D, E')).toEqual(['1.1 (center): 1.1 after nothing', '1.2 (row): 1.2 after 1.1', '1.3 (center): 1.3 after 1.2', '1.4 (row): 1.4 after 1.2']);
  });

  it('tidies a draft where it is used, and never a revision', () => {
    const seen: string[] = [];
    hooks.features.push({
      ...USED,
      tidy: ({ heights: _heights, ...snapshot }, { label, items }) => {
        seen.push(`${label} ${items.length}`);
        return snapshot;
      },
    });
    const reply = JSON.stringify(toDraft(specOf('layout: row\nitems: A, B\nsay: A. / B.\nheights: 40%, 60%\nsize: small', 'layout: row\nitems: C, D\nsay: C. / D.')));
    const draft = checkSpecDraft(reply);
    expect(draft).toMatchObject({ ok: true, issues: [] });
    expect(draft.text).not.toContain('heights');
    expect(seen).toEqual(['1.1 2']);
    expect(checkSpecDraft(reply, undefined, 'revision').issues).toEqual([expect.stringContaining('1.1 (row): "heights" does nothing in layout row')]);
    expect(seen).toHaveLength(1);
  });

  it('makes a picture another one by its facts, so an approval of it does not hold', () => {
    const [before, after] = ['layout: row\nitems: A, B\nreveal: together', 'layout: row\nitems: A, B\nreveal: together\nothers: keep'].map((fields) => specOf(fields)) as [StoryboardSpec, StoryboardSpec];
    const changes = (): string[] => pictureChanges(...([before, after].map((spec) => castSpec(spec).pictures[0]?.[0]) as [CastPicture, CastPicture]));
    const options = { notes: [], approved: [{ scene: 1, snapshot: 1 }] };
    expect(changes()).toEqual([]);
    expect(keptIssues(before, after, options)).toEqual([]);
    // A fact that only one side has counts too.
    hooks.features.push({ ...USED, facts: ({ snapshot }) => (snapshot.others === 'keep' ? { 'the frame': true } : {}) });
    expect(changes()).toEqual(['the frame']);
    expect(keptIssues(before, after, options)).toContainEqual(expect.stringContaining('is approved; return it exactly as it was (it changed: others)'));
  });
});

describe('special content', () => {
  const stat = (extra: Partial<SpecialContent> = {}): void => {
    Object.assign(hooks.stat, {
      handles: (uses) => uses.some(({ look }) => look === 'stat'),
      conflicts: (uses) => uses.some(({ look }) => look !== 'stat'),
      elements: ({ id, item, fit }) => [{ id, content: { kind: 'stat', value: 37, label: item.caption ?? '', ...fit } }],
      parts: ['dot'],
      ...extra,
    } satisfies Partial<SpecialContent>);
  };
  const NUMBERS = 'layout: row\nlook: stat\nitems: 37 — teams, 12 — cities\nreveal: together';

  it('draws the elements it handles, and the step counts them up', () => {
    stat({ drawnAs: () => 'number' });
    const { elements, pictures } = castSpec(specOf(NUMBERS));
    expect(elements).toEqual([{ id: '37', content: { kind: 'stat', value: 37, label: 'teams' } }, { id: '12', content: { kind: 'stat', value: 37, label: 'cities' } }]);
    expect(pictures[0]?.[0]?.items[0]).toMatchObject({ look: 'stat', drawn: 'number', shows: 'whole', caption: 'teams' });
    expect(placesOf(NUMBERS)[0]?.counting).toBe(true);
    expect(placesOf('layout: row\nitems: A, B\nreveal: together')[0]).not.toHaveProperty('counting');
  });

  it('fits each picture by itself, with the cell it has there', () => {
    const asked: Array<[number | undefined, number, number | undefined]> = [];
    stat({
      fit: ({ spots }, cell) => {
        asked.push([spots[0]?.picture, spots.length, cell && Math.round(cell.width)]);
        return { width: Math.round(cell?.width ?? 0) };
      },
    });
    const { pictures, elements } = castSpec(specOf(NUMBERS, 'layout: row\nlook: stat\nitems: 37, 12, 5\nreveal: together'));
    expect(asked.filter(([, count]) => count > 0)).toEqual([[0, 1, 844], [1, 1, 549], [0, 1, 844], [1, 1, 549], [1, 1, 549]]);
    // The first picture keeps its shape, whatever comes later.
    expect(elements[0]?.content).toMatchObject({ width: 844 });
    expect(pictures[0]?.map(({ shapes }) => shapes)).toEqual([{}, { '37': { width: 549 }, '12': { width: 549 } }]);
  });

  it('is what a message calls it when an element on screen can not become one', () => {
    stat();
    expect(castSpec(specOf('layout: row\nitems: 37, 12', NUMBERS)).issues[0]).toBe(`1.2: "37" is icon-label in 1.1 and can't become a stat while it stays on screen; use one look for both`);
  });

  it('can be asked for by the layout, for its body items alone', () => {
    Object.assign(hooks.stop, { handles: (uses) => uses.some(({ layout }) => layout === 'timeline') } satisfies Partial<SpecialContent>);
    const [picture] = cast('layout: timeline\ntitle: Plan\nitems: Q1 [Hire], Q2');
    expect(picture?.items.map(({ drawn, holdsDrawn }) => [drawn, holdsDrawn])).toEqual([['stop', ['card icon-left circle']], ['stop', []]]);
    expect(picture?.title[0]?.drawn).toBe('text');
  });

  it('keeps the ids of its parts free', () => {
    stat();
    expect(castSpec(specOf('layout: row\nlook: stat\nitems: 37, 37 dot')).elements.map(({ id }) => id)).toEqual(['37', '37-dot-2']);
    // Without a caption there is no caption part, and ids stay what they were.
    expect(cast('layout: row\nitems: Search, Search caption')[0]?.items.map(({ id }) => id)).toEqual(['search', 'search-caption']);
    expect(cast('layout: row\nitems: Search — fast, Search caption')[0]?.items.map(({ id }) => id)).toEqual(['search', 'search-caption-2']);
  });

  it('gives a label in a list its points once they can be drawn, and a box until then', () => {
    const points = 'layout: column\nlook: text\nitems: Findings [Slow, Unclear], Next';
    expect(cast(points)[0]?.items[0]).toMatchObject({ look: 'container', holdsDrawn: ['card icon-left circle', 'card icon-left circle'] });
    Object.assign(hooks.list, { handles: (uses) => uses.some(({ look }) => look === 'list'), formOf: () => 'container' } satisfies Partial<SpecialContent>);
    const [first, second] = cast(points, 'layout: column\nlook: text\nitems: Findings, Later');
    expect(first?.items[0]).toMatchObject({ look: 'list', shows: 'container', holds: ['Slow', 'Unclear'], holdsDrawn: ['text', 'text'] });
    expect(second?.items[0]).toMatchObject({ look: 'list', isNew: false, holds: ['Slow', 'Unclear'] });
    expect(cast('layout: row\nlook: text\nitems: Findings [Slow], Next')[0]?.items[0]?.look).toBe('container');
  });
});

describe('what the cast knows of the new words', () => {
  it('lists the inputs, the middle and the outputs of sides in order', () => {
    const fields = 'layout: sides\nmain: Engine (cpu)\ncolumns: Orders, Stock | Invoices, Reports\nlook: text\nlines: no';
    const [picture] = cast(fields) as [CastPicture];
    expect(labels(picture.items)).toEqual(['Orders', 'Stock', 'Engine', 'Invoices', 'Reports']);
    expect(picture.main).toBeUndefined();
    expect(picture.items.map(({ look, isMain }) => [look, isMain])).toEqual([['text', undefined], ['text', undefined], ['icon-label', true], ['text', undefined], ['text', undefined]]);
    const count = (lines: number): string[] => checked(`${fields}\nsay: ${Array.from({ length: lines }, (_, index) => `Line ${index}.`).join(' / ')}`);
    expect([count(5), count(4)]).toEqual([[], []]);
    expect(count(3)).toEqual([expect.stringContaining('3 say lines for 5 new items')]);
    expect(bodyOf(`${fields}\nsay: 1. / 2. / 3. / 4. / 5.`)).toEqual({ layout: 'sides', main: 'engine', columns: [['orders', 'stock'], ['invoices', 'reports']], connect: false, size: 'normal' });
  });

  it('gives a header no line, and keeps the element a title was', () => {
    const second = 'layout: columns\nheaders: Now, Next\ncolumns: A, B | C\nsay: A. / B. / C.';
    const [, picture] = cast('title: Now', second) as [CastPicture, CastPicture];
    expect(picture.headers.map(({ id, isNew, look }) => [id, isNew, look])).toEqual([['now', false, 'text'], ['next', true, 'text']]);
    expect(picture.unitLabels).toEqual(['A', 'B', 'C']);
    expect(checked('title: Now', second)).toEqual([]);
    expect(bodyOf('title: Now', second)).toMatchObject({ headers: ['now', 'next'], columns: [['a', 'b'], ['c']] });
    expect(castSpec(specOf('layout: columns\nheaders: A, Next\ncolumns: A | B')).issues).toEqual(['1.1: "A" is in both headers and items; list it once']);
    expect(pictureChanges(...(cast(second, second.replace('Next', 'Later')) as [CastPicture, CastPicture]))).toContain('headers');
  });

  it('gives an item the caption, status and number it has by each picture', () => {
    const names = 'layout: column\nitems: Ann, Ben\nreveal: together';
    const pictures = cast(names, 'layout: column\nitems: Ann — lead, Ben (done)\nnumbers: yes', 'layout: column\nitems: Ben, Ann');
    const marks = pictures.map(({ items }) => items.map(({ item, caption, isCaptionNew, status, number }) => [item.label, caption, isCaptionNew, status, number]));
    expect(marks).toEqual([
      [['Ann', undefined, undefined, undefined, undefined], ['Ben', undefined, undefined, undefined, undefined]],
      [['Ann', 'lead', true, undefined, 1], ['Ben', undefined, undefined, 'done', 2]],
      [['Ben', undefined, undefined, 'done', 2], ['Ann', 'lead', undefined, undefined, 1]],
    ]);
    // A caption that comes later is no change of the picture before it, and one that comes is.
    expect(pictureChanges(cast(names)[0] as CastPicture, pictures[0] as CastPicture)).toEqual([]);
    expect(pictureChanges(...(cast('items: Ann, Ben', 'items: Ann — lead, Ben') as [CastPicture, CastPicture]))).toContain('items');
    expect(checked(names, 'layout: column\nitems: Ann — lead, Ben')).not.toContainEqual(expect.stringContaining('same picture'));
  });

  it('keeps a caption for a label that comes back, and takes another element for another caption', () => {
    const away = 'layout: row\nitems: X, Y';
    const [, , back, other] = cast('layout: row\nitems: Ann — lead, Ben', away, 'layout: row\nitems: Ann, X', 'layout: row\nitems: X, Ben — cook');
    expect(back?.items[0]).toMatchObject({ id: 'ann', caption: 'lead' });
    expect(other?.items[1]).toMatchObject({ id: 'ben-2', caption: 'cook' });
    // Two of one label in one picture are two elements, each with its own.
    expect(cast('layout: columns\ncolumns: Shift — day | Shift')[0]?.items.map(({ caption }) => caption)).toEqual(['day', undefined]);
  });

  it('shows the picture before it when the spotlight says so, with the rest dim', () => {
    const first = 'title: Plans\nlayout: row\nitems: Basic, Pro [Chat], Team\nreveal: together';
    hooks.spotlight = (snapshot, { snapshot: before, isOnScreen }) => (snapshot.others === 'dim' && before && snapshot.items.every(({ label }) => isOnScreen(label)) ? { ...before, others: 'dim', say: snapshot.say } : undefined);
    const [, lit, next] = cast(first, 'items: pro\nothers: dim', 'items: Team\nothers: dim') as [CastPicture, CastPicture, CastPicture];
    expect(labels(lit.items)).toEqual(['Basic', 'Pro', 'Team']);
    expect([lit.dimmed, next.dimmed]).toEqual([['basic', 'team'], ['basic', 'pro']]);
    expect(labels(lit.written?.items.map((item) => ({ item })) ?? [])).toEqual(['pro']);
    expect(checked(first, 'items: pro\nothers: dim', 'items: Team\nothers: dim')).toEqual([]);
    expect(pictureChanges(lit, next)).toEqual(['what is dim']);
    expect(placesOf(first, 'items: pro\nothers: dim').at(-1)).toMatchObject({ others: 'dim', picture: { dimmed: ['basic', 'team'] }, lines: ['Hi'] });
    expect(checked(first, 'items: pro\nothers: dim', 'items: Pro\nothers: dim')).toEqual([expect.stringContaining('this is the same picture as 1.2')]);
  });

  it('keeps on screen what others: dim does not list, but not through a camera move', () => {
    const first = 'layout: row\nitems: A, B';
    const [, picture] = cast(first, 'layout: center\nitems: C\nothers: dim');
    expect(picture?.rest.map(({ label }) => label)).toEqual(['A', 'B']);
    expect(checked(first, 'via: zoom into A\nitems: C\nothers: dim')).toContainEqual('1.2 (center): others: dim does not work with a camera move; list what should come along');
    expect(checked(first, 'via: zoom into A', 'via: back\nothers: dim')).toContainEqual(expect.stringContaining('"others" does nothing in a back without items'));
  });

  it('writes the fields of the place step: direction, lines of any layout that reads them, the divider of compare', () => {
    expect(bodyOf('layout: sequence\nitems: A, B\ndirection: down\nlines: no\nsay: A. / B.')).toMatchObject({ layout: 'sequence', direction: 'down', connect: false });
    expect(bodyOf('layout: center\nitems: A\ndirection: across\nlines: no')).toEqual({ layout: 'center', items: ['a'], size: 'hero' });
    const compare = 'layout: compare\nheaders: Old, New\ncolumns: A | B\nsay: A. / B.';
    expect(bodyOf(compare)).toMatchObject({ columns: [['a'], ['b']], headers: ['old', 'new'], divider: 'compare-divider' });
    expect(compileStoryboardSpec(specOf(compare)).script?.elements.at(-1)?.id).toBe('compare-divider');
  });

  it('refuses what the spec text cannot hold in a caption or a header', () => {
    const draft = toDraft(specOf('layout: columns\ncolumns: A | B\nsay: A. / B.'));
    const snapshot = draft.scenes[0]?.snapshots[0];
    if (!snapshot) throw new Error('no key snapshot');
    const marked = { ...snapshot, columns: [[{ label: 'A', caption: 'one\ntwo' }], [{ label: 'B', caption: 'the "new"' }]], headers: [{ label: 'Old\nway' }, { label: 'New' }] };
    expect(checkSpecDraft(JSON.stringify({ ...draft, scenes: [{ title: 'S', snapshots: [marked] }] })).issues).toEqual([
      expect.stringContaining('1.1: "Old way" has a line break'),
      '1.1: the caption "one two" has a line break; write it as one line',
      '1.1: the caption the "new" has a double quote; leave it out',
    ]);
  });

  it('reads a draft with any of the words, built or not', () => {
    const fields = ['sequence', 'timeline', 'tree', 'compare', 'sides', 'cycle'].flatMap((layout) => [`layout: ${layout}\nmain: M (star)\nitems: A, B, C`, `layout: ${layout}\nmain: M\ncolumns: A [X], B | C\nheaders: N, O\nnumbers: yes\nbigger: A`]);
    for (const each of [...fields, 'layout: columns\ncolumns: A, B | C\nheaders: N, O', 'layout: grid\nrows: A, B | C, D\nheaders: N, O', 'items: 1, 2\nlook: stat', 'title: T (done) — now\nitems: A (blocked) — x [B — y]']) {
      expect(() => checkSpecDraft(JSON.stringify(toDraft(specOf(each, 'via: zoom into A', 'via: back\nitems: A, Z\nothers: dim'))))).not.toThrow();
    }
  });
});
