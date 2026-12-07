import { describe, expect, it } from 'vitest';
import { projectDuration, stateAt } from '../timeline';
import { compileSequence, type SequenceRecipe, type SequenceSlot } from '../sequence';

function slot(id: string, label: string): SequenceSlot {
  return { id, content: { kind: 'icon-label', icon: 'sun', label }, line: `${label} arrives.` };
}

function recipe(overrides: Partial<SequenceRecipe> = {}): SequenceRecipe {
  return {
    id: 'seq',
    title: 'Sequence',
    axis: 'column',
    stage: { x: 100, y: 100, width: 1000, height: 800 },
    item: { width: 200, height: 80 },
    gap: 20,
    justify: 'start',
    reveal: 'one-by-one',
    entrance: 'offstage',
    entranceOffset: 200,
    holdSeconds: 2,
    moveSeconds: 1,
    ease: 'arrive',
    slots: [slot('p1', 'One'), slot('p2', 'Two'), slot('p3', 'Three'), slot('p4', 'Four'), slot('p5', 'Five')],
    ...overrides,
  };
}

describe('compileSequence', () => {
  it('keeps a start-aligned column still while later lines arrive from offstage', () => {
    const project = compileSequence(recipe());
    const snaps = project.story.snapshots;
    expect(snaps.map((snapshot) => snapshot.id)).toEqual([
      'snap-seq-reveal-1',
      'snap-seq-reveal-2',
      'snap-seq-reveal-3',
      'snap-seq-reveal-4',
      'snap-seq-reveal-5',
    ]);
    expect(snaps[0]?.states.p1).toEqual(snaps[4]?.states.p1);
    const parked = snaps[0]?.states.p2;
    const arrived = snaps[1]?.states.p2;
    expect(parked?.opacity).toBe(0);
    expect(arrived?.opacity).toBe(1);
    expect(parked?.x).toBeCloseTo(arrived?.x ?? 0);
    expect(parked?.y).toBeCloseTo((arrived?.y ?? 0) + 200);
    expect(snaps[0]?.layout?.display).toBe('flex');
    expect(project.story.transitions).toHaveLength(4);
    expect(projectDuration(project)).toBeGreaterThan(0);
    expect(stateAt(project, 0).elements.find((element) => element.elementId === 'p1')?.visible).toBe(true);
  });

  it('reflows a centered row when a slot joins', () => {
    const project = compileSequence(
      recipe({
        axis: 'row',
        justify: 'center',
        slots: [slot('a', 'A'), slot('b', 'B'), slot('c', 'C')],
      }),
    );
    const first = project.story.snapshots[0]?.states.a;
    const second = project.story.snapshots[1]?.states.a;
    expect(first?.x).toBeGreaterThan(second?.x ?? 0);
  });

  it('fades an arrival in the cell it will occupy', () => {
    const project = compileSequence(
      recipe({
        entrance: 'fade',
        slots: [slot('a', 'A'), slot('b', 'B')],
      }),
    );
    const parked = project.story.snapshots[0]?.states.b;
    const arrived = project.story.snapshots[1]?.states.b;
    expect(parked?.opacity).toBe(0);
    expect(arrived?.opacity).toBe(1);
    expect(parked?.x).toBeCloseTo(arrived?.x ?? 0);
    expect(parked?.y).toBeCloseTo(arrived?.y ?? 0);
  });

  it('zooms each slot of a together overview and samples the move', () => {
    const project = compileSequence(
      recipe({
        id: 'zoom',
        reveal: 'together',
        axis: 'row',
        justify: 'start',
        entrance: 'fade',
        slots: [slot('a', 'A'), slot('b', 'B')],
        focus: {
          box: { x: 300, y: 180, width: 700, height: 280 },
          others: 'dim',
          dimOpacity: 0.35,
          moveSeconds: 1,
          holdSeconds: 2,
          ease: 'settle',
          path: 'straight',
        },
      }),
    );
    const overview = project.story.snapshots.find((snapshot) => snapshot.id === 'snap-zoom-reveal-2');
    const focus = project.story.snapshots.find((snapshot) => snapshot.id === 'snap-zoom-focus-a');
    expect(project.story.snapshots.map((snapshot) => snapshot.id)).toEqual([
      'snap-zoom-reveal-2',
      'snap-zoom-focus-a',
      'snap-zoom-focus-b',
    ]);
    expect(focus?.parentSnapshotId).toBe(overview?.id);
    expect(focus?.layout).toBeUndefined();
    expect(focus?.states.b?.opacity).toBe(0.35);
    const from = overview?.states.a;
    const to = focus?.states.a;
    const mid = stateAt(project, 2.5).elements.find((element) => element.elementId === 'a');
    expect(mid && from && to).toBeTruthy();
    const low = Math.min(from?.x ?? 0, to?.x ?? 0);
    const high = Math.max(from?.x ?? 0, to?.x ?? 0);
    expect(mid?.x).toBeGreaterThan(low);
    expect(mid?.x).toBeLessThan(high);
    expect(project.story.elements.map((element) => element.id)).toEqual(['a', 'b']);
  });

  it('splits a card whose zoom changes the aspect so the icon stays square', () => {
    const project = compileSequence(
      recipe({
        id: 'parts',
        axis: 'column',
        justify: 'start',
        item: { width: 920, height: 150 },
        slots: [slot('who', 'Who it is for'), slot('next', 'What they do next')],
        focus: {
          box: { x: 280, y: 240, width: 1360, height: 620 },
          others: 'dim',
          dimOpacity: 0.35,
          moveSeconds: 1,
          holdSeconds: 2,
          ease: 'settle',
          path: 'straight',
        },
      }),
    );
    const plate = project.story.elements.find((element) => element.id === 'who-plate');
    const icon = project.story.elements.find((element) => element.id === 'who-icon');
    const label = project.story.elements.find((element) => element.id === 'who-label');
    expect(plate).toMatchObject({ content: { kind: 'plate' }, fit: 'reflow' });
    expect(icon).toMatchObject({ content: { kind: 'icon', icon: 'sun' } });
    expect(icon?.fit).toBeUndefined();
    expect(label).toMatchObject({ content: { kind: 'text', text: 'Who it is for', tone: 'dark' }, fit: 'reflow' });

    const list = project.story.snapshots[0]?.states;
    const zoomed = project.story.snapshots.find((snapshot) => snapshot.id === 'snap-parts-focus-who')?.states;
    expect(list?.['who-icon']?.width).toBeCloseTo(list?.['who-icon']?.height ?? 0);
    expect(zoomed?.['who-icon']?.width).toBeCloseTo(zoomed?.['who-icon']?.height ?? 0);
    expect(zoomed?.['who-label']?.height).toBeGreaterThan(list?.['who-label']?.height ?? 0);
    expect(zoomed?.['who-label']?.height).toBeLessThan(zoomed?.['who-plate']?.height ?? 0);
    expect(zoomed?.['who-plate']?.selection).toBe(1);
    expect(zoomed?.['who-icon']?.selection).toBe(1);
    expect(zoomed?.['next-plate']?.opacity).toBe(0.35);
    expect(zoomed?.['next-icon']?.opacity).toBe(0.35);
    expect(zoomed?.['next-plate']?.selection).toBeUndefined();

    const mid = stateAt(project, 5.5).elements.find((element) => element.elementId === 'who-icon');
    expect(mid?.width).toBeCloseTo(mid?.height ?? 0);
  });

  it('opens on the anchor, then reveals the first slot', () => {
    const project = compileSequence(
      recipe({
        slots: [slot('a', 'A')],
        anchor: {
          id: 'heading',
          content: { kind: 'copy', title: 'Heading', body: 'Stays.' },
          box: { x: 100, y: 20, width: 800, height: 60 },
          line: 'Start here.',
        },
      }),
    );
    const [intro, shown] = project.story.snapshots;
    expect(intro?.id).toBe('snap-seq-reveal-0');
    expect(intro?.states.heading?.opacity).toBe(1);
    expect(intro?.states.a?.opacity).toBe(0);
    expect(shown?.states.a?.opacity).toBe(1);
    expect(project.speech.segments[0]?.text).toBe('Start here.');
    expect(project.story.transitions).toHaveLength(1);
  });

  it('rejects an empty slot list and a repeated id', () => {
    expect(() => compileSequence(recipe({ slots: [] }))).toThrow(/no slots/);
    expect(() =>
      compileSequence(
        recipe({
          slots: [slot('a', 'A'), slot('a', 'Again')],
        }),
      ),
    ).toThrow(/repeats id "a"/);
  });
});
