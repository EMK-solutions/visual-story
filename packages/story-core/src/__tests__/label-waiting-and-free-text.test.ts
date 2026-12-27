import { describe, expect, it } from 'vitest';
import { freeTextBox } from '../areas/overflow';
import { assembleFreeStory } from '../free/story';
import { ESTIMATE_MEASURING } from '../measure';
import { labelFits } from '../text-lines';
import type { Element, ElementState, TextFit } from '../types';

/** Three copies of one card fill three slots one by one, as in the storyboard *AI Media Library 01*. */
const TASKS = [['faces', 'Find people'], ['search', 'Search in words'], ['invoice', 'Read invoices']] as const;
const IDS = TASKS.map(([id]) => id);
const AREAS = { template: ['header', 'main'], rows: ['55%', '1fr'] };

function cards(names: Partial<Record<(typeof IDS)[number], string>> = {}): Record<string, ElementState>[] {
  const card = {
    content: {
      kind: 'panel', type: 'card', paper: 'light', width: 320, height: 290,
      children: [{ id: 'label', content: { kind: 'text', text: '{{label}}', style: 'title', align: 'center', lines: 2, lineHeight: 'tight' }, box: { x: 14, y: 162, width: 292, height: 108 } }],
    },
  };
  const answer = {
    title: 'Library',
    templates: { card },
    elements: [{ id: 'title', content: { kind: 'text', text: 'Library', style: 'title', align: 'left' } }, ...TASKS.map(([id, label]) => ({ id, use: 'card', with: { label: names[id] ?? label } }))],
    snapshots: [1, 2, 3].map((count) => ({
      id: `p${count}`, title: `Task ${count}`, kind: 'key', states: {}, areas: AREAS,
      contents: { header: { ids: ['title'] }, main: { arrange: 'slots', ids: IDS, count, capacity: 3, columns: 3, aspect: 1.1034, placeholders: false } },
    })),
    scenes: [{ id: 'main', title: 'Tasks', beats: [1, 2, 3].map((n) => ({ id: `b${n}`, snapshotId: `p${n}`, speechSegmentId: `s${n}` })) }],
    transitions: [1, 2].map((n) => ({ id: `t${n}`, fromSnapshotId: `p${n}`, toSnapshotId: `p${n + 1}`, durationSeconds: 1, ease: 'settle' })),
  };
  const { project, faults } = assembleFreeStory(answer, [1, 2, 3].map((n) => ({ id: `s${n}`, text: 'One more task.' })), 'library');
  if (!project) throw new Error(faults.join('\n'));
  return project.story.snapshots.map((snapshot) => snapshot.states);
}

describe('labels of copies while others wait in their slots', () => {
  it('draws the labels as large while a card waits as when all have arrived', () => {
    const pictures = cards();
    const full = pictures[2]?.['faces--label']?.height;
    expect(full).toBeCloseTo(108 / 290, 3);
    for (const states of pictures) for (const id of IDS) expect(states[`${id}--label`]?.height).toBeCloseTo(full ?? NaN, 6);
  });

  it('still lets the card wait small and unseen', () => {
    const [first, , last] = cards();
    expect(first?.invoice?.opacity).toBe(0);
    expect(first?.invoice?.width).toBeCloseTo((last?.invoice?.width ?? NaN) * 0.4, 6);
  });

  it('counts the longer words of a waiting card, so no label changes size when it arrives', () => {
    const pictures = cards({ invoice: 'Classify scanned invoices and receipts' });
    const small = pictures[2]?.['faces--label']?.height ?? NaN;
    expect(small).toBeLessThan(108 / 290);
    for (const states of pictures) for (const id of IDS) expect(states[`${id}--label`]?.height).toBeCloseTo(small, 6);
  });
});

const LINK = 'github.com/EMK-solutions/ai-media-library';
const text = (words: string, more: { fit?: TextFit; lines?: 2; style?: 'caption' | 'body' } = {}): Element => ({ id: 'link', content: { kind: 'text', text: words, style: 'caption', align: 'left', ...more } });
/** The box of the link in frame 2.3: it needs 1356.1 in Inter and was cut by one pixel. */
const BOX = { x: 361.6, y: 844.768, width: 1355.2, height: 125.664 };
const fitted = (element: Element, box = BOX, role: 'main' | 'footer' = 'main') => freeTextBox(element, box, role, 1, ESTIMATE_MEASURING);

describe('a one-line text in a free box', () => {
  it('gets a lower box about its middle when its words do not fit', () => {
    const box = fitted(text(LINK));
    expect(box).toMatchObject({ x: BOX.x, width: BOX.width });
    expect(box.height).toBeCloseTo(BOX.height * 0.95, 6);
    expect(box.y + box.height / 2).toBeCloseTo(BOX.y + BOX.height / 2, 6);
    expect(labelFits(ESTIMATE_MEASURING, text(LINK), box)).toBe(true);
  });

  it.each([
    ['words that fit', text('github.com')],
    ['fit none', text(LINK, { fit: 'none' })],
    ['two lines', text(LINK, { lines: 2 })],
    ['a body', text(LINK, { style: 'body' })],
    ['no text', { id: 'link', content: { kind: 'icon', icon: 'lucide:box' } } as Element],
  ])('keeps the box of %s', (_name, element) => {
    expect(fitted(element)).toEqual(BOX);
  });

  it('stops at 70% of its box and at the least readable height of its area', () => {
    const narrow = { ...BOX, width: 300 };
    expect(fitted(text(LINK), narrow).height).toBeCloseTo(BOX.height * 0.7, 6);
    expect(fitted(text(LINK), { ...narrow, height: 90 }).height).toBeCloseTo(80, 6);
    expect(fitted(text(LINK), { ...narrow, height: 60 }).height).toBe(60);
    expect(fitted(text(LINK), { ...narrow, height: 60 }, 'footer').height).toBeCloseTo(56, 6);
  });

  it('is fitted in an assembled picture, and a box written in states stays as written', () => {
    const run = (states: Record<string, unknown>) => {
      const answer = {
        title: 'Link',
        elements: [text(LINK), { id: 'icon', content: { kind: 'icon', icon: 'lucide:box', shape: 'plain' } }],
        snapshots: [{ id: 'p1', title: 'App', kind: 'key', states, areas: { template: 'header-main', rows: ['16%', '1fr'] }, contents: { header: { ids: ['icon'] }, main: { free: { link: { x: 0.16, y: 0.79, width: 0.77, height: 0.17 } } } } }],
        scenes: [{ id: 'main', title: 'Link', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
        transitions: [],
      };
      const { project, faults } = assembleFreeStory(answer, [{ id: 's1', text: 'My desktop app.' }], 'link');
      return { box: project?.story.snapshots[0]?.states.link, isCut: faults.some((fault) => fault.includes('cut off')) };
    };
    const free = run({});
    expect(free.isCut).toBe(false);
    expect(free.box?.height).toBeLessThan(125.6);
    const written = run({ link: { ...BOX, opacity: 1 } });
    expect(written.box).toMatchObject(BOX);
    expect(written.isCut).toBe(true);
  });
});
