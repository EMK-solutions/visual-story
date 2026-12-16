import { describe, expect, it } from 'vitest';
import type { Project } from '@visual-flow/story-core';
import { assembleFreeProject, freeSegments } from '../free-story';
import { designFaults, shownWords } from '../design-faults';

const camera = { x: 0, y: 0, width: 1920, height: 1080 };
type States = Record<string, { x: number; y: number; width: number; height: number; opacity: number }>;

function story(elements: unknown[], pictures: Array<{ states: States; camera?: typeof camera }>): Project {
  const segments = freeSegments(pictures.map((_, index) => `Line number ${index + 1}.`).join('\n'));
  const answer = {
    elements,
    snapshots: pictures.map((picture, index) => ({ id: `p${index + 1}`, title: `P${index + 1}`, kind: 'key', camera: picture.camera ?? camera, states: picture.states })),
    scenes: [{ id: 'main', title: 'Main', beats: pictures.map((_, index) => ({ id: `b${index + 1}`, snapshotId: `p${index + 1}`, speechSegmentId: `s${index + 1}` })) }],
    transitions: pictures.slice(1).map((_, index) => ({ id: `t${index + 1}`, fromSnapshotId: `p${index + 1}`, toSnapshotId: `p${index + 2}`, durationSeconds: 1 })),
  };
  const result = assembleFreeProject(answer, segments, 'design-test');
  if (!result.ok) throw new Error(result.faults.join('; '));
  return result.project;
}

const text = (id: string, words: string) => ({ id, content: { kind: 'text', text: words, style: 'title' } });
const card = { id: 'card', content: { kind: 'stat', value: 9, label: 'days' } };
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height, opacity: 1 });

describe('designFaults', () => {
  it('finds nothing in a full, readable picture', () => {
    expect(designFaults(story([text('title', 'Nine days'), card], [{ states: { title: box(160, 100, 1600, 160), card: box(560, 340, 800, 600) } }]))).toEqual([]);
  });

  it('names text that is too small as seen, the camera included', () => {
    const far = { x: 0, y: 0, width: 3840, height: 2160 };
    const faults = designFaults(story([text('title', 'Nine days'), card], [{ camera: far, states: { title: box(0, 0, 3000, 140), card: box(0, 300, 3600, 1800) } }]));
    expect(faults).toEqual([expect.stringContaining('text too small to read: "title" (70)')]);
  });

  it('lets many small icons of one kind stand as units', () => {
    const units = Array.from({ length: 8 }, (_, index) => ({ id: `unit-${index + 1}`, content: { kind: 'icon', icon: 'lucide:box' } }));
    const states = Object.fromEntries(units.map((unit, index) => [unit.id, box(100 + index * 220, 400, 60, 60)]));
    const faults = designFaults(story([...units, text('title', 'Eight boxes')], [{ states: { ...states, title: box(160, 100, 1600, 160) } }]));
    expect(faults.join(' ')).not.toContain('icons too small');
  });

  it('names a one-line text that its box would cut off, and not one that fits', () => {
    const caption = (id: string, words: string) => ({ id, content: { kind: 'text', text: words, style: 'caption' } });
    const states = { title: box(160, 100, 1600, 160), card: box(560, 300, 800, 500), narrow: box(160, 860, 280, 96), wide: box(900, 860, 700, 96) };
    const faults = designFaults(story([text('title', 'Nine days'), card, caption('narrow', 'Manager call'), caption('wide', 'Manager call')], [{ states }])).join(' ');
    expect(faults).toContain('text cut off with "…": "narrow"');
    expect(faults).not.toContain('"wide"');
  });

  it('names a large empty band and a picture that is mostly empty', () => {
    const faults = designFaults(story([text('title', 'Alone')], [{ states: { title: box(760, 100, 400, 120) } }]));
    expect(faults.some((fault) => fault.includes('covers only'))).toBe(true);
    expect(faults.some((fault) => fault.includes('bottom'))).toBe(true);
  });

  it('names a card that changes its shape between neighbouring pictures', () => {
    const faults = designFaults(story([text('title', 'Nine days'), card], [
      { states: { title: box(160, 100, 1600, 160), card: box(560, 340, 800, 600) } },
      { states: { title: box(160, 100, 1600, 160), card: box(160, 340, 1600, 600) } },
    ]));
    expect(faults).toEqual([expect.stringContaining('the card "card" changes its shape')]);
  });

  it('names too many new words at once', () => {
    const long = text('long', 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen');
    const faults = designFaults(story([long], [{ states: { long: box(60, 400, 1800, 200) } }]));
    expect(faults.some((fault) => fault.includes('15 new words'))).toBe(true);
  });

  it('counts words against the picture just before, so lines that come one by one in between pictures pass', () => {
    const lines = ['alpha beta gamma delta epsilon', 'zeta eta theta iota kappa', 'lambda mu nu xi omicron', 'pi rho sigma tau upsilon'].map((words, index) => text(`l${index + 1}`, words));
    const shown = (count: number): States => Object.fromEntries(lines.slice(0, count).map((line, index) => [line.id, box(160, 100 + index * 220, 1600, 200)]));
    const pictures = [1, 2, 3, 4].map((count) => ({ states: shown(count) }));
    expect(designFaults(story(lines, pictures)).join(' ')).not.toContain('new words');
    expect(designFaults(story(lines, [pictures[3] as { states: States }])).join(' ')).toContain('20 new words');
  });

  it('does not count words that were on the picture before on another element, as a board brought back by a new scene', () => {
    const words = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen';
    const faults = designFaults(story([text('old', words), text('again', words)], [{ states: { old: box(60, 400, 1800, 200) } }, { states: { again: box(60, 400, 1800, 200) } }]));
    expect(faults.filter((fault) => fault.includes('new words'))).toHaveLength(1);
  });

  it('names words in a drawing that are too small as seen', () => {
    const drawing = { id: 'scene', content: { kind: 'drawing', width: 1000, height: 500, parts: [{ tag: 'text', attrs: { x: 10, y: 400, fontSize: 40 }, text: 'Dock' }] } };
    const faults = designFaults(story([drawing], [{ states: { scene: box(160, 140, 800, 400) } }]));
    expect(faults.join(' ')).toContain('"scene: its words"');
  });

  it('counts the words of a drawing', () => {
    expect(shownWords({ id: 'd', content: { kind: 'drawing', width: 10, height: 10, parts: [{ tag: 'g', children: [{ tag: 'text', text: 'Aisle four' }] }] } })).toEqual(['Aisle', 'four']);
  });
});
