import { describe, expect, it } from 'vitest';
import { resolveWorldStates } from '../nesting';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { blendSnapshots } from '../timeline';
import type { Project } from '../types';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { keptIssues } from '../verbs/revise-spec';

const TOGETHER = 'reveal: together\nsay: Hi.';

/** One scene; each string is a key snapshot: its fields, one per line. */
function specOf(...snapshots: string[]): StoryboardSpec {
  const parsed = parseStoryboardSpec(`# T\n## S\n${snapshots.map((fields) => `### Key snapshot\n${fields.split('\n').map((line) => (line.startsWith('  ') ? line : `- ${line}`)).join('\n')}`).join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

function projectOf(...snapshots: string[]): Project {
  const result = compileStoryboardSpec(specOf(...snapshots));
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.project;
}

type Boxes = Record<string, { x: number; y: number; width: number; height: number; opacity: number }>;

/** The boxes of everything that shows, per key snapshot. */
function pictures({ story }: Project): Boxes[] {
  return story.snapshots
    .filter((snapshot) => snapshot.kind !== 'interim')
    .map(({ states }) => Object.fromEntries(Object.entries(resolveWorldStates(story.elements, states)).filter(([, { opacity }]) => opacity > 0.01)));
}

/** How much of a box is empty below its last sub-item, as a share of its height. */
const emptyShare = (boxes: Boxes, box: string, last: string): number => (boxes[box]!.y + boxes[box]!.height - boxes[last]!.y - boxes[last]!.height) / boxes[box]!.height;

/** Children of one box that overlap at any moment of any move, while both can be seen. */
function crossings(project: Project): string[] {
  const { elements, transitions } = project.story;
  const parentOf = (id: string): string | undefined => elements.find((element) => element.id === id)?.parentId;
  const found = transitions.flatMap(({ fromSnapshotId, toSnapshotId }) =>
    Array.from({ length: 39 }, (_, step) => blendSnapshots(project, fromSnapshotId, toSnapshotId, (step + 1) / 40)).flatMap((frame) => {
      const seen = frame.elements.filter((each) => each.visible && each.opacity > 0.05 && parentOf(each.elementId) !== undefined);
      return seen.flatMap((a, index) =>
        seen.slice(index + 1).flatMap((b) => {
          const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
          const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
          return parentOf(a.elementId) === parentOf(b.elementId) && across > 1.5 && down > 1.5 ? [`${a.elementId} ${b.elementId}`] : [];
        }),
      );
    }),
  );
  return [...new Set(found)];
}

const FIRST = `layout: row\nitems: Support [Chat], Sales [Leads]\n${TOGETHER}`;
const SWAPPED = 'layout: row\nitems: Sales [Leads], Support [Chat]\nsay: Two.';
const MORE = 'layout: row\nitems: Sales [Leads, Deals], Support [Chat]\nsay: Two.';

describe('a box is sized for its own key snapshot (K1)', () => {
  it('stays exactly as it was when a later key snapshot adds a sub-item, and the note is carried out', () => {
    const [before] = pictures(projectOf(FIRST, SWAPPED));
    const [first, second] = pictures(projectOf(FIRST, MORE));
    expect(first).toEqual(before);
    expect(second).toHaveProperty('deals');
    expect(second!.sales!.height).toBeGreaterThan(first!.sales!.height);
    const request = { notes: [{ scene: 1, snapshot: 2, note: 'Add Deals to Sales' }], approved: [{ scene: 1, snapshot: 1 }] };
    expect(keptIssues(specOf(FIRST, SWAPPED), specOf(FIRST, MORE), request)).toEqual([]);
  });

  it.each([2, 4, 6])('stays as it was when %i sub-items come later', (count) => {
    const [before] = pictures(projectOf(FIRST));
    const more = Array.from({ length: count }, (_, index) => `Item ${index + 1}`).join(', ');
    expect(pictures(projectOf(FIRST, `layout: row\nitems: Support [Chat], Sales [Leads, ${more.split(', ').slice(1).join(', ')}]\n${TOGETHER}`))[0]).toEqual(before);
  });

  it('has no empty slots when other sub-items take the place of its own', () => {
    const [first, second] = pictures(
      projectOf(`layout: row\nitems: Before [Slow replies], After [Fast replies]\n${TOGETHER}`, `layout: row\nitems: Before [High cost], After [Low cost]\n${TOGETHER}`),
    );
    expect(emptyShare(first!, 'before', 'slow-replies')).toBeLessThan(0.15);
    expect(emptyShare(second!, 'before', 'high-cost')).toBeLessThan(0.15);
    expect(second!.before!.height).toBeCloseTo(first!.before!.height);
  });

  it('keeps its size during its own reveal', () => {
    const { story } = projectOf(FIRST, 'layout: row\nitems: Support [Chat, Mail], Sales [Leads, Deals]\nsay:\n  - One.\n  - Two.');
    const heights = story.snapshots.slice(1).map(({ states }) => Math.round(states.sales!.height));
    expect(heights).toHaveLength(3);
    expect(new Set(heights).size).toBe(1);
  });

  it('gives sub-items that stay the shape of their new row, with round icons', () => {
    const [first, second] = pictures(projectOf(`layout: row\nitems: Support [Chat (mail)], Sales [Leads (users)]\n${TOGETHER}`, 'layout: row\nitems: Support [Chat], Sales [Leads, Deals (star), Offers (tag)]\nreveal: together\nsay: Two.'));
    for (const boxes of [first!, second!]) expect(boxes['leads-icon']!.width).toBeCloseTo(boxes['leads-icon']!.height);
    expect(second!.leads!.height / second!.leads!.width).toBeLessThan(first!.leads!.height / first!.leads!.width);
    expect(second!.chat!.height).toBeCloseTo(second!.deals!.height);
  });
});

describe('the way to a box of another size', () => {
  const box = (count: number) => `layout: row\nitems: Support [${Array.from({ length: count }, (_, index) => `Item ${index + 1}`).join(', ')}], Sales [Leads]\n${TOGETHER}`;

  it.each([[1, 2], [2, 4], [3, 5], [4, 5], [5, 3], [4, 2], [6, 4]])('never shows sub-items over each other, from %i to %i', (from, to) => {
    expect(crossings(projectOf(box(from), box(to)))).toEqual([]);
  });

  it.each([[2, 4], [3, 4], [4, 3], [5, 3]])('never does so when a title enters too, from %i to %i', (from, to) => {
    expect(crossings(projectOf(box(from), `title: Our teams this year\n${box(to)}`))).toEqual([]);
  });

  it.each(['center', 'column'].flatMap((layout) => [[4, 5], [4, 6], [5, 4], [6, 4]].map(([from, to]) => [layout, from!, to!] as const)))('never does so in a %s, from %i to %i', (layout, from, to) => {
    const alone = (count: number): string => `layout: ${layout}\nitems: Support [${Array.from({ length: count }, (_, index) => `Item ${index + 1}`).join(', ')}]\n${TOGETHER}`;
    expect(crossings(projectOf(alone(from), alone(to)))).toEqual([]);
  });

  it('does not show a sub-item before its own key snapshot', () => {
    const [first, second] = pictures(
      projectOf(
        `title: Our teams\nlayout: row\nitems: Sales\nlook: box\n${TOGETHER}`,
        `title: Product\nlayout: row\nitems: Sales [Email archive]\nothers: keep\n${TOGETHER}`,
      ),
    );
    expect(Object.keys(first!)).not.toContain('email-archive');
    expect(Object.keys(second!)).toContain('email-archive');
  });

  it('moves them without a fade when they stay clear of each other', () => {
    const isFade = ({ title }: { title?: string }): boolean => title?.endsWith('· fade') ?? false;
    expect(projectOf(box(1), box(2)).story.snapshots.some(isFade)).toBe(false);
    expect(projectOf(box(4), box(5)).story.snapshots.some(isFade)).toBe(true);
  });
});

describe('the size hero outside center', () => {
  it.each(['row', 'grid', 'column', 'ring'])('is never smaller than large, in a %s', (layout) => {
    const height = (size: string): number => pictures(projectOf(`layout: ${layout}\n${layout === 'ring' ? 'main: Hub (star)\n' : ''}items: One thing, Two, Three\nsize: ${size}\n${TOGETHER}`))[0]!['one-thing-title']!.height;
    expect(height('hero')).toBeGreaterThanOrEqual(height('large') - 0.01);
  });
});
