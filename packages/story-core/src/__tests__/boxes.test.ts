import { describe, expect, it } from 'vitest';
import { APP_BOXES_SPEC, APP_CONTAINERS_SPEC } from '../fixtures/specs';
import { resolveWorldStates } from '../nesting';
import { parseStoryboardSpec } from '../storyboard-spec';
import type { ElementState, Project, Snapshot } from '../types';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { compileScript } from '../verbs/script';

function compiled(text: string): Project {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  const result = compileStoryboardSpec(parsed.spec);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.project;
}

const keys = (project: Project) => project.story.snapshots.filter((snapshot) => snapshot.kind !== 'interim');
const world = (project: Project, snapshot: Snapshot) => resolveWorldStates(project.story.elements, snapshot.states);
const shown = (box: ElementState | undefined) => box != null && box.opacity > 0.01;

function inside(child: ElementState, parent: ElementState): boolean {
  const slack = 0.5;
  return child.x >= parent.x - slack && child.y >= parent.y - slack
    && child.x + child.width <= parent.x + parent.width + slack && child.y + child.height <= parent.y + parent.height + slack;
}

describe('boxes-side-by-side (example 3)', () => {
  const project = compiled(APP_BOXES_SPEC);
  const [question, frontend, parts, backend, zoomed] = keys(project).map((snapshot) => world(project, snapshot));

  it('compiles to five key snapshots', () => {
    expect(keys(project)).toHaveLength(5);
  });

  it('moves the question to the top and opens a box with only its title below it', () => {
    expect(question!['how-is-our-app-built']!.y).toBeGreaterThan(300);
    const header = frontend!['how-is-our-app-built']!;
    expect(header.y).toBeLessThan(120);
    expect(frontend!.frontend!.y).toBeGreaterThan(header.y + header.height);
    expect(shown(frontend!['frontend-title'])).toBe(true);
    expect(shown(frontend!['web-app'])).toBe(false);
  });

  it('grows the box as its children arrive, keeping its top', () => {
    expect(parts!.frontend!.height).toBeGreaterThan(frontend!.frontend!.height);
    expect(parts!.frontend!.y).toBeCloseTo(frontend!.frontend!.y);
    for (const id of ['frontend-title', 'web-app', 'mobile-app']) expect(inside(parts![id]!, parts!.frontend!)).toBe(true);
  });

  it('puts the second box beside the first, the row centred in the view', () => {
    const left = backend!.frontend!;
    const right = backend!.backend!;
    expect(right.x).toBeGreaterThan(left.x + left.width);
    expect(right.y).toBeCloseTo(left.y);
    const middle = (left.x + right.x + right.width) / 2;
    expect(middle).toBeCloseTo(960, -1);
    for (const id of ['api', 'database', 'jobs']) expect(inside(backend![id]!, right)).toBe(true);
  });

  it('zooms into a box without pulling the camera back, and the rest fades', () => {
    const last = keys(project).at(-1)!;
    expect(last.camera!.width).toBeLessThan(1920);
    expect(shown(zoomed!.frontend)).toBe(false);
    expect(inside(zoomed!.jobs!, zoomed!.backend!)).toBe(true);
  });
});

describe('text-boxes and text-to-containers (example 4)', () => {
  const project = compiled(APP_CONTAINERS_SPEC);
  const [, words, containers, frontendParts, backendParts] = keys(project).map((snapshot) => world(project, snapshot));

  it('shows the words as large boxes, centred in the free space', () => {
    const frontend = words!.frontend!;
    expect(frontend.width).toBeGreaterThan(416);
    const header = words!['every-app-has-two-halves']!;
    const below = (header.y + header.height + 1080) / 2;
    expect(frontend.y + frontend.height / 2).toBeGreaterThan(below - 120);
  });

  it('turns the words into containers with room for every child, title at the top', () => {
    const box = containers!.frontend!;
    expect(box.height).toBeGreaterThan(words!.frontend!.height * 2);
    expect(containers!['frontend-title']!.y - box.y).toBeLessThan(box.height * 0.15);
    expect(shown(containers!['web-app'])).toBe(false);
  });

  it('fills each container in place: the boxes keep their size', () => {
    expect(frontendParts!.frontend).toMatchObject({ width: containers!.frontend!.width, height: containers!.frontend!.height });
    expect(shown(frontendParts!['mobile-app'])).toBe(true);
    expect(shown(frontendParts!.api)).toBe(false);
    expect(backendParts!.backend!.height).toBeCloseTo(containers!.backend!.height);
    expect(inside(backendParts!.database!, backendParts!.backend!)).toBe(true);
  });
});

describe('boxes verb', () => {
  const group = (id: string, count: number) => [
    { id, content: { kind: 'group', titleId: `${id}-title`, layout: 'column' } },
    { id: `${id}-title`, parentId: id, content: { kind: 'text', text: id } },
    ...Array.from({ length: count }, (_, index) => ({ id: `${id}-${index}`, parentId: id, content: { kind: 'icon-label', icon: 'lucide:circle', label: `${id} ${index}` } })),
  ];
  const script = (steps: unknown[]) => ({
    id: 'b',
    title: 'Boxes',
    intent: 'Boxes',
    elements: [{ id: 'title', content: { kind: 'text', text: 'Title' } }, ...group('a', 4), ...group('b', 4), ...group('c', 4)],
    start: { show: ['title'], line: 'Title.' },
    scenes: [{ title: 'S', steps }],
  });

  it('shrinks the row to make room when a box joins, instead of moving the camera', () => {
    const all = (id: string) => [0, 1, 2, 3].map((index) => `${id}-${index}`);
    const project = compileScript(script([
      { verb: 'boxes', boxes: ['a'], add: all('a'), lines: ['1', '2', '3', '4'], header: 'title' },
      { verb: 'boxes', boxes: ['a', 'b'], fill: 'b', add: all('b'), lines: ['1', '2', '3', '4'], header: 'title' },
      { verb: 'boxes', boxes: ['a', 'b', 'c'], fill: 'c', add: all('c'), lines: ['1', '2', '3', '4'], header: 'title' },
    ]));
    const stills = keys(project).map((snapshot) => world(project, snapshot));
    const widths = stills.slice(1).map((still) => still.a!.width);
    expect(widths[2]).toBeLessThan(widths[0]!);
    for (const snapshot of project.story.snapshots) expect(snapshot.camera?.width ?? 1920).toBe(1920);
    const last = stills.at(-1)!;
    for (const id of ['a', 'b', 'c']) expect(last[id]!.x + last[id]!.width).toBeLessThanOrEqual(1920);
  });

  it('names a child that is not in the box it fills', () => {
    expect(() => compileScript(script([{ verb: 'boxes', boxes: ['a'], add: ['b-0'], lines: ['1'] }]))).toThrow(/"b-0" is not a child of "a"/);
  });
});

describe('a box with more items than one column holds', () => {
  const spec = [
    '# Plans',
    '',
    '## Plans',
    '### Key snapshot: intro',
    '- pattern: intro',
    '- main: Plans (package)',
    '- say: Three plans.',
    '### Key snapshot: pro',
    '- pattern: boxes-side-by-side',
    '- main: Pro (star)',
    '- items: Ten users (users), Unlimited projects (layers), Priority support (zap), Most popular (star)',
    '- say:',
    '  - Ten users.',
    '  - Unlimited projects.',
    '  - Priority support.',
    '  - Our most popular plan.',
  ].join('\n');

  it('lays its items out in a grid, starting from the empty box', () => {
    const parsed = parseStoryboardSpec(spec);
    if (!parsed.ok) throw new Error(parsed.issues.join('; '));
    const result = compileStoryboardSpec(parsed.spec);
    expect(result.issues).toEqual([]);
    if (!result.ok) return;
    const boxes = result.project.story.snapshots.flatMap((snapshot) => Object.values(snapshot.states));
    expect(boxes.length).toBeGreaterThan(0);
    expect(boxes.every((box) => Number.isFinite(box.x) && Number.isFinite(box.width) && Number.isFinite(box.height))).toBe(true);
  });
});
