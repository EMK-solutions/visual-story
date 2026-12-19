import { describe, expect, it } from 'vitest';
import { assembleFreeStory, estimateMeasurer, wrapText } from '@visual-flow/story-core';
import type { MeasureStyle, Project, TextMeasurer } from '@visual-flow/story-core';
import { LONG_TEXTS_ID, LONG_TEXTS_LABEL, driftLabel, longTextsSource, longTextsStored } from '../long-texts';

/** A measurer as `perCharMeasurer` in story-core's `measurer-helpers.ts`: `em` × size a character, words + room, a real measurer. */
function perChar(em: number): TextMeasurer {
  const words = (text: string, style: MeasureStyle): number => Array.from(text.replace(/\s+/g, ' ').trim()).length * em * style.size;
  return {
    id: `per-char-${em}`,
    lineWidth: (text, style) => Math.ceil(words(text, style) + style.room),
    wrap: (text, style, maxWidth, maxLines) => wrapText(text, style, maxWidth, (line) => words(line, style), maxLines),
  };
}

function assembled(measurer: TextMeasurer): { project: Project; faults: string[] } {
  const source = longTextsSource();
  const result = assembleFreeStory(source.answer, source.segments, source.id, { measurer, font: 'inter' });
  if (result.project === null) throw new Error(result.faults.join(' '));
  return { project: result.project, faults: result.faults };
}

function stateOf(project: Project, snapshotId: string, elementId: string): { x: number; y: number; width: number; height: number } {
  const snapshot = project.story.snapshots.find((one) => one.id === snapshotId);
  const state = snapshot?.states[elementId];
  if (state === undefined) throw new Error(`No state of ${elementId} in ${snapshotId}`);
  return state;
}

/** The team panels' units (`team` template, 480 × 200). */
const TEAM_UNITS = { width: 480, height: 200 };

/**
 * A team label's height as a share of its panel's units: a card fills its row (TM P8.4) and keeps its label's size (D4),
 * so the share of its paper would follow the paper's height.
 */
function unitsShare(project: Project, snapshotId: string, panelId: string): number {
  const panel = stateOf(project, snapshotId, panelId);
  const scale = Math.min(panel.width / TEAM_UNITS.width, panel.height / TEAM_UNITS.height);
  return (stateOf(project, snapshotId, `${panelId}--name`).height * panel.height) / (scale * TEAM_UNITS.height);
}

describe('the long-text fixture (TM P6.8)', () => {
  it('assembles with the estimate, has four segments and its own label', () => {
    expect(longTextsStored().story.snapshots.length).toBeGreaterThanOrEqual(4);
    expect(longTextsSource().segments).toHaveLength(4);
    expect(longTextsSource().id).toBe(LONG_TEXTS_ID);
    expect(driftLabel(LONG_TEXTS_ID)).toBe(LONG_TEXTS_LABEL);
    expect(driftLabel('fa-agenda')).toBe('Agenda');
  });

  const layouts: Array<[string, TextMeasurer, number]> = [
    ['the estimate', estimateMeasurer, 0.405],
    ['a per-character measurer', perChar(0.507), 0.4275],
  ];

  describe.each(layouts)('with %s', (_name, measurer, southHeight) => {
    const { project, faults } = assembled(measurer);
    const naming = (id: string): string[] => faults.filter((fault) => fault.includes(`"${id}"`));

    it('cuts and faults the title past its floor and the label past 70%; a note grows to hold its long body (TM P8.6)', () => {
      expect(naming('title-cut').some((fault) => fault.includes('text cut off with "…"'))).toBe(true);
      expect(naming('east--name').some((fault) => fault.includes('text cut off with "…"'))).toBe(true);
      expect(naming('note-long--words')).toEqual([]);
      expect(stateOf(project, 'p2', 'note-long').height).toBeGreaterThan(stateOf(project, 'p2', 'note-short').height + 1);
    });

    it('faults nothing that shrank and fits', () => {
      for (const id of ['title-fits', 'north--name', 'south--name', 'note-short--words', 'quote-words', 'summary']) expect(naming(id)).toEqual([]);
    });

    it('shrinks the header title to fit, never below the floor of 80', () => {
      const fits = stateOf(project, 'p1', 'title-fits').height;
      expect(fits).toBeGreaterThanOrEqual(80);
      expect(fits).toBeLessThanOrEqual(110);
      expect(stateOf(project, 'p2', 'title-cut').height).toBeCloseTo(80, 6);
    });

    it('shrinks panel labels in steps of 5% down to 70%', () => {
      expect(unitsShare(project, 'p1', 'north')).toBeCloseTo(0.45, 9);
      expect(unitsShare(project, 'p1', 'south')).toBeCloseTo(southHeight, 9);
      expect(unitsShare(project, 'p1', 'east')).toBeCloseTo(0.315, 9);
      expect(stateOf(project, 'p4', 'quote-words').height).toBeCloseTo(0.45, 9);
    });

    it('gives the lone body its three wrapped lines', () => {
      const summary = stateOf(project, 'p3', 'summary');
      expect(summary.width).toBeCloseTo(1760, 6);
      expect(summary.height).toBeCloseTo(121.5, 6);
    });
  });
});
