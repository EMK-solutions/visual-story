import { describe, expect, it } from 'vitest';
import { compileScript, projectDuration, stateAt } from '../../index';
import type { ElementFrameState, Project } from '../../types';
import { DEMO_SCRIPTS, demo, linesOf } from './demo-scripts';
import { moments } from './maps-helpers';
import { blockOfLine, lineEnd, lineStart, saidIn, voiced, wordsOf, type Said } from './voice-helpers';

const STEP_SECONDS = 0.005;
const ROUNDING = 1e-6;

const said = saidIn('voice-quick-list');
const story = demo('uc-voice-003');
const { project } = voiced(said, story);
const END = projectDuration(project);
/** Card id → the word that names it. */
const NAMED = [['checkout', 'checkout,'], ['refunds', 'refund'], ['fraud', 'fraud,']] as const;
const CARDS = ['checkout', 'refunds', 'fraud', 'invoices'];

const wordStart = (words: readonly Said[], text: string): number => {
  const found = words.filter((word) => word.text === text);
  expect(found, `"${text}" is said once`).toHaveLength(1);
  return found[0]!.startSeconds;
};

const boxOf = (of: Project, id: string, seconds: number): ElementFrameState => stateAt(of, seconds).elements.find(({ elementId }) => elementId === id)!;

/** When each item starts (opacity above 0), and when it is fully visible (opacity 1), between two moments. */
function arrivalsIn(of: Project, ids: readonly string[], from: number, to: number): Record<string, { starts: number; visible: number }> {
  const found = Object.fromEntries(ids.map((id) => [id, { starts: Infinity, visible: Infinity }]));
  for (let step = 0; from + step * STEP_SECONDS <= to; step += 1) {
    const seconds = from + step * STEP_SECONDS;
    for (const { elementId, opacity } of stateAt(of, seconds).elements) {
      const times = found[elementId];
      if (!times) continue;
      if (opacity > 0) times.starts = Math.min(times.starts, seconds);
      if (opacity >= 1 - ROUNDING) times.visible = Math.min(times.visible, seconds);
    }
  }
  return found;
}

/** The numbers of a picture, without differences that are only rounding. */
const pictureAt = (seconds: number): string => {
  const { camera, elements } = stateAt(project, seconds);
  return JSON.stringify({ camera, elements }, (_, value: unknown) => (typeof value === 'number' ? Math.round(value / ROUNDING) * ROUNDING : value));
};

describe('UC-VOICE-003: items appear as they are named, voice-quick-list', () => {
  const arrivals = arrivalsIn(project, CARDS, 0, END);

  it.each(NAMED)('AC-VOICE-003-1 %s starts 0 to 0.3 s before its word', (id, word) => {
    const lead = wordStart(wordsOf(said, 2), word) - arrivals[id]!.starts;
    expect(lead).toBeGreaterThanOrEqual(0);
    expect(lead).toBeLessThanOrEqual(0.3);
  });

  it('AC-VOICE-003-2 brings Refunds on "refund"', () => {
    expect(said.some(({ text }) => /^refunds/i.test(text))).toBe(false);
    expect(linesOf('uc-voice-003')[1]).toContain('refunds');
    expect(Math.abs(wordStart(said, 'refund') - arrivals.refunds!.starts)).toBeLessThanOrEqual(0.3);
  });

  it('AC-VOICE-003-3 starts the cards in the order they are spoken', () => {
    const spoken = NAMED.map(([id]) => arrivals[id]!.starts);
    expect(spoken[0]).toBeLessThan(spoken[1]!);
    expect(spoken[1]).toBeLessThan(spoken[2]!);
  });

  it.each(NAMED)('AC-VOICE-003-4 %s is fully visible at most 0.6 s after its word starts', (id, word) => {
    expect(arrivals[id]!.visible - wordStart(wordsOf(said, 2), word)).toBeLessThanOrEqual(0.6);
  });

  it('AC-VOICE-003-5 brings Invoices after Fraud, and complete when line 2 ends', () => {
    expect(said.some(({ text }) => /invoice/i.test(text))).toBe(false);
    expect(arrivals.invoices!.starts).toBeGreaterThan(arrivals.fraud!.starts);
    expect(boxOf(project, 'invoices', lineEnd(said, 2)).opacity).toBeCloseTo(1, 9);
  });

  it('AC-VOICE-003-6 keeps each card in its place once it is there, and the camera still', () => {
    for (const id of CARDS) {
      const { visible } = arrivals[id]!;
      const place = boxOf(project, id, END);
      for (const seconds of moments(visible, END)) {
        const now = boxOf(project, id, seconds);
        for (const side of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(now[side] - place[side]), `${id} ${side} at ${seconds} s`).toBeLessThan(0.01);
      }
    }
    const { startSeconds } = blockOfLine({ project, lines: voiced(said, story).lines }, 2);
    const { camera } = stateAt(project, startSeconds);
    for (const seconds of moments(startSeconds, lineEnd(said, 2))) expect(stateAt(project, seconds).camera).toEqual(camera);
  });

  it('AC-VOICE-003-7 changes nothing in line 3, which names Checkout again', () => {
    expect(wordsOf(said, 3)[0]?.text).toBe('Checkout');
    const picture = pictureAt(lineEnd(said, 2));
    for (const seconds of moments(lineEnd(said, 2), END)) expect(pictureAt(seconds), `at ${seconds} s`).toBe(picture);
  });

  it('AC-VOICE-003-8 variant: a line that names no card brings all four together with the line', () => {
    const line = 'The work covers a few topics this quarter.';
    const script = DEMO_SCRIPTS['uc-voice-003'];
    const [scene] = script.scenes;
    const other = compileScript({ ...script, scenes: [{ ...scene, steps: scene!.steps.map((step, index) => (index === 1 ? { ...step, lines: [line] } : step)) }] });
    const from = lineStart(said, 2);
    const words = line.split(' ').map((text, index): Said => ({ text, startSeconds: from + index * 0.4, endSeconds: from + index * 0.4 + 0.35, line: 2 }));
    const variant = voiced([...wordsOf(said, 1), ...words, ...wordsOf(said, 3)], other);
    expect(variant.lines.map(({ status }) => status)).toEqual(['found', 'found', 'found']);
    expect(variant.project.voice!.beats.every(({ cues }) => cues === undefined)).toBe(true);

    const { moves, hold } = blockOfLine(variant, 2);
    const move = moves.at(-1)!;
    const transition = other.story.transitions.find(({ id }) => id === move.transitionId)!;
    expect(move.startSeconds).toBeLessThan(from);
    expect([move.durationSeconds, move.timing]).toEqual([transition.durationSeconds, transition.timing]);
    const together = arrivalsIn(variant.project, CARDS, move.startSeconds, hold.startSeconds + hold.durationSeconds);
    for (const id of CARDS) {
      const window = transition.timing![id]!;
      const [start, end] = [window.start, window.end].map((share) => move.startSeconds + share * move.durationSeconds);
      expect(Math.abs(together[id]!.starts - start!), id).toBeLessThanOrEqual(STEP_SECONDS * 2);
      expect(Math.abs(together[id]!.visible - end!), id).toBeLessThanOrEqual(STEP_SECONDS * 2);
    }
  });
});

describe('UC-VOICE-003: an item alone in its line, voice-clean-read', () => {
  it('AC-VOICE-003-11 the face icon of line 4 comes with the line, not on "recognize"', () => {
    const reading = saidIn('voice-clean-read');
    const voice = voiced(reading);
    const { startSeconds } = blockOfLine(voice, 4);
    const icon = arrivalsIn(voice.project, ['faces-icon'], startSeconds, lineEnd(reading, 4))['faces-icon']!;
    expect(icon.starts).toBeGreaterThan(startSeconds);
    expect(icon.visible - lineStart(reading, 4)).toBeLessThanOrEqual(1);
    expect(icon.visible).toBeLessThan(wordStart(wordsOf(reading, 4), 'recognize'));
  });
});
