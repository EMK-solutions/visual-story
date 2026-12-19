import { describe, expect, it } from 'vitest';
import { COMPACT_HEIGHT, assembleFreeStory, estimateMeasurer, wrapText } from '@visual-flow/story-core';
import type { MeasureStyle, Project, TextMeasurer } from '@visual-flow/story-core';
import { PANEL_SIZES_ID, PANEL_SIZES_LABEL, driftLabel, fixtureSource, fixtureStored, isDriftFixture } from '../long-texts';

/** TM P8.12: the panel-size fixture, each picture as D3 to D8 of the P8 phase file say. */

/** A measurer as `perCharMeasurer` in story-core's `measurer-helpers.ts`: `em` × size a character, words + room. */
function perChar(em: number): TextMeasurer {
  const words = (text: string, style: MeasureStyle): number => Array.from(text.replace(/\s+/g, ' ').trim()).length * em * style.size;
  return {
    id: `per-char-${em}`,
    lineWidth: (text, style) => Math.ceil(words(text, style) + style.room),
    wrap: (text, style, maxWidth, maxLines) => wrapText(text, style, maxWidth, (line) => words(line, style), maxLines),
  };
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function assembled(measurer: TextMeasurer): { project: Project; faults: string[] } {
  const source = fixtureSource(PANEL_SIZES_ID);
  const result = assembleFreeStory(source.answer, source.segments, source.id, { measurer, font: 'inter' });
  if (result.project === null) throw new Error(result.faults.join(' '));
  return { project: result.project, faults: result.faults };
}

/** The main leaf of `header-main` at unit 1, and a row's or a column's cell in it with a gap of 48 or 40. */
const MAIN = { x: 80, y: 230, width: 1760, height: 770 };

const ROW = ['1', '2', '3'];

describe('the panel-size fixture (TM P8.12)', () => {
  it('has twelve segments, its own label and a stored layout', () => {
    expect(fixtureSource(PANEL_SIZES_ID).segments).toHaveLength(12);
    expect(driftLabel(PANEL_SIZES_ID)).toBe(PANEL_SIZES_LABEL);
    expect(driftLabel('tm-panel-sizes')).toBe('Panel sizes (fixture)');
    expect(isDriftFixture(PANEL_SIZES_ID)).toBe(true);
    expect(isDriftFixture('fa-agenda')).toBe(false);
    expect(fixtureStored(PANEL_SIZES_ID).story.snapshots.filter((snapshot) => snapshot.kind !== 'interim')).toHaveLength(12);
  });

  const layouts: Array<[string, TextMeasurer]> = [
    ['the estimate', estimateMeasurer],
    ['a per-character measurer', perChar(0.507)],
  ];

  describe.each(layouts)('with %s', (_name, measurer) => {
    const { project, faults } = assembled(measurer);
    const box = (snapshotId: string, id: string): Box => {
      const state = project.story.snapshots.find((snapshot) => snapshot.id === snapshotId)?.states[id];
      if (state === undefined) throw new Error(`No state of ${id} in ${snapshotId}`);
      return state;
    };
    const naming = (id: string): string[] => faults.filter((fault) => fault.includes(`"${id}"`));
    const rowCell = (MAIN.width - 2 * 48) / 3;

    it('p1: a generic panel takes its cell in a spread row; p2: packed, it keeps its shape', () => {
      for (const n of ROW) {
        expect(box('p1', `generic-${n}`).width).toBeCloseTo(rowCell, 6);
        expect(box('p1', `generic-${n}`).height).toBeCloseTo(MAIN.height, 6);
        const packed = box('p2', `generic-${n}`);
        expect(packed.width / packed.height).toBeCloseTo(400 / 480, 6);
      }
    });

    it('p3: cards fill the row\'s height; p4: the column\'s width', () => {
      for (const n of ROW) {
        expect(box('p3', `card-${n}`).height).toBeCloseTo(MAIN.height, 6);
        expect(box('p4', `card-${n}`).width).toBeCloseTo(MAIN.width, 6);
        expect(box('p4', `card-${n}`).height).toBeLessThan(MAIN.height / 3);
      }
    });

    it('p5: tiles keep their shape; p6: bars are the leaf\'s width', () => {
      for (const id of ['tile-1', 'tile-2']) expect(box('p5', id).width / box('p5', id).height).toBeCloseTo(480 / 270, 6);
      for (const n of ROW) expect(box('p6', `bar-${n}`).width).toBeCloseTo(MAIN.width, 6);
    });

    it('p7: badges keep their shape, the second grows for its name, the third stops at its cell and is cut', () => {
      const first = box('p7', 'badge-1');
      expect(first.width / first.height).toBeCloseTo(480 / 200, 6);
      expect(box('p7', 'badge-2').width).toBeGreaterThan(first.width + 1);
      expect(naming('badge-2--name')).toEqual([]);
      expect(box('p7', 'badge-3').width).toBeCloseTo(MAIN.width, 6);
      expect(naming('badge-3--name').some((fault) => fault.includes('text cut off with "…"'))).toBe(true);
    });

    it('p8: panels that match take one width', () => {
      expect(box('p8', 'match-1').width).toBeCloseTo(box('p8', 'match-2').width, 6);
      expect(box('p8', 'match-1').height).toBeCloseTo(box('p8', 'match-2').height, 6);
    });

    it('p9: a note grows to hold its body, which is not cut', () => {
      const note = box('p9', 'note');
      expect(note.height).toBeGreaterThan((note.width * 400) / 1000 + 1);
      expect(naming('note-words')).toEqual([]);
    });

    it('p10: the panel drawn as a tile keeps its shape, the other two fill', () => {
      const tile = box('p10', 'generic-1');
      expect(tile.width / tile.height).toBeCloseTo(400 / 480, 6);
      for (const n of ['2', '3']) expect(box('p10', `generic-${n}`).height).toBeCloseTo(MAIN.height, 6);
    });

    it('p12: the three panels drawn small are one row high; the long name is cut with the one-row advice', () => {
      for (const n of ROW) expect(box('p12', `chapter-${n}`).height).toBeCloseTo(COMPACT_HEIGHT, 6);
      const cut = faults.find((fault) => fault.startsWith('Picture "Drawn small": text cut off') && fault.includes('"chapter-3--name"'));
      expect(cut).toContain('A panel drawn small is one row in its area: shorten its first text to 1–3 words, or give the area more room.');
      expect(faults.some((fault) => fault.includes('too small for their icons') || fault.includes('too small to read'))).toBe(false);
    });
  });
});
