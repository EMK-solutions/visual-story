import { describe, expect, it } from 'vitest';
import { crowdedSnapshots, offFrameConnectors } from '../lint';
import { SPEC_LAYOUTS } from '../layouts/catalogue';
import { resolveWorldStates } from '../nesting';
import { keySnapshotGroups, storylineOutline } from '../outline';
import { SPEC_LAYOUT_NAMES, SPEC_LOOKS } from '../spec-fields';
import { formatStoryboardSpec, parseStoryboardSpec } from '../storyboard-spec';
import type { ElementState, Project, Snapshot } from '../types';
import { compileStoryboardSpec, withLinesPerBeat } from '../verbs/from-spec';
import { BRIEF_NOTES, BRIEF_SPECS } from './brief-specs';

const lines = (count: number): string => ['- say:', ...Array.from({ length: count }, (_, index) => `  - Line ${index + 1}.`)].join('\n');
/** Each string is one key snapshot: its fields, one per line, then the number of its say lines. */
const snapshots = (...each: Array<[fields: string, say: number]>): string =>
  `# T\n## S\n${each.map(([fields, say]) => `### Key snapshot\n${fields.split('\n').map((line) => `- ${line.trim()}`).join('\n')}\n${lines(say)}`).join('\n')}`;

function compile(text: string): Project {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  const result = compileStoryboardSpec(parsed.spec);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  expect(crowdedSnapshots(result.project)).toEqual([]);
  expect(offFrameConnectors(result.project)).toEqual([]);
  const keys = storylineOutline(result.project).scenes.map((scene) => keySnapshotGroups(scene).length);
  expect(keys).toEqual(parsed.spec.scenes.map((scene) => scene.snapshots.length));
  return result.project;
}

const keysOf = (project: Project): Snapshot[] => project.story.snapshots.filter((snapshot) => snapshot.kind !== 'interim');
/** Boxes of what shows in a key snapshot, by element id. */
function shown(project: Project, index: number): Record<string, ElementState> {
  const world = resolveWorldStates(project.story.elements, keysOf(project)[index]?.states ?? {});
  return Object.fromEntries(Object.entries(world).filter(([, box]) => box.opacity > 0.01));
}
const midX = (box: ElementState | undefined): number => (box ? box.x + box.width / 2 : NaN);
const midY = (box: ElementState | undefined): number => (box ? box.y + box.height / 2 : NaN);

describe('what the spec can say', () => {
  it.each(SPEC_LAYOUTS.flatMap((entry) => entry.examples.map((example, index) => ({ name: `${entry.name} ${index + 1}`, ...example }))))('compiles the catalogue example $name: $brief', ({ spec }) => {
    compile(`# T\n## S\n${spec}`);
  });

  it.each(Object.entries(BRIEF_SPECS))('compiles the brief %s as expected, and keeps its text', (_id, text) => {
    compile(text);
    const parsed = parseStoryboardSpec(text);
    expect(parseStoryboardSpec(formatStoryboardSpec(parsed.spec))).toEqual(parsed);
  });

  it.each(BRIEF_NOTES)('compiles $id with its note carried out', ({ id, edits }) => {
    const before = BRIEF_SPECS[id] ?? '';
    const after = edits.reduce((text, [from, to]) => text.replace(from, to), before);
    expect(after).not.toBe(before);
    compile(after);
  });
});

describe('pictures', () => {
  it('opens with a row, one item per line', () => {
    const project = compile(snapshots(['items: A (star), B (star), C (star)', 3]));
    expect(project.story.snapshots).toHaveLength(3);
    expect(project.story.snapshots.map((snapshot) => snapshot.kind)).toEqual(['interim', 'interim', undefined]);
  });

  it('puts two big topics, centred, above a row of four', () => {
    const boxes = shown(compile(snapshots(['layout: grid\nrows: A, B | C, D, E, F\nreveal: together', 1])), 0);
    expect(boxes.a!.width).toBeGreaterThan(boxes.c!.width * 1.3);
    expect((midX(boxes.a) + midX(boxes.b)) / 2).toBeCloseTo(960);
    expect((midX(boxes.c) + midX(boxes.f)) / 2).toBeCloseTo(960);
  });

  it('turns a corner icon into the title, with its name, and leaves nothing behind (c02)', () => {
    const project = compile(
      snapshots(
        ['layout: grid\nitems: Marketing (megaphone), Sales (handshake), Operations (settings), Finance (wallet)\nat: Marketing top-left, Sales bottom-left, Operations top-right, Finance bottom-right\nlook: icon-bare\nsize: large', 4],
        ['title: Marketing\nitems: Public relations (mic), Market research (search), Campaigns (target)', 3],
      ),
    );
    expect(Object.keys(shown(project, 0)).sort()).toEqual(['finance', 'marketing-icon', 'operations', 'sales']);
    expect(Object.keys(shown(project, 1)).filter((id) => !/-(icon|title)$/.test(id)).sort()).toEqual(['campaigns', 'market-research', 'marketing', 'public-relations']);
    expect(midX(shown(project, 1).marketing)).toBeCloseTo(960);
  });

  it('keeps the logo in its corner while a row comes in', () => {
    const project = compile(
      snapshots(
        ['layout: center\nitems: Acme (hexagon)\nlook: icon', 1],
        ['layout: grid\nitems: Acme\nat: Acme bottom-right\nsize: small', 1],
        ['items: Pilot (star), Rollout (rocket)\nothers: keep', 2],
      ),
    );
    const [corner, after] = [shown(project, 1).acme, shown(project, 2)];
    expect(corner!.x + corner!.width).toBeGreaterThan(1800);
    expect(corner!.y + corner!.height).toBeGreaterThan(1000);
    expect(after.acme).toMatchObject({ x: corner!.x, y: corner!.y });
    expect(after.pilot).toBeDefined();
  });

  it('brings twelve boxes and items into four columns, a line each', () => {
    const project = compile(BRIEF_SPECS['kl2-05-columns-four-grades'] ?? '');
    expect(project.story.snapshots).toHaveLength(12);
    const boxes = shown(project, 0);
    expect(new Set(['autumn', 'winter', 'spring', 'summer'].map((id) => Math.round(boxes[id]!.width))).size).toBe(1);
  });

  it('turns words into boxes, then containers that fill', () => {
    const project = compile(
      snapshots(
        ['title: Two halves\nlayout: row\nlook: box\nitems: Frontend, Backend\nreveal: together\nsize: large', 1],
        ['title: Two halves\nlayout: row\nlook: container\nitems: Frontend, Backend', 1],
        ['title: Two halves\nlayout: row\nlook: container\nitems: Frontend [Web app (globe), Mobile app (smartphone)], Backend', 2],
        ['title: Two halves\nlayout: row\nlook: container\nitems: Frontend, Backend [API (server), Database (database)]', 2],
      ),
    );
    // A box has no room yet for what comes later, and grows on the way there.
    expect(shown(project, 2).frontend!.height).toBeGreaterThan(shown(project, 1).frontend!.height);
    expect(shown(project, 2)['web-app']).toBeDefined();
    expect(shown(project, 2).api).toBeUndefined();
    expect(shown(project, 3)['web-app']).toBeDefined();
    expect(shown(project, 3).database).toBeDefined();
  });

  it('gathers cards as icons around a new hub, with lines', () => {
    const project = compile(
      snapshots(
        ['layout: columns\ncolumns: Upload (upload), Tag (tag) | Share (share-2), Archive (archive)', 4],
        ['layout: ring\nmain: Media library (library)\nitems: Upload, Tag, Share, Archive\nlook: icon\nreveal: together', 1],
      ),
    );
    expect(Object.keys(shown(project, 1))).toEqual(expect.arrayContaining(['upload-icon', 'media-library']));
    expect(shown(project, 1).upload).toBeUndefined();
    expect(project.story.elements.filter((element) => element.content.kind === 'connector')).toHaveLength(4);
  });

  it('draws lines in a ring by default, in a sidebar when asked', () => {
    const drawn = (fields: string): number => Object.values(keysOf(compile(snapshots([fields, 1]))).at(-1)?.states ?? {}).filter((state) => (state.draw ?? 0) > 0).length;
    const items = 'main: Hub (star)\nitems: A, B, C\nreveal: together';
    expect(drawn(`layout: ring\n${items}`)).toBe(3);
    expect(drawn(`layout: ring\n${items}\nlines: no`)).toBe(0);
    expect(drawn(`layout: sidebar\n${items}`)).toBe(0);
    expect(drawn(`layout: sidebar\n${items}\nlines: yes`)).toBe(3);
  });

  it('types a text alone in the centre', () => {
    const project = compile(snapshots(['layout: center\nitems: Where is it?\nlook: text\nreveal: typing', 1]));
    expect(shown(project, 0)['where-is-it']?.typing).toBe(true);
  });

  it('accepts a title alone', () => {
    expect(Object.keys(shown(compile(snapshots(['title: Week one', 1])), 0))).toEqual(['week-one']);
  });
});

describe('a zoom between layouts', () => {
  const OPEN: [string, number] = ['title: Features\nitems: Faces (scan-face), Search (search)', 2];

  it('goes into an element and on to the next layout', () => {
    const project = compile(snapshots(OPEN, ['via: zoom into Faces\nitems: Find (star), Group (users)', 2], ['title: Faces\nitems: Find, Group, Name (tag)', 1]));
    expect(Object.keys(shown(project, 2))).toEqual(expect.arrayContaining(['faces-title', 'find', 'group', 'name']));
  });

  it('goes into an element that shows as its icon', () => {
    compile(snapshots(['items: Faces (scan-face), Search (search)\nlook: icon', 2], ['via: zoom into Faces', 1], ['title: Faces\nlayout: column\nitems: Find, Group', 2]));
  });

  it('moves an element to the side and on to a sidebar', () => {
    const project = compile(snapshots(OPEN, ['via: zoom into Faces\nlayout: sidebar\nmain: Faces\nitems: Find (star), Group (users)', 3], ['layout: sidebar\nmain: Faces\nitems: Find, Group, Name (tag)', 1]));
    expect(shown(project, 1)['faces-icon']).toBeDefined();
    expect(shown(project, 2)['faces-icon']).toBeDefined();
  });
});

/** The layouts, one to nine items, with and without a title, in every look: it compiles or says why, and never throws. */
describe('every combination', () => {
  const cases = SPEC_LAYOUT_NAMES.flatMap((layout) => [false, true].flatMap((hasTitle) => SPEC_LOOKS.map((look) => ({ layout, hasTitle, look }))));

  it.each(cases)('$layout, title $hasTitle, look $look', ({ layout, hasTitle, look }) => {
    for (let count = 1; count <= 9; count += 1) {
      const items = Array.from({ length: count }, (_, index) => `Item ${index + 1} (star)`).join(', ');
      const main = layout === 'ring' || layout === 'sidebar' ? '\nmain: Hub (circle)' : '';
      const parsed = parseStoryboardSpec(snapshots([`layout: ${layout}${hasTitle ? '\ntitle: Title' : ''}${main}\nitems: ${items}\nlook: ${look}\nreveal: together`, 1]));
      if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
      const result = compileStoryboardSpec(parsed.spec);
      if (result.ok) expect(crowdedSnapshots(result.project)).toEqual([]);
      else for (const issue of result.issues) expect(issue).toMatch(/^1\.1 /);
    }
  });
});

describe('withLinesPerBeat', () => {
  const read = (text: string) => parseStoryboardSpec(text).spec;
  const ROOMS: [string, number] = ['items: Arrival (star), Beds (bed)', 2];

  it('returns the same object when nothing is to join', () => {
    const single = read(snapshots(['items: Arrival (star)', 1], ['via: zoom into Arrival\nlayout: center\nitems: Arrival', 1]));
    expect(withLinesPerBeat(single)).toBe(single);
    const several = read(snapshots(ROOMS, ['via: zoom into Beds\nitems: Ward (heart)', 2], ['via: move on\ntitle: Costs\nitems: Rent (house)', 2]));
    expect(withLinesPerBeat(several)).toBe(several);
  });

  it('joins with a line break what the compiler joins with a space', () => {
    const spec = read(snapshots(ROOMS, ['via: zoom into Beds\nlayout: center\nitems: Beds', 2], ['via: move on\nitems: Rent (house), Staff (users)', 3]));
    expect(withLinesPerBeat(spec).scenes[0]?.snapshots.map(({ say }) => say)).toEqual([['Line 1.', 'Line 2.'], ['Line 1.\nLine 2.'], ['Line 1.\nLine 2.', 'Line 3.']]);
  });
});
